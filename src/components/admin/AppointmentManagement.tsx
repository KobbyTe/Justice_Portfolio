import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { publishOpenSlots } from '@/lib/slotStore';
import { slotInstants, slotMinutes, unpackMessage } from '@/lib/booking';
import BookingSettings from '@/components/admin/BookingSettings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Calendar,
  Plus,
  Trash2,
  Clock,
  User,
  Mail,
  Phone,
  MessageSquare,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Ban,
  MessageCircle,
  Repeat,
} from 'lucide-react';
import { toast } from 'sonner';
import { format, addDays, startOfWeek, parseISO } from 'date-fns';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ACTIVE = new Set(['pending', 'confirmed']);

type Slot = { id: string; slot_date: string; start_time: string; end_time: string; is_available: boolean };
type Booking = {
  id: string;
  slot_id: string;
  name: string;
  email: string;
  phone: string | null;
  message: string | null;
  status: string;
  created_at: string;
  appointment_slots: { slot_date: string; start_time: string; end_time: string } | null;
};

const toMin = (t: string) => {
  const [h, m] = t.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
};
const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) =>
  toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
const slotLabel = (s: { slot_date: string; start_time: string; end_time: string }) =>
  `${format(parseISO(s.slot_date), 'EEE, MMM d')} · ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`;
const waNumber = (phone: string) => {
  const d = phone.replace(/\D/g, '');
  return d.startsWith('0') ? `233${d.slice(1)}` : d;
};

const AppointmentManagement = () => {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsOpen, setBookingsOpen] = useState(true);
  const [showPastSlots, setShowPastSlots] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [blockDate, setBlockDate] = useState('');
  const [rescheduling, setRescheduling] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [weekStartDate, setWeekStartDate] = useState(() => format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'));
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [timeSlots, setTimeSlots] = useState<{ start: string; end: string }[]>([{ start: '09:00', end: '10:00' }]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [slotsRes, bookingsRes] = await Promise.all([
      supabase.from('appointment_slots').select('*').order('slot_date', { ascending: true }).order('start_time', { ascending: true }),
      supabase.from('bookings').select('*, appointment_slots(slot_date, start_time, end_time)').order('created_at', { ascending: false }),
    ]);
    if (slotsRes.error) toast.error(`Could not load slots: ${slotsRes.error.message}`);
    setSlots((slotsRes.data as Slot[]) || []);
    setBookings((bookingsRes.data as unknown as Booking[]) || []);
    // Keep the public booking page's list of open times in step with these changes.
    if (slotsRes.data) {
      publishOpenSlots(slotsRes.data, bookingsRes.data || []).catch((e) =>
        toast.error(`Could not update the booking page's open times: ${e.message}`)
      );
    }
  };

  const now = Date.now();
  const isPast = (s: { slot_date: string; start_time: string; end_time: string }) => slotInstants(s).end.getTime() < now;

  const activeBySlot = useMemo(() => {
    const m = new Map<string, Booking[]>();
    for (const b of bookings) {
      if (!ACTIVE.has(b.status)) continue;
      m.set(b.slot_id, [...(m.get(b.slot_id) || []), b]);
    }
    return m;
  }, [bookings]);

  // ---------- bulk scheduling ----------
  const toggleDay = (i: number) => setSelectedDays((p) => (p.includes(i) ? p.filter((d) => d !== i) : [...p, i].sort()));
  const selectAllDays = () => setSelectedDays(selectedDays.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6]);
  const selectWeekdays = () => setSelectedDays([0, 1, 2, 3, 4]);

  const addTimeSlot = () => {
    const last = timeSlots[timeSlots.length - 1];
    const nextStart = last?.end || '09:00';
    const [h, m] = nextStart.split(':').map(Number);
    const nextEnd = `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    setTimeSlots((p) => [...p, { start: nextStart, end: nextEnd }]);
  };
  const removeTimeSlot = (i: number) => setTimeSlots((p) => p.filter((_, j) => j !== i));
  const updateTimeSlot = (i: number, field: 'start' | 'end', value: string) =>
    setTimeSlots((p) => p.map((ts, j) => (j === i ? { ...ts, [field]: value } : ts)));

  const timeProblems = useMemo(() => {
    const problems: string[] = [];
    timeSlots.forEach((ts, i) => {
      if (!ts.start || !ts.end) problems.push(`Time ${i + 1} is incomplete`);
      else if (toMin(ts.end) <= toMin(ts.start)) problems.push(`Time ${i + 1} ends before it starts`);
    });
    for (let i = 0; i < timeSlots.length; i++)
      for (let j = i + 1; j < timeSlots.length; j++)
        if (timeSlots[i].start && timeSlots[j].start && overlaps(timeSlots[i], timeSlots[j]))
          problems.push(`Times ${i + 1} and ${j + 1} overlap`);
    return problems;
  }, [timeSlots]);

  const handleBulkAdd = async () => {
    if (!selectedDays.length) return toast.error('Select at least one day');
    if (!timeSlots.length || timeProblems.length) return toast.error(timeProblems[0] || 'Add at least one time');

    const weekStart = parseISO(weekStartDate);
    const toInsert: { slot_date: string; start_time: string; end_time: string }[] = [];
    let skippedPast = 0;
    let skippedClash = 0;
    for (const dayIndex of selectedDays) {
      const dateStr = format(addDays(weekStart, dayIndex), 'yyyy-MM-dd');
      const existing = slots.filter((s) => s.slot_date === dateStr).map((s) => ({ start: s.start_time, end: s.end_time }));
      for (const ts of timeSlots) {
        const candidate = { slot_date: dateStr, start_time: ts.start, end_time: ts.end };
        if (slotInstants(candidate).start.getTime() <= now) {
          skippedPast++;
          continue;
        }
        if (existing.some((e) => overlaps(e, ts))) {
          skippedClash++;
          continue;
        }
        toInsert.push(candidate);
      }
    }
    const notes = [
      skippedClash ? `${skippedClash} skipped (already have a slot at that time)` : '',
      skippedPast ? `${skippedPast} skipped (in the past)` : '',
    ]
      .filter(Boolean)
      .join(', ');
    if (!toInsert.length) return toast.error(`No new slots to add. ${notes}`);

    setBusy(true);
    const { error } = await supabase.from('appointment_slots').insert(toInsert);
    setBusy(false);
    if (error) return toast.error(`Failed to add slots: ${error.message}`);
    toast.success(`${toInsert.length} slot(s) added${notes ? `. ${notes}` : ''}`);
    loadData();
  };

  // ---------- slots ----------
  const handleDeleteSlot = async (slot: Slot) => {
    const linked = bookings.filter((b) => b.slot_id === slot.id);
    const warn = linked.length
      ? `This slot has ${linked.length} booking(s). Deleting it also deletes them. Continue?`
      : 'Delete this slot?';
    if (!window.confirm(warn)) return;
    const { error } = await supabase.from('appointment_slots').delete().eq('id', slot.id);
    if (error) return toast.error('Failed to delete slot');
    toast.success('Slot deleted');
    loadData();
  };

  const setAvailability = async (ids: string[], value: boolean) => {
    if (!ids.length) return;
    const { error } = await supabase.from('appointment_slots').update({ is_available: value }).in('id', ids);
    if (error) throw error;
  };

  const handleToggleSlot = async (slot: Slot) => {
    try {
      await setAvailability([slot.id], !slot.is_available);
      toast.success(`Slot ${slot.is_available ? 'disabled' : 'enabled'}`);
      loadData();
    } catch {
      toast.error('Failed to update slot');
    }
  };

  const handleBlockDate = async (date: string, block: boolean) => {
    const ids = slots.filter((s) => s.slot_date === date).map((s) => s.id);
    if (!ids.length) return toast.error('There are no slots on that date');
    try {
      await setAvailability(ids, !block);
      toast.success(`${format(parseISO(date), 'EEE, MMM d')} ${block ? 'blocked' : 'reopened'}`);
      loadData();
    } catch {
      toast.error('Failed to update that day');
    }
  };

  // ---------- bookings ----------
  // A slot closes when a booking on it is confirmed. It reopens only when a
  // confirmed booking leaves it (cancelled, moved or deleted), so a slot you
  // closed by hand stays closed.
  const syncSlot = async (slotId: string, afterBookings: Booking[], hadConfirmed: boolean) => {
    const slot = slots.find((s) => s.id === slotId);
    if (!slot || isPast(slot)) return;
    const confirmed = afterBookings.some((b) => b.slot_id === slotId && b.status === 'confirmed');
    if (confirmed && slot.is_available) await setAvailability([slotId], false);
    else if (!confirmed && hadConfirmed && !slot.is_available) await setAvailability([slotId], true);
  };

  const handleUpdateBookingStatus = async (booking: Booking, status: string) => {
    if (status === 'confirmed') {
      const others = (activeBySlot.get(booking.slot_id) || []).filter((b) => b.id !== booking.id);
      if (others.some((b) => b.status === 'confirmed')) {
        return toast.error('Another booking is already confirmed for this time. Reschedule one of them first.');
      }
    }
    try {
      const { error } = await supabase.from('bookings').update({ status }).eq('id', booking.id);
      if (error) throw error;
      await syncSlot(booking.slot_id, bookings.map((b) => (b.id === booking.id ? { ...b, status } : b)), booking.status === 'confirmed');
      toast.success(`Booking ${status}`);
      loadData();
    } catch {
      toast.error('Failed to update booking');
    }
  };

  const handleReschedule = async (booking: Booking, newSlotId: string) => {
    if (newSlotId === booking.slot_id) return setRescheduling(null);
    try {
      const { error } = await supabase.from('bookings').update({ slot_id: newSlotId }).eq('id', booking.id);
      if (error) throw error;
      const after = bookings.map((b) => (b.id === booking.id ? { ...b, slot_id: newSlotId } : b));
      await syncSlot(booking.slot_id, after, booking.status === 'confirmed');
      await syncSlot(newSlotId, after, false);
      setRescheduling(null);
      toast.success('Booking moved. Let the client know the new time.');
      loadData();
    } catch {
      toast.error('Failed to reschedule');
    }
  };

  const handleDeleteBooking = async (booking: Booking) => {
    if (!window.confirm(`Delete ${booking.name}'s booking? This cannot be undone.`)) return;
    try {
      const { error } = await supabase.from('bookings').delete().eq('id', booking.id);
      if (error) throw error;
      await syncSlot(booking.slot_id, bookings.filter((b) => b.id !== booking.id), booking.status === 'confirmed');
      toast.success('Booking deleted');
      loadData();
    } catch {
      toast.error('Failed to delete booking');
    }
  };

  const statusColor = (status: string) =>
    status === 'confirmed' ? ('default' as const) : status === 'cancelled' ? ('destructive' as const) : ('secondary' as const);

  // Open future slots a booking can be moved to: available, and not already taken.
  const moveTargets = (booking: Booking) =>
    slots.filter(
      (s) =>
        s.id !== booking.slot_id &&
        s.is_available &&
        !isPast(s) &&
        !(activeBySlot.get(s.id) || []).length
    );

  const bySlotTime = (a: Booking, b: Booking) =>
    (a.appointment_slots ? slotInstants(a.appointment_slots).start.getTime() : 0) -
    (b.appointment_slots ? slotInstants(b.appointment_slots).start.getTime() : 0);
  const upcoming = bookings
    .filter((b) => ACTIVE.has(b.status) && b.appointment_slots && !isPast(b.appointment_slots))
    .sort(bySlotTime);
  const history = bookings.filter((b) => !upcoming.includes(b));
  const pendingCount = upcoming.filter((b) => b.status === 'pending').length;
  const conflictCount = [...activeBySlot.values()].filter((l) => l.length > 1).length;

  const visibleSlots = slots.filter((s) => showPastSlots || !isPast(s));
  const slotDays = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of visibleSlots) m.set(s.slot_date, [...(m.get(s.slot_date) || []), s]);
    return [...m.entries()];
  }, [visibleSlots]);

  const weekStart = parseISO(weekStartDate);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const createCount = selectedDays.length * timeSlots.length;

  const BookingCard = ({ booking }: { booking: Booking }) => {
    const { service, ref, details } = unpackMessage(booking.message);
    const conflict = ACTIVE.has(booking.status) && (activeBySlot.get(booking.slot_id) || []).length > 1;
    return (
      <div className={`p-4 rounded-lg border bg-card space-y-2 ${conflict ? 'border-destructive' : ''}`}>
        <div className="flex items-start justify-between flex-wrap gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={statusColor(booking.status)}>{booking.status}</Badge>
              {conflict && (
                <Badge variant="destructive" className="gap-1">
                  <AlertTriangle className="w-3 h-3" /> Double-booked
                </Badge>
              )}
              {ref && <span className="font-mono text-xs text-muted-foreground">{ref}</span>}
            </div>
            {booking.appointment_slots && (
              <p className="text-sm font-medium flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> {slotLabel(booking.appointment_slots)} GMT
              </p>
            )}
            {service && <p className="text-sm text-primary">{service}</p>}
          </div>
          <div className="flex gap-1 flex-wrap">
            {booking.status === 'pending' && (
              <Button size="sm" onClick={() => handleUpdateBookingStatus(booking, 'confirmed')}>
                Confirm
              </Button>
            )}
            {ACTIVE.has(booking.status) && (
              <>
                <Button size="sm" variant="outline" onClick={() => setRescheduling(rescheduling === booking.id ? null : booking.id)}>
                  <Repeat className="w-3 h-3 mr-1" /> Reschedule
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleUpdateBookingStatus(booking, 'cancelled')}>
                  Cancel
                </Button>
              </>
            )}
            {booking.status === 'cancelled' && (
              <Button size="sm" variant="outline" onClick={() => handleUpdateBookingStatus(booking, 'pending')}>
                Restore
              </Button>
            )}
            <Button size="sm" variant="destructive" onClick={() => handleDeleteBooking(booking)} aria-label="Delete booking">
              <Trash2 className="w-3 h-3" />
            </Button>
          </div>
        </div>

        {rescheduling === booking.id && (
          <div className="flex items-center gap-2 flex-wrap p-2 rounded bg-muted/40">
            <span className="text-sm">Move to:</span>
            {moveTargets(booking).length ? (
              <Select onValueChange={(v) => handleReschedule(booking, v)}>
                <SelectTrigger className="w-64 h-8">
                  <SelectValue placeholder="Choose an open time" />
                </SelectTrigger>
                <SelectContent>
                  {moveTargets(booking).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {slotLabel(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <span className="text-sm text-muted-foreground">No open times. Create some above first.</span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm">
          <span className="flex items-center gap-1">
            <User className="w-3 h-3" /> {booking.name}
          </span>
          <a className="flex items-center gap-1 hover:underline" href={`mailto:${booking.email}?subject=${encodeURIComponent(`Your booking${ref ? ` ${ref}` : ''}`)}`}>
            <Mail className="w-3 h-3" /> {booking.email}
          </a>
          {booking.phone && (
            <span className="flex items-center gap-2">
              <Phone className="w-3 h-3" /> {booking.phone}
              <a
                href={`https://wa.me/${waNumber(booking.phone)}?text=${encodeURIComponent(
                  `Hi ${booking.name.split(' ')[0]}, this is Justice Ansah about your booking${ref ? ` ${ref}` : ''}${
                    booking.appointment_slots ? ` on ${slotLabel(booking.appointment_slots)} GMT` : ''
                  }.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <MessageCircle className="w-3 h-3" /> WhatsApp
              </a>
            </span>
          )}
          {details && (
            <span className="flex items-start gap-1 col-span-full whitespace-pre-line">
              <MessageSquare className="w-3 h-3 mt-1 shrink-0" /> {details}
            </span>
          )}
          <span className="text-xs text-muted-foreground col-span-full">Requested {format(new Date(booking.created_at), 'MMM d, yyyy HH:mm')}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Bookings first: they need attention */}
      <Collapsible open={bookingsOpen} onOpenChange={setBookingsOpen}>
        <Card>
          <CollapsibleTrigger asChild>
            <CardHeader className="cursor-pointer hover:bg-muted/30 transition-colors rounded-t-lg">
              <CardTitle className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 flex-wrap">
                  Upcoming bookings ({upcoming.length})
                  {pendingCount > 0 && <Badge variant="secondary">{pendingCount} to confirm</Badge>}
                  {conflictCount > 0 && (
                    <Badge variant="destructive" className="gap-1">
                      <AlertTriangle className="w-3 h-3" /> {conflictCount} double-booked
                    </Badge>
                  )}
                </span>
                {bookingsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </CardTitle>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="space-y-3">
              {upcoming.length === 0 ? (
                <p className="text-muted-foreground text-sm">No upcoming bookings.</p>
              ) : (
                upcoming.map((b) => <BookingCard key={b.id} booking={b} />)
              )}
              {history.length > 0 && (
                <div className="pt-2">
                  <Button variant="ghost" size="sm" onClick={() => setShowHistory((v) => !v)}>
                    {showHistory ? 'Hide' : 'Show'} booking history ({history.length})
                  </Button>
                  {showHistory && <div className="space-y-3 mt-3">{history.map((b) => <BookingCard key={b.id} booking={b} />)}</div>}
                </div>
              )}
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      <BookingSettings slotLengths={slots.filter((s) => s.is_available && !isPast(s)).map(slotMinutes)} />

      {/* Bulk scheduling */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarPlus className="w-5 h-5" />
            Add available times
          </CardTitle>
          <p className="text-sm text-muted-foreground">Times are in GMT (Accra). Visitors abroad see them converted to their own time. Make each time at least as long as the longest service you want offered in it.</p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Week starting</label>
            <Input type="date" value={weekStartDate} onChange={(e) => setWeekStartDate(e.target.value)} className="w-48" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-foreground">Days</label>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={selectWeekdays} className="text-xs h-7">
                  Weekdays
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={selectAllDays} className="text-xs h-7">
                  {selectedDays.length === 7 ? 'Clear all' : 'All'}
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {DAYS_OF_WEEK.map((day, i) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(i)}
                  className={`flex flex-col items-center gap-1 p-2 rounded-lg border text-xs font-medium transition-colors ${
                    selectedDays.includes(i)
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground border-border hover:border-primary/40'
                  }`}
                >
                  <span>{day}</span>
                  <span className="text-[10px] opacity-70">{format(weekDates[i], 'MMM d')}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Times</label>
            <div className="space-y-2">
              {timeSlots.map((ts, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input type="time" value={ts.start} onChange={(e) => updateTimeSlot(i, 'start', e.target.value)} className="w-32" />
                  <span className="text-muted-foreground text-sm">to</span>
                  <Input type="time" value={ts.end} onChange={(e) => updateTimeSlot(i, 'end', e.target.value)} className="w-32" />
                  {timeSlots.length > 1 && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => removeTimeSlot(i)} aria-label="Remove time">
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" onClick={addTimeSlot} className="mt-1">
                <Plus className="w-3 h-3 mr-1" /> Add time
              </Button>
              {timeProblems.length > 0 && (
                <p className="text-sm text-destructive flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {timeProblems[0]}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t gap-2">
            <p className="text-sm text-muted-foreground">
              {createCount > 0 ? `Up to ${createCount} slot(s). Past times and clashes are skipped.` : 'Select days and times'}
            </p>
            <Button onClick={handleBulkAdd} disabled={busy || !selectedDays.length || !timeSlots.length || timeProblems.length > 0}>
              <CalendarPlus className="w-4 h-4 mr-1" /> Create slots
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Slots */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between flex-wrap gap-2">
            <span>Your times ({visibleSlots.length})</span>
            <Button variant="ghost" size="sm" onClick={() => setShowPastSlots((v) => !v)}>
              {showPastSlots ? 'Hide past' : 'Show past'}
            </Button>
          </CardTitle>
          <div className="flex items-center gap-2 flex-wrap pt-2">
            <Ban className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm">Block a day off:</span>
            <Input type="date" value={blockDate} onChange={(e) => setBlockDate(e.target.value)} className="w-44 h-8" />
            <Button size="sm" variant="outline" disabled={!blockDate} onClick={() => handleBlockDate(blockDate, true)}>
              Block
            </Button>
            <Button size="sm" variant="ghost" disabled={!blockDate} onClick={() => handleBlockDate(blockDate, false)}>
              Reopen
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {slotDays.length === 0 ? (
            <p className="text-muted-foreground text-sm">No upcoming times. Add some above so people can book.</p>
          ) : (
            slotDays.map(([date, list]) => (
              <div key={date}>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold">{format(parseISO(date), 'EEEE, MMM d, yyyy')}</h3>
                  {!isPast(list[list.length - 1]) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => handleBlockDate(date, list.some((s) => s.is_available))}
                    >
                      {list.some((s) => s.is_available) ? 'Block day' : 'Reopen day'}
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {list.map((slot) => {
                    const taken = activeBySlot.get(slot.id) || [];
                    return (
                      <div key={slot.id} className={`flex items-center justify-between p-2.5 rounded-lg border bg-card ${isPast(slot) ? 'opacity-60' : ''}`}>
                        <div className="space-y-0.5">
                          <p className="text-sm flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}
                          </p>
                          {taken.length > 0 && (
                            <p className={`text-xs ${taken.length > 1 ? 'text-destructive' : 'text-primary'}`}>
                              {taken.length > 1 ? `${taken.length} bookings!` : `Booked: ${taken[0].name}`}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant={slot.is_available ? 'outline' : 'secondary'} className="h-7 text-xs" onClick={() => handleToggleSlot(slot)}>
                            {slot.is_available ? 'Open' : 'Closed'}
                          </Button>
                          <Button size="sm" variant="destructive" className="h-7" onClick={() => handleDeleteSlot(slot)} aria-label="Delete slot">
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AppointmentManagement;
