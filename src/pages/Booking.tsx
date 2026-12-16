import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useRateLimit } from '@/hooks/useRateLimit';
import { supabase } from '@/integrations/supabase/client';
import { loadOpenSlots, type PublicSlot } from '@/lib/slotStore';
import {
  BOOKING_SERVICES,
  MIN_NOTICE_HOURS,
  OWNER_TZ,
  OWNER_TZ_LABEL,
  downloadIcs,
  formatDay,
  formatTime,
  googleCalendarUrl,
  icsFile,
  isBookable,
  makeBookingRef,
  packMessage,
  rememberTaken,
  shortZoneName,
  slotInstants,
  slotMinutes,
  takenInThisBrowser,
  visitorDiffersFromOwner,
  visitorTimeZone,
} from '@/lib/booking';
import SEO from '@/components/SEO';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Calendar, Clock, CheckCircle2, ArrowLeft, Globe, Loader2, Mail, MessageCircle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';

type Step = 'service' | 'time' | 'form' | 'success';
const STEPS: { key: Step; label: string }[] = [
  { key: 'service', label: 'Service' },
  { key: 'time', label: 'Date & time' },
  { key: 'form', label: 'Your details' },
];

const CONTACT_EMAIL = 'kwabenatekyi19@gmail.com';
const CONTACT_WHATSAPP = '233536987839';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Accept common Ghanaian and international formats; keep it to digits, spaces, +, -, ( ).
const cleanPhone = (s: string) => s.replace(/[^\d+\-() ]/g, '').slice(0, 30);

const Booking = () => {
  const [params] = useSearchParams();
  const [slots, setSlots] = useState<PublicSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [service, setService] = useState<string | null>(() => {
    const s = params.get('service');
    return s && (BOOKING_SERVICES as readonly string[]).includes(s) ? s : null;
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<PublicSlot | null>(null);
  const [step, setStep] = useState<Step>(() => (service ? 'time' : 'service'));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', phone: '', message: '', website: '' });
  const [booked, setBooked] = useState<{ ref: string; slot: PublicSlot; service: string; name: string } | null>(null);
  const { checkRateLimit } = useRateLimit(10000, 3, 300000);
  const topRef = useRef<HTMLDivElement>(null);

  const visitorTz = visitorTimeZone();

  const loadSlots = async () => {
    setLoading(true);
    try {
      const all = await loadOpenSlots();
      const taken = takenInThisBrowser();
      setSlots(
        all
          .filter((s) => isBookable(s) && !taken.has(s.id))
          .sort((a, b) => slotInstants(a).start.getTime() - slotInstants(b).start.getTime())
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSlots();
  }, []);

  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [step]);

  // Group by the day as Justice sees it (Accra), which is how slots are stored.
  const days = useMemo(() => {
    const map = new Map<string, PublicSlot[]>();
    for (const s of slots) {
      const list = map.get(s.slot_date) || [];
      list.push(s);
      map.set(s.slot_date, list);
    }
    return [...map.entries()];
  }, [slots]);

  // Pick the first day automatically so times show straight away.
  useEffect(() => {
    if (!days.length) {
      setSelectedDate(null);
      return;
    }
    if (!selectedDate || !days.some(([d]) => d === selectedDate)) setSelectedDate(days[0][0]);
  }, [days]);

  const slotsForDate = days.find(([d]) => d === selectedDate)?.[1] || [];
  const showLocal = slots.length > 0 && visitorDiffersFromOwner(slotInstants(slots[0]).start);

  const timeLabel = (s: PublicSlot, tz: string) => {
    const { start, end } = slotInstants(s);
    return `${formatTime(start, tz)} – ${formatTime(end, tz)}`;
  };

  const eventTitle = (svc: string) => `${svc} with Justice Ansah`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !selectedSlot || !service) return;

    // Bots fill in the hidden "website" field; people never see it.
    if (formData.website) {
      setStep('success');
      return;
    }

    const name = formData.name.trim();
    const email = formData.email.trim().toLowerCase();
    const phone = cleanPhone(formData.phone).trim();
    const details = formData.message.trim();

    if (!name) return toast.error('Please enter your name');
    if (!EMAIL_RE.test(email)) return toast.error('Please enter a valid email address');
    if (!phone || phone.replace(/\D/g, '').length < 7) return toast.error('Please enter your WhatsApp number');
    if (details.length < 10) return toast.error('Please tell me a little about what you need (a sentence or two)');

    // The slot may have passed while the visitor was filling in the form.
    if (!isBookable(selectedSlot)) {
      toast.error(`That time is now less than ${MIN_NOTICE_HOURS} hours away. Please choose another.`);
      setSelectedSlot(null);
      setStep('time');
      loadSlots();
      return;
    }

    const { allowed, message } = checkRateLimit();
    if (!allowed) return toast.error(message);

    setIsSubmitting(true);
    const ref = makeBookingRef();
    const packed = packMessage(service, ref, details);
    try {
      const { error } = await supabase.from('bookings').insert([
        { slot_id: selectedSlot.id, name, email, phone, message: packed },
      ]);
      if (error) throw error;

      rememberTaken(selectedSlot.id);
      const { start } = slotInstants(selectedSlot);
      const when = `${formatDay(start, OWNER_TZ)} ${formatTime(start, OWNER_TZ)} GMT`;

      // Alert Justice (push notification to the admin's devices).
      import('@/utils/notifications')
        .then(({ sendNotification }) => sendNotification('New booking', `${name}: ${service}, ${when} (${ref})`, '/kyema'))
        .catch(() => {});

      // Add it to Justice's Google Calendar and invite the client, in Accra time.
      supabase.functions
        .invoke('create-booking-event', {
          body: {
            slot_date: selectedSlot.slot_date,
            start_time: selectedSlot.start_time,
            end_time: selectedSlot.end_time,
            name,
            email,
            phone,
            message: packed,
            timeZone: OWNER_TZ,
          },
        })
        .then(({ error: calErr }) => {
          if (calErr) console.error('Calendar sync failed:', calErr);
        });

      setBooked({ ref, slot: selectedSlot, service, name });
      setStep('success');
    } catch (error: any) {
      toast.error(`Sorry, the booking didn't go through: ${error?.message || 'please try again'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetBooking = () => {
    setSelectedSlot(null);
    setService(null);
    setBooked(null);
    setFormData({ name: '', email: '', phone: '', message: '', website: '' });
    setStep('service');
    loadSlots();
  };

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Book a Consultation"
        description="Book a consultation or training session with Justice Ansah: AI tuition, AI business consulting, technology, creative product and STEM training."
        url="/booking"
      />
      <Navigation />
      <main className="pt-24 pb-16 px-4">
        <div ref={topRef} className="max-w-2xl mx-auto scroll-mt-24">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold mb-3">Book a Consultation</h1>
            <p className="text-muted-foreground">Choose a service, pick a time that suits you, and tell me what you need.</p>
          </motion.div>

          {/* Progress */}
          {step !== 'success' && (
            <ol className="flex items-center justify-center gap-2 sm:gap-4 mb-8 text-xs sm:text-sm" aria-label="Booking steps">
              {STEPS.map((s, i) => (
                <li key={s.key} className="flex items-center gap-2">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold ${
                      i < stepIndex
                        ? 'bg-primary text-primary-foreground border-primary'
                        : i === stepIndex
                          ? 'border-primary text-primary'
                          : 'border-border text-muted-foreground'
                    }`}
                    aria-current={i === stepIndex ? 'step' : undefined}
                  >
                    {i + 1}
                  </span>
                  <span className={i === stepIndex ? 'font-medium' : 'text-muted-foreground'}>{s.label}</span>
                  {i < STEPS.length - 1 && <span className="hidden sm:block w-6 h-px bg-border" />}
                </li>
              ))}
            </ol>
          )}

          <AnimatePresence mode="wait">
            {/* Step 1: service */}
            {step === 'service' && (
              <motion.div key="service" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <h2 className="text-lg font-semibold mb-3">What would you like to book?</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BOOKING_SERVICES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setService(s);
                        setStep('time');
                      }}
                      className={`p-4 rounded-xl border bg-card text-left hover:border-primary hover:shadow-md transition-all ${
                        service === s ? 'border-primary' : ''
                      }`}
                    >
                      <span className="font-medium text-sm">{s}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Step 2: date and time */}
            {step === 'time' && (
              <motion.div key="time" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <div className="flex items-center justify-between mb-4 gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setStep('service')}>
                    <ArrowLeft className="w-4 h-4 mr-1" /> {service}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={loadSlots} disabled={loading} aria-label="Refresh available times">
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  </Button>
                </div>

                <p className="flex items-start gap-2 text-xs text-muted-foreground mb-4">
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>
                    Times are in {OWNER_TZ_LABEL}.
                    {showLocal && ` Your local time (${shortZoneName(visitorTz, new Date())}) is shown underneath.`}
                  </span>
                </p>

                {loading ? (
                  <div className="py-16 flex justify-center text-muted-foreground">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                ) : days.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center space-y-4">
                      <p className="text-muted-foreground">There are no open times right now.</p>
                      <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <Button asChild variant="outline">
                          <a
                            href={`https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(`Hi Justice, I'd like to book: ${service}. When are you available?`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <MessageCircle className="w-4 h-4 mr-2" /> Ask on WhatsApp
                          </a>
                        </Button>
                        <Button asChild variant="outline">
                          <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Booking request: ${service}`)}`}>
                            <Mail className="w-4 h-4 mr-2" /> Email me
                          </a>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {/* Days */}
                    <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x" role="listbox" aria-label="Available days">
                      {days.map(([date, list]) => {
                        const d = slotInstants(list[0]).start;
                        const active = date === selectedDate;
                        return (
                          <button
                            key={date}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => setSelectedDate(date)}
                            className={`snap-start shrink-0 w-20 p-3 rounded-xl border text-center transition-all ${
                              active ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-card hover:border-primary'
                            }`}
                          >
                            <p className="text-[11px] uppercase tracking-wide opacity-80">
                              {new Intl.DateTimeFormat(undefined, { timeZone: OWNER_TZ, weekday: 'short' }).format(d)}
                            </p>
                            <p className="text-xl font-bold leading-tight">
                              {new Intl.DateTimeFormat(undefined, { timeZone: OWNER_TZ, day: 'numeric' }).format(d)}
                            </p>
                            <p className="text-[11px] opacity-80">
                              {new Intl.DateTimeFormat(undefined, { timeZone: OWNER_TZ, month: 'short' }).format(d)}
                            </p>
                            <p className="text-[10px] mt-1 opacity-70">{list.length} open</p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Times */}
                    {selectedDate && (
                      <>
                        <h2 className="text-base font-semibold mt-4 mb-3">
                          {formatDay(slotInstants(slotsForDate[0]).start, OWNER_TZ, true)}
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {slotsForDate.map((slot) => (
                            <button
                              key={slot.id}
                              type="button"
                              onClick={() => {
                                setSelectedSlot(slot);
                                setStep('form');
                              }}
                              className="p-3 rounded-xl border bg-card hover:border-primary hover:shadow-md transition-all text-center"
                            >
                              <p className="font-medium text-sm flex items-center justify-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                {timeLabel(slot, OWNER_TZ)}
                              </p>
                              {showLocal && <p className="text-[11px] text-muted-foreground mt-1">{timeLabel(slot, visitorTz)} your time</p>}
                              <p className="text-[11px] text-muted-foreground">{slotMinutes(slot)} min</p>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </motion.div>
            )}

            {/* Step 3: details */}
            {step === 'form' && selectedSlot && service && (
              <motion.div key="form" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="mb-4"
                  onClick={() => {
                    setStep('time');
                    setSelectedSlot(null);
                  }}
                >
                  <ArrowLeft className="w-4 h-4 mr-1" /> Change time
                </Button>

                <Card className="mb-5">
                  <CardContent className="py-4 space-y-1.5 text-sm">
                    <p className="font-semibold">{service}</p>
                    <p className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-primary" />
                      {formatDay(slotInstants(selectedSlot).start, OWNER_TZ, true)}
                    </p>
                    <p className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-primary" />
                      {timeLabel(selectedSlot, OWNER_TZ)} GMT · {slotMinutes(selectedSlot)} min
                    </p>
                    {showLocal && (
                      <p className="flex items-center gap-2 text-muted-foreground">
                        <Globe className="w-4 h-4" />
                        {formatDay(slotInstants(selectedSlot).start, visitorTz)}, {timeLabel(selectedSlot, visitorTz)} your time
                      </p>
                    )}
                  </CardContent>
                </Card>

                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  {/* Honeypot: hidden from people, filled by bots */}
                  <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
                    <label>
                      Website
                      <input
                        tabIndex={-1}
                        autoComplete="off"
                        value={formData.website}
                        onChange={(e) => setFormData((p) => ({ ...p, website: e.target.value }))}
                      />
                    </label>
                  </div>
                  <div>
                    <label htmlFor="b-name" className="text-sm font-medium mb-1 block">Name *</label>
                    <Input id="b-name" autoComplete="name" value={formData.name} onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))} required placeholder="Your full name" maxLength={100} />
                  </div>
                  <div>
                    <label htmlFor="b-email" className="text-sm font-medium mb-1 block">Email *</label>
                    <Input id="b-email" type="email" autoComplete="email" inputMode="email" value={formData.email} onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))} required placeholder="you@example.com" maxLength={255} />
                  </div>
                  <div>
                    <label htmlFor="b-phone" className="text-sm font-medium mb-1 block">WhatsApp number *</label>
                    <Input id="b-phone" type="tel" autoComplete="tel" inputMode="tel" value={formData.phone} onChange={(e) => setFormData((p) => ({ ...p, phone: cleanPhone(e.target.value) }))} required placeholder="+233 24 123 4567" maxLength={30} />
                  </div>
                  <div>
                    <label htmlFor="b-msg" className="text-sm font-medium mb-1 block">What do you need help with? *</label>
                    <Textarea
                      id="b-msg"
                      value={formData.message}
                      onChange={(e) => setFormData((p) => ({ ...p, message: e.target.value }))}
                      placeholder="Describe your project, your goals, or what you'd like to learn."
                      rows={4}
                      maxLength={1500}
                      required
                    />
                    <p className="text-[11px] text-muted-foreground text-right mt-1">{formData.message.length}/1500</p>
                  </div>
                  <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Booking...
                      </>
                    ) : (
                      'Request this time'
                    )}
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    I'll confirm by email or WhatsApp. Your details are used only to arrange this session.
                  </p>
                </form>
              </motion.div>
            )}

            {/* Step 4: done */}
            {step === 'success' && (
              <motion.div key="success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-8">
                <CheckCircle2 className="w-16 h-16 text-primary mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">Booking request received</h2>
                {booked ? (
                  <>
                    <p className="text-muted-foreground mb-6">
                      Thanks, {booked.name.split(' ')[0]}. I'll confirm your session by email or WhatsApp.
                    </p>
                    <Card className="text-left mb-6">
                      <CardContent className="py-4 space-y-1.5 text-sm">
                        <p>
                          <span className="text-muted-foreground">Reference:</span> <span className="font-mono font-semibold">{booked.ref}</span>
                        </p>
                        <p>
                          <span className="text-muted-foreground">Service:</span> {booked.service}
                        </p>
                        <p>
                          <span className="text-muted-foreground">When:</span> {formatDay(slotInstants(booked.slot).start, OWNER_TZ, true)},{' '}
                          {timeLabel(booked.slot, OWNER_TZ)} GMT
                        </p>
                        {showLocal && (
                          <p className="text-muted-foreground">
                            ({formatDay(slotInstants(booked.slot).start, visitorTz)}, {timeLabel(booked.slot, visitorTz)} your time)
                          </p>
                        )}
                      </CardContent>
                    </Card>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-6">
                      <Button asChild>
                        <a
                          href={googleCalendarUrl(booked.slot, eventTitle(booked.service), `Booking reference ${booked.ref}. Booked at justiceansah.com/booking`)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Calendar className="w-4 h-4 mr-2" /> Add to Google Calendar
                        </a>
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          downloadIcs(
                            `booking-${booked.ref}.ics`,
                            icsFile(booked.slot, booked.ref, eventTitle(booked.service), `Booking reference ${booked.ref}. Booked at justiceansah.com/booking`)
                          )
                        }
                      >
                        <Calendar className="w-4 h-4 mr-2" /> Apple / Outlook (.ics)
                      </Button>
                    </div>
                    <div className="text-sm text-muted-foreground mb-6 space-y-2">
                      <p>Need to reschedule or cancel? Send me your reference:</p>
                      <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <Button asChild variant="outline" size="sm">
                          <a
                            href={`https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(`Hi Justice, about my booking ${booked.ref}: I'd like to reschedule/cancel.`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <MessageCircle className="w-4 h-4 mr-2" /> WhatsApp
                          </a>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Booking ${booked.ref}: reschedule or cancel`)}`}>
                            <Mail className="w-4 h-4 mr-2" /> Email
                          </a>
                        </Button>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground mb-6">Thank you. I'll be in touch shortly.</p>
                )}
                <Button onClick={resetBooking} variant="ghost">
                  Book another session
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Booking;
