// Appointment scheduling.
//
// Rows in `appointment_slots` are AVAILABILITY WINDOWS (e.g. Mon 09:00–17:00),
// not appointments. Individual appointments are generated inside a window
// from the selected service's duration plus a buffer between appointments.
//
// A booking still points at its window through `bookings.slot_id` (the
// database requires it), and its actual start and end are stored in the
// booking message as a "Time: HH:MM - HH:MM GMT" line. Older bookings that
// have no such line are treated as occupying their whole window, exactly as
// they did before, so historical appointments are never double-booked.
//
// All times are Africa/Accra, which is GMT all year (no daylight saving).

export type Window = { id: string; slot_date: string; start_time: string; end_time: string };
export type Busy = { slot_id: string; slot_date: string; start_time: string; end_time: string };
export type Appointment = { slot_id: string; slot_date: string; start_time: string; end_time: string };

export const toMin = (t: string) => {
  const [h, m] = t.slice(0, 5).split(':').map(Number);
  return h * 60 + (m || 0);
};
export const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`;
export const hm = (t: string) => t.slice(0, 5);

/** Real moment (UTC) of a date + Accra time. */
export const instant = (date: string, time: string) => new Date(`${date}T${hm(time)}:00Z`).getTime();

// ---------- the booking message carries the actual appointment time ----------
const TIME_RE = /^Time: (\d{2}:\d{2}) ?[-–] ?(\d{2}:\d{2})/m;
const DATE_RE = /^Date: (\d{4}-\d{2}-\d{2})/m;
const LENGTH_RE = /^(?:Duration|Appointment length): (\d+) min/m;

export const timeLine = (a: Appointment) => `${hm(a.start_time)} - ${hm(a.end_time)} GMT`;

/** The appointment a booking occupies. Old bookings without a Time line occupy their whole window. */
export function bookingInterval(message: string | null | undefined, window: Window | null | undefined): Appointment | null {
  if (!window) return null;
  const m = (message || '').match(TIME_RE);
  if (m && toMin(m[2]) > toMin(m[1])) {
    return { slot_id: window.id, slot_date: window.slot_date, start_time: `${m[1]}:00`, end_time: `${m[2]}:00` };
  }
  return { slot_id: window.id, slot_date: window.slot_date, start_time: window.start_time, end_time: window.end_time };
}

/** Minutes the booking lasts, from its message (falls back to its interval). */
export function bookingMinutes(message: string | null | undefined, window: Window | null | undefined) {
  const m = (message || '').match(LENGTH_RE);
  if (m) return Number(m[1]);
  const i = bookingInterval(message, window);
  return i ? toMin(i.end_time) - toMin(i.start_time) : 60;
}

/** Rewrite the Date/Time lines of a booking message for a new appointment (used when rescheduling). */
export function withAppointment(message: string | null | undefined, a: Appointment) {
  let text = message || '';
  const dateLine = `Date: ${a.slot_date}`;
  const tl = `Time: ${timeLine(a)}`;
  text = DATE_RE.test(text) ? text.replace(DATE_RE, dateLine) : text;
  if (TIME_RE.test(text)) text = text.replace(/^Time: .*$/m, tl);
  else {
    // Insert after the "Ref:" line, or at the top.
    text = /^Ref: .*$/m.test(text) ? text.replace(/^(Ref: .*)$/m, `$1\n${dateLine}\n${tl}`) : `${dateLine}\n${tl}\n${text}`;
  }
  return text.slice(0, 2000);
}

// ---------- generation ----------
export type GenerateOptions = {
  /** Appointment length in minutes. */
  duration: number;
  /** Gap kept free between appointments, in minutes. Not added to the client's appointment. */
  buffer: number;
  /** Earliest bookable moment, in ms since epoch (now + minimum notice). */
  notBefore: number;
  /** Optional extra limit per service: allowed weekdays (0 = Mon) and hours. */
  days?: number[];
  from?: string;
  to?: string;
};

const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

/** Whether two appointments clash once the buffer is kept between them. */
export const clashes = (a: { start: number; end: number }, b: { start: number; end: number }, buffer: number) =>
  a.start < b.end + buffer && b.start < a.end + buffer;

/**
 * Every bookable appointment of `duration` minutes inside the windows, on a
 * grid of (duration + buffer) from each window's start, skipping anything
 * that clashes with an existing booking (with the buffer), ends after the
 * window, starts too soon, or falls outside the service's own days/hours.
 */
export function generateAppointments(windows: Window[], busy: Busy[], o: GenerateOptions): Appointment[] {
  const out: Appointment[] = [];
  const duration = Math.max(5, Math.round(o.duration));
  const buffer = Math.max(0, Math.round(o.buffer));
  const step = duration + buffer;
  const busyByDate = new Map<string, { start: number; end: number }[]>();
  for (const b of busy) {
    const list = busyByDate.get(b.slot_date) || [];
    list.push({ start: toMin(b.start_time), end: toMin(b.end_time) });
    busyByDate.set(b.slot_date, list);
  }
  const limitFrom = o.from ? toMin(o.from) : 0;
  const limitTo = !o.to || o.to.startsWith('23:59') ? 24 * 60 : toMin(o.to);

  // Same-day windows can overlap; never offer the same start twice.
  const seen = new Set<string>();
  const sorted = [...windows].sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time));
  for (const w of sorted) {
    if (o.days && !o.days.includes(weekday(w.slot_date))) continue;
    const wStart = Math.max(toMin(w.start_time), limitFrom);
    const wEnd = Math.min(toMin(w.end_time), limitTo);
    const taken = busyByDate.get(w.slot_date) || [];
    // Start the grid at the window's own start so times line up (9:00, 10:00, …).
    let t = toMin(w.start_time);
    while (t < wStart) t += step;
    for (; t + duration <= wEnd; t += step) {
      const cand = { start: t, end: t + duration };
      if (instant(w.slot_date, fromMin(t)) < o.notBefore) continue;
      if (taken.some((b) => clashes(cand, b, buffer))) continue;
      const key = `${w.slot_date} ${t}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ slot_id: w.id, slot_date: w.slot_date, start_time: fromMin(t), end_time: fromMin(t + duration) });
    }
  }
  return out.sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time));
}

/** Server-side style re-check right before saving: does this appointment still fit? */
export function stillAvailable(a: Appointment, windows: Window[], busy: Busy[], buffer: number, notBefore: number) {
  const w = windows.find((x) => x.id === a.slot_id);
  if (!w || w.slot_date !== a.slot_date) return false;
  if (toMin(a.start_time) < toMin(w.start_time) || toMin(a.end_time) > toMin(w.end_time)) return false;
  if (instant(a.slot_date, a.start_time) < notBefore) return false;
  const cand = { start: toMin(a.start_time), end: toMin(a.end_time) };
  return !busy.some((b) => b.slot_date === a.slot_date && clashes(cand, { start: toMin(b.start_time), end: toMin(b.end_time) }, buffer));
}

// ---------- weekly working hours → windows ----------
export type DayHours = { open: boolean; from: string; to: string };

/** Windows to create so every upcoming day in the horizon has its working hours. Days that already have any window (open or blocked) are left alone. */
export function missingWindows(existing: { slot_date: string }[], weekly: DayHours[], horizonDays: number, today = new Date()) {
  const have = new Set(existing.map((s) => s.slot_date));
  const rows: { slot_date: string; start_time: string; end_time: string; is_available: boolean }[] = [];
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (let i = 0; i < horizonDays; i++) {
    const date = new Date(base + i * 86400000).toISOString().slice(0, 10);
    if (have.has(date)) continue;
    const h = weekly[weekday(date)];
    if (!h?.open || toMin(h.to) <= toMin(h.from)) continue;
    rows.push({ slot_date: date, start_time: `${hm(h.from)}:00`, end_time: `${hm(h.to)}:00`, is_available: true });
  }
  return rows;
}
