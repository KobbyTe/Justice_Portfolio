import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useRateLimit } from '@/hooks/useRateLimit';
import { supabase } from '@/integrations/supabase/client';
import { loadAvailability, type Availability } from '@/lib/slotStore';
import { generateAppointments, instant, stillAvailable, timeLine, toMin, type Appointment } from '@/lib/scheduling';
import {
  OWNER_TZ,
  OWNER_TZ_LABEL,
  downloadIcs,
  formatDay,
  formatTime,
  googleCalendarUrl,
  icsFile,
  makeBookingRef,
  packMessage,
  rememberBooked,
  bookedInThisBrowser,
  shortZoneName,
  slotInstants,
  visitorDiffersFromOwner,
  visitorTimeZone,
  type SlotTimes,
} from '@/lib/booking';
import {
  DEFAULT_CONFIG,
  PATHWAYS,
  loadBookingConfig,
  pathwayById,
  priceLabel,
  variantFor,
  type BookingConfig,
  type Currency,
  type Field,
  type PathwayDef,
} from '@/lib/bookingConfig';
import { divisionIcon } from '@/lib/divisionIcon';
import SEO from '@/components/SEO';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Calendar, Clock, CheckCircle2, ArrowLeft, Globe, Loader2, Mail, MessageCircle, RefreshCw, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { sendBookingEmails } from '@/lib/bookingEmails';

type Step = 'pathway' | 'details' | 'time' | 'success';
const STEPS: { key: Step; label: string }[] = [
  { key: 'pathway', label: 'Service' },
  { key: 'details', label: 'Details' },
  { key: 'time', label: 'Date & time' },
];

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const cleanPhone = (s: string) => s.replace(/[^\d+\-() ]/g, '').slice(0, 30);
const selectClass =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

type Answers = Record<string, string | string[]>;
type Contact = { name: string; email: string; phone: string; website: string };

const answerText = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(', ') : (v || '').trim());

const Booking = () => {
  const [params] = useSearchParams();
  const [cfg, setCfg] = useState<BookingConfig>(DEFAULT_CONFIG);
  const [avail, setAvail] = useState<Availability>({ windows: [], busy: [] });
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState<Currency>(() => (visitorTimeZone() === OWNER_TZ ? 'GHS' : 'USD'));
  const [pathway, setPathway] = useState<PathwayDef | null>(() => pathwayById(params.get('service')));
  const [step, setStep] = useState<Step>(() => (pathwayById(params.get('service')) ? 'details' : 'pathway'));
  const [answers, setAnswers] = useState<Answers>(() => (params.get('type') ? { type: params.get('type')! } : {}));
  const [contact, setContact] = useState<Contact>({ name: '', email: '', phone: '', website: '' });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Appointment | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailStatus, setEmailStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [booked, setBooked] = useState<{
    ref: string;
    appt: SlotTimes;
    pathway: PathwayDef;
    summary: string;
    name: string;
    service: string;
    duration: number;
  } | null>(null);
  const { checkRateLimit } = useRateLimit(10000, 3, 300000);
  const topRef = useRef<HTMLDivElement>(null);
  const visitorTz = visitorTimeZone();

  const loadAll = async () => {
    setLoading(true);
    try {
      const [config, a] = await Promise.all([loadBookingConfig(), loadAvailability()]);
      setCfg(config);
      setAvail({ ...a, busy: [...a.busy, ...bookedInThisBrowser()] });
      return { config, a: { ...a, busy: [...a.busy, ...bookedInThisBrowser()] } };
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [step]);

  const settings = pathway ? cfg.pathways[pathway.id] : null;
  const enabledPathways = PATHWAYS.filter((p) => cfg.pathways[p.id].enabled);

  // The specific service chosen in the form decides the appointment length.
  const variant = pathway ? variantFor(pathway, answers) : null;
  const duration = variant ? cfg.durations[variant.id] ?? variant.defaultDuration : null;
  const durationRange = (p: PathwayDef) => {
    const ds = [...new Set(p.variants.map((v) => cfg.durations[v.id] ?? v.defaultDuration))].sort((a, b) => a - b);
    return ds.length > 1 ? `${ds[0]}–${ds[ds.length - 1]} min` : `${ds[0]} min`;
  };

  const genOptions = (c: BookingConfig, d: number) => ({
    duration: d,
    buffer: c.availability.buffer,
    notBefore: Date.now() + c.availability.minNoticeHours * 3600_000,
    days: settings?.days,
    from: settings?.from,
    to: settings?.to,
  });

  // Individual appointments of exactly `duration` minutes inside the open windows.
  const appointments = useMemo(
    () => (settings && duration ? generateAppointments(avail.windows, avail.busy, genOptions(cfg, duration)) : []),
    [avail, settings, duration, cfg]
  );
  const days = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const a of appointments) map.set(a.slot_date, [...(map.get(a.slot_date) || []), a]);
    return [...map.entries()];
  }, [appointments]);

  useEffect(() => {
    if (!days.length) setSelectedDate(null);
    else if (!selectedDate || !days.some(([d]) => d === selectedDate)) setSelectedDate(days[0][0]);
  }, [days]);

  const slotsForDate = days.find(([d]) => d === selectedDate)?.[1] || [];
  const showLocal = appointments.length > 0 && visitorDiffersFromOwner(slotInstants(appointments[0]).start);

  const timeLabel = (s: SlotTimes, tz: string) => {
    const { start, end } = slotInstants(s);
    return `${formatTime(start, tz)} – ${formatTime(end, tz)}`;
  };

  const setAnswer = (key: string, value: string | string[]) => setAnswers((a) => ({ ...a, [key]: value }));

  const choosePathway = (p: PathwayDef) => {
    if (pathway?.id !== p.id) setAnswers({});
    setPathway(p);
    setStep('details');
  };

  // ---------- details step ----------
  const validateDetails = () => {
    if (!pathway) return false;
    for (const f of pathway.fields) {
      if (!f.required) continue;
      const v = answers[f.key];
      if (!answerText(v)) {
        toast.error(`Please fill in: ${f.label}`);
        document.getElementById(`f-${f.key}`)?.focus();
        return false;
      }
      if (f.type === 'number' && !(Number(v) >= 1)) {
        toast.error(`${f.label} must be at least 1`);
        return false;
      }
    }
    if (!contact.name.trim()) return toast.error('Please enter your name'), false;
    if (!EMAIL_RE.test(contact.email.trim())) return toast.error('Please enter a valid email address'), false;
    if (cleanPhone(contact.phone).replace(/\D/g, '').length < 7) return toast.error('Please enter your WhatsApp number'), false;
    return true;
  };

  const answerLines = (chosen?: Appointment): [string, string][] => {
    if (!pathway || !settings) return [];
    const lines: [string, string][] = pathway.fields.map((f) => [
      f.label,
      f.type === 'budget' && answerText(answers[f.key]) ? `${answerText(answers[f.key])}` : answerText(answers[f.key]),
    ]);
    if (chosen) {
      lines.unshift(['Time', timeLine(chosen)]);
      lines.unshift(['Date', chosen.slot_date]);
    }
    lines.push(['Duration', `${duration} min`]);
    lines.push(['Price shown', priceLabel(settings, currency)]);
    return lines;
  };

  // ---------- submit ----------
  const submit = async (appt: Appointment) => {
    if (isSubmitting || !pathway || !settings || !variant || !duration) return;
    if (contact.website) {
      setStep('success');
      return;
    }
    const { allowed, message } = checkRateLimit();
    if (!allowed) return toast.error(message);

    setIsSubmitting(true);
    // Re-check against the latest availability right before saving.
    const fresh = await loadAll();
    const notBefore = Date.now() + fresh.config.availability.minNoticeHours * 3600_000;
    if (
      toMin(appt.end_time) - toMin(appt.start_time) !== duration ||
      !stillAvailable(appt, fresh.a.windows, fresh.a.busy, fresh.config.availability.buffer, notBefore)
    ) {
      setIsSubmitting(false);
      setChosen(null);
      toast.error('Sorry, that time is no longer available. Please choose another.');
      return;
    }

    const ref = makeBookingRef();
    const name = contact.name.trim();
    const email = contact.email.trim().toLowerCase();
    const phone = cleanPhone(contact.phone).trim();
    const service = pathway.variants.length > 1 ? `${pathway.name}: ${variant.label}` : pathway.name;
    const packed = packMessage(service, ref, answerLines(appt));

    try {
      const { error } = await supabase.from('bookings').insert([{ slot_id: appt.slot_id, name, email, phone, message: packed }]);
      if (error) throw error;
      rememberBooked(appt);

      const start = slotInstants(appt).start;
      const when = `${formatDay(start, OWNER_TZ, true)}, ${timeLabel(appt, OWNER_TZ)} GMT`;

      import('@/utils/notifications')
        .then(({ sendNotification }) => sendNotification(`New booking: ${service}`, `${name}, ${when}, ${duration} min (${ref})`, '/kyema'))
        .catch(() => {});

      supabase.functions
        .invoke('create-booking-event', {
          body: { slot_date: appt.slot_date, start_time: appt.start_time, end_time: appt.end_time, name, email, phone, message: packed, timeZone: OWNER_TZ },
        })
        .then(({ error: calErr }) => calErr && console.error('Calendar sync failed:', calErr));

      // The client's own description of the work, for the notification.
      const textField = pathway.fields.find((f) => f.type === 'textarea');
      const projectText = textField ? answerText(answers[textField.key]).slice(0, 500) : '';
      // The notification text from the spec, so the client can send it on in one tap.
      const summary = [
        'NEW WEBSITE BOOKING',
        '',
        `Reference: ${ref}`,
        `Client: ${name}`,
        `Service: ${service}`,
        `Date: ${formatDay(start, OWNER_TZ, true)}`,
        `Time: ${timeLabel(appt, OWNER_TZ)}`,
        `Duration: ${duration} minutes`,
        `Time zone: ${OWNER_TZ_LABEL}`,
        `Email: ${email}`,
        `WhatsApp: ${phone}`,
        ...(projectText ? ['', `Message: ${projectText}`] : []),
      ].join('\n');

      setBooked({ ref, appt, pathway, summary, name, service, duration });
      setStep('success');

      // Emails go out only now that the booking is saved. A failure here never
      // affects the booking; the reference makes retries safe on the server.
      const details = answerLines()
        .filter(([label, value]) => value && !['Duration', 'Price shown'].includes(label))
        .map(([label, value]) => `${label}: ${value}`)
        .join('\n');
      setEmailStatus('sending');
      sendBookingEmails({
        ref, name, email, phone, service,
        date: appt.slot_date,
        start: appt.start_time.slice(0, 5),
        end: appt.end_time.slice(0, 5),
        duration,
        message: details.slice(0, 2000),
      }).then((ok) => setEmailStatus(ok ? 'sent' : 'failed'));
    } catch (e: any) {
      toast.error(`Sorry, the booking didn't go through: ${e?.message || 'please try again'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const reset = () => {
    setEmailStatus('idle');
    setChosen(null);
    setPathway(null);
    setAnswers({});
    setBooked(null);
    setStep('pathway');
    loadAll();
  };

  // ---------- field renderer ----------
  const renderField = (f: Field) => {
    const id = `f-${f.key}`;
    const v = answers[f.key];
    const label = (
      <label htmlFor={id} className="text-sm font-medium mb-1.5 block">
        {f.label}
        {f.required && ' *'}
      </label>
    );
    let control: JSX.Element;
    switch (f.type) {
      case 'select':
        control = (
          <select id={id} className={selectClass} value={(v as string) || ''} onChange={(e) => setAnswer(f.key, e.target.value)}>
            <option value="">Choose…</option>
            {f.options!.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        );
        break;
      case 'budget':
        control = (
          <select id={id} className={selectClass} value={(v as string) || ''} onChange={(e) => setAnswer(f.key, e.target.value)}>
            <option value="">Choose a range…</option>
            {cfg.budgets[currency].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        );
        break;
      case 'radio':
        control = (
          <div id={id} role="radiogroup" className="flex flex-wrap gap-2" tabIndex={-1}>
            {f.options!.map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={v === o}
                onClick={() => setAnswer(f.key, o)}
                className={`px-3 py-2 rounded-lg border text-sm transition-colors ${
                  v === o ? 'bg-primary text-primary-foreground border-primary' : 'bg-card hover:border-primary'
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        );
        break;
      case 'chips': {
        const list = (v as string[]) || [];
        control = (
          <div id={id} className="flex flex-wrap gap-2" tabIndex={-1}>
            {f.options!.map((o) => {
              const on = list.includes(o);
              return (
                <button
                  key={o}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setAnswer(f.key, on ? list.filter((x) => x !== o) : [...list, o])}
                  className={`px-3 py-1.5 rounded-full border text-sm transition-colors ${
                    on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card hover:border-primary'
                  }`}
                >
                  {o}
                </button>
              );
            })}
          </div>
        );
        break;
      }
      case 'textarea':
        control = (
          <>
            <Textarea id={id} rows={3} maxLength={f.max} placeholder={f.placeholder} value={(v as string) || ''} onChange={(e) => setAnswer(f.key, e.target.value)} />
            {f.max && <p className="text-[11px] text-muted-foreground text-right mt-1">{((v as string) || '').length}/{f.max}</p>}
          </>
        );
        break;
      case 'number':
        control = (
          <Input id={id} type="number" inputMode="numeric" min={1} max={1000} className="w-32" placeholder={f.placeholder} value={(v as string) || ''} onChange={(e) => setAnswer(f.key, e.target.value.replace(/\D/g, '').slice(0, 4))} />
        );
        break;
      default:
        control = <Input id={id} maxLength={f.max} placeholder={f.placeholder} value={(v as string) || ''} onChange={(e) => setAnswer(f.key, e.target.value)} />;
    }
    return (
      <div key={f.key}>
        {label}
        {control}
        {f.help && <p className="text-xs text-muted-foreground mt-1">{f.help}</p>}
      </div>
    );
  };

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const CurrencyToggle = () => (
    <div className="inline-flex rounded-lg border p-0.5 text-xs" role="group" aria-label="Currency">
      {(['GHS', 'USD'] as Currency[]).map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => setCurrency(c)}
          aria-pressed={currency === c}
          className={`px-2.5 py-1 rounded-md ${currency === c ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
        >
          {c}
        </button>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Book a Service"
        description="Book a consultation with Justice Ansah: creative product design, technology and engineering, AI training and consulting, or STEM education. Choose a time online."
        url="/booking"
      />
      <Navigation />
      <main className="pt-24 pb-16 px-4">
        <div ref={topRef} className="max-w-2xl mx-auto scroll-mt-24">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold mb-3">Book a Service</h1>
            <p className="text-muted-foreground">Choose what you need, tell me about it, and pick a time.</p>
          </motion.div>

          {step !== 'success' && (
            <ol className="flex items-center justify-center gap-2 sm:gap-4 mb-8 text-xs sm:text-sm" aria-label="Booking steps">
              {STEPS.map((s, i) => (
                <li key={s.key} className="flex items-center gap-2">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold ${
                      i < stepIndex ? 'bg-primary text-primary-foreground border-primary' : i === stepIndex ? 'border-primary text-primary' : 'border-border text-muted-foreground'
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
            {/* 1. Pathway */}
            {step === 'pathway' && (
              <motion.div key="pathway" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <div className="flex items-center justify-between mb-3 gap-2">
                  <h2 className="text-lg font-semibold">What do you need?</h2>
                  <CurrencyToggle />
                </div>
                {loading ? (
                  <div className="py-16 flex justify-center text-muted-foreground">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {enabledPathways.map((p) => {
                      const Icon = divisionIcon(p.icon);
                      const s = cfg.pathways[p.id];
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => choosePathway(p)}
                          className="p-4 rounded-xl border bg-card text-left hover:border-primary hover:shadow-md transition-all flex flex-col gap-2"
                        >
                          <Icon className="w-6 h-6 text-primary" aria-hidden="true" />
                          <span className="font-semibold text-sm">{p.name}</span>
                          <span className="text-xs text-muted-foreground">{p.short}</span>
                          <span className="text-xs mt-auto pt-2 flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {durationRange(p)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-foreground">
                              <Tag className="w-3 h-3" /> {priceLabel(s, currency)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* 2. Details */}
            {step === 'details' && pathway && settings && (
              <motion.div key="details" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <div className="flex items-center justify-between mb-4 gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setStep('pathway')}>
                    <ArrowLeft className="w-4 h-4 mr-1" /> Change service
                  </Button>
                  <CurrencyToggle />
                </div>
                <Card className="mb-5">
                  <CardContent className="py-4 text-sm space-y-1">
                    <p className="font-semibold">{pathway.name}</p>
                    <p className="text-muted-foreground flex flex-wrap gap-x-4">
                      <span>{duration ? `${duration}-minute appointment` : `${durationRange(pathway)} appointments`}</span>
                      <span>{priceLabel(settings, currency)}</span>
                    </p>
                    {settings.price.note && <p className="text-xs text-muted-foreground">{settings.price.note}</p>}
                  </CardContent>
                </Card>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (validateDetails()) setStep('time');
                  }}
                  className="space-y-5"
                  noValidate
                >
                  {pathway.fields.map(renderField)}

                  <div className="pt-2 border-t space-y-4">
                    <h3 className="text-sm font-semibold pt-3">Your contact details</h3>
                    <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
                      <label>
                        Website
                        <input tabIndex={-1} autoComplete="off" value={contact.website} onChange={(e) => setContact((c) => ({ ...c, website: e.target.value }))} />
                      </label>
                    </div>
                    <div>
                      <label htmlFor="c-name" className="text-sm font-medium mb-1.5 block">Name *</label>
                      <Input id="c-name" autoComplete="name" maxLength={100} placeholder="Your full name" value={contact.name} onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))} />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="c-email" className="text-sm font-medium mb-1.5 block">Email *</label>
                        <Input id="c-email" type="email" inputMode="email" autoComplete="email" maxLength={255} placeholder="you@example.com" value={contact.email} onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))} />
                      </div>
                      <div>
                        <label htmlFor="c-phone" className="text-sm font-medium mb-1.5 block">WhatsApp number *</label>
                        <Input id="c-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} placeholder="+233 24 123 4567" value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: cleanPhone(e.target.value) }))} />
                      </div>
                    </div>
                  </div>
                  <Button type="submit" size="lg" className="w-full">
                    Next: choose a date and time
                  </Button>
                </form>
              </motion.div>
            )}

            {/* 3. Time */}
            {step === 'time' && pathway && settings && (
              <motion.div key="time" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <div className="flex items-center justify-between mb-4 gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setStep('details')}>
                    <ArrowLeft className="w-4 h-4 mr-1" /> Back to details
                  </Button>
                  <Button variant="ghost" size="sm" onClick={loadAll} disabled={loading} aria-label="Refresh available times">
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
                <p className="text-sm font-semibold mb-1">{pathway.name}</p>
                <p className="flex items-start gap-2 text-xs text-muted-foreground mb-4">
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>
                    {variant && pathway.variants.length > 1 ? `${variant.label}: ` : ''}
                    {duration}-minute appointment. Times are in {OWNER_TZ_LABEL}.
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
                      <p className="text-muted-foreground">There are no open times for this service right now.</p>
                      <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <Button asChild variant="outline">
                          <a href={`https://wa.me/${settings.notifyWhatsApp}?text=${encodeURIComponent(`Hi Justice, I'd like to book: ${pathway.name}. When are you available?`)}`} target="_blank" rel="noopener noreferrer">
                            <MessageCircle className="w-4 h-4 mr-2" /> Ask on WhatsApp
                          </a>
                        </Button>
                        <Button asChild variant="outline">
                          <a href={`mailto:${settings.notifyEmail}?subject=${encodeURIComponent(`Booking request: ${pathway.name}`)}`}>
                            <Mail className="w-4 h-4 mr-2" /> Email me
                          </a>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x" role="listbox" aria-label="Available days">
                      {days.map(([date, list]) => {
                        const d = slotInstants(list[0]).start;
                        const active = date === selectedDate;
                        const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, { timeZone: OWNER_TZ, ...o }).format(d);
                        return (
                          <button
                            key={date}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => setSelectedDate(date)}
                            className={`snap-start shrink-0 w-20 p-3 rounded-xl border text-center transition-all ${active ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-card hover:border-primary'}`}
                          >
                            <p className="text-[11px] uppercase tracking-wide opacity-80">{part({ weekday: 'short' })}</p>
                            <p className="text-xl font-bold leading-tight">{part({ day: 'numeric' })}</p>
                            <p className="text-[11px] opacity-80">{part({ month: 'short' })}</p>
                            <p className="text-[10px] mt-1 opacity-70">{list.length} open</p>
                          </button>
                        );
                      })}
                    </div>
                    {selectedDate && slotsForDate.length > 0 && (
                      <>
                        <h2 className="text-base font-semibold mt-4 mb-3">{formatDay(slotInstants(slotsForDate[0]).start, OWNER_TZ, true)}</h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {slotsForDate.map((appt) => {
                            const key = `${appt.slot_date} ${appt.start_time}`;
                            const isChosen = !!chosen && chosen.slot_date === appt.slot_date && chosen.start_time === appt.start_time;
                            return (
                              <button
                                key={key}
                                type="button"
                                disabled={isSubmitting}
                                aria-pressed={isChosen}
                                onClick={() => setChosen(appt)}
                                className={`p-3 rounded-xl border transition-all text-center disabled:opacity-50 ${
                                  isChosen ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-card hover:border-primary hover:shadow-md'
                                }`}
                              >
                                <p className="font-medium text-sm">{timeLabel(appt, OWNER_TZ)}</p>
                                {showLocal && <p className="text-[11px] opacity-75 mt-1">{timeLabel(appt, visitorTz)} your time</p>}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                    {chosen && appointments.some((a) => a.slot_date === chosen.slot_date && a.start_time === chosen.start_time) && (
                      <Card className="mt-5">
                        <CardContent className="py-4 space-y-3">
                          <div className="text-sm space-y-0.5">
                            <p className="font-semibold">{variant && pathway.variants.length > 1 ? `${pathway.name}: ${variant.label}` : pathway.name}</p>
                            <p>{formatDay(slotInstants(chosen).start, OWNER_TZ, true)}</p>
                            <p>
                              {timeLabel(chosen, OWNER_TZ)} GMT · {duration} min
                            </p>
                            <p className="text-muted-foreground">
                              {contact.name.trim()} · {contact.email.trim()} · {priceLabel(settings, currency)}
                            </p>
                          </div>
                          <Button className="w-full" size="lg" disabled={isSubmitting} onClick={() => submit(chosen)}>
                            {isSubmitting ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Sending…
                              </>
                            ) : (
                              'Request this booking'
                            )}
                          </Button>
                          <p className="text-xs text-muted-foreground text-center">I'll confirm by email or WhatsApp.</p>
                        </CardContent>
                      </Card>
                    )}
                  </>
                )}
              </motion.div>
            )}

            {/* 4. Done */}
            {step === 'success' && (
              <motion.div key="success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-8">
                <CheckCircle2 className="w-16 h-16 text-primary mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">Booking request received</h2>
                {booked ? (
                  <>
                    <p className="text-muted-foreground mb-2">Thanks, {booked.name.split(' ')[0]}. Your booking has been saved.</p>
                    <p className="text-sm mb-6 text-muted-foreground" aria-live="polite">
                      {emailStatus === 'sending' && 'Sending your confirmation email…'}
                      {emailStatus === 'sent' && `A confirmation email is on its way to ${contact.email.trim()}.`}
                      {emailStatus === 'failed' && "We couldn't send the confirmation email just now, but your booking is saved. I'll confirm by email or WhatsApp."}
                    </p>
                    <Card className="text-left mb-6">
                      <CardContent className="py-4 space-y-1.5 text-sm">
                        <p><span className="text-muted-foreground">Reference:</span> <span className="font-mono font-semibold">{booked.ref}</span></p>
                        <p><span className="text-muted-foreground">Service:</span> {booked.service}</p>
                        <p>
                          <span className="text-muted-foreground">When:</span> {formatDay(slotInstants(booked.appt).start, OWNER_TZ, true)}, {timeLabel(booked.appt, OWNER_TZ)} GMT · {booked.duration} min
                        </p>
                        {visitorDiffersFromOwner(slotInstants(booked.appt).start) && (
                          <p className="text-muted-foreground">
                            ({formatDay(slotInstants(booked.appt).start, visitorTz)}, {timeLabel(booked.appt, visitorTz)} your time)
                          </p>
                        )}
                        {cfg.pathways[booked.pathway.id].confirmationNote && (
                          <p className="pt-2 whitespace-pre-line">{cfg.pathways[booked.pathway.id].confirmationNote}</p>
                        )}
                      </CardContent>
                    </Card>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-6">
                      <Button asChild>
                        <a href={googleCalendarUrl(booked.appt, `${booked.service} with Justice Ansah`, `Booking reference ${booked.ref}`)} target="_blank" rel="noopener noreferrer">
                          <Calendar className="w-4 h-4 mr-2" /> Add to Google Calendar
                        </a>
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => downloadIcs(`booking-${booked.ref}.ics`, icsFile(booked.appt, booked.ref, `${booked.service} with Justice Ansah`, `Booking reference ${booked.ref}`))}
                      >
                        <Calendar className="w-4 h-4 mr-2" /> Apple / Outlook (.ics)
                      </Button>
                    </div>
                    <div className="text-sm text-muted-foreground mb-6 space-y-2">
                      <p>Send me your booking details now, or later to reschedule or cancel:</p>
                      <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <Button asChild variant="outline" size="sm">
                          <a href={`https://wa.me/${cfg.pathways[booked.pathway.id].notifyWhatsApp}?text=${encodeURIComponent(booked.summary)}`} target="_blank" rel="noopener noreferrer">
                            <MessageCircle className="w-4 h-4 mr-2" /> Send on WhatsApp
                          </a>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <a href={`mailto:${cfg.pathways[booked.pathway.id].notifyEmail}?subject=${encodeURIComponent(`Booking ${booked.ref}: ${booked.service}`)}&body=${encodeURIComponent(booked.summary)}`}>
                            <Mail className="w-4 h-4 mr-2" /> Send by email
                          </a>
                        </Button>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground mb-6">Thank you. I'll be in touch shortly.</p>
                )}
                <Button onClick={reset} variant="ghost">Book another service</Button>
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
