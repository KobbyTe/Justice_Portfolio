// Shared booking rules for the public booking page and the admin dashboard.
//
// Slots are stored as a plain date + start/end time in Justice's own time
// zone, Africa/Accra. Accra is on GMT all year (UTC+0, no daylight saving),
// so a slot's real moment in time is simply that date and time in UTC.

export const OWNER_TZ = 'Africa/Accra';
export const OWNER_TZ_LABEL = 'GMT (Accra, Ghana)';

/** Visitors can't book a slot that starts sooner than this. */
export const MIN_NOTICE_HOURS = 3;

export type SlotTimes = { slot_date: string; start_time: string; end_time: string };

const hm = (t: string) => t.slice(0, 5);

/** The real start and end moments of a slot. */
export function slotInstants(s: SlotTimes) {
  const start = new Date(`${s.slot_date}T${hm(s.start_time)}:00Z`);
  const end = new Date(`${s.slot_date}T${hm(s.end_time)}:00Z`);
  return { start, end };
}

export function slotMinutes(s: SlotTimes) {
  const { start, end } = slotInstants(s);
  return Math.round((end.getTime() - start.getTime()) / 60000);
}

/** True if the slot starts far enough in the future to be booked. */
export function isBookable(s: SlotTimes, now = Date.now()) {
  const { start, end } = slotInstants(s);
  if (!(end > start)) return false;
  return start.getTime() - now >= MIN_NOTICE_HOURS * 3600_000;
}

export const visitorTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || OWNER_TZ;
  } catch {
    return OWNER_TZ;
  }
};

const offsetMinutes = (tz: string, at: Date) => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'));
    return Math.round((asUtc - at.getTime()) / 60000);
  } catch {
    return 0;
  }
};

/** Whether the visitor's clock differs from Accra time at this moment. */
export const visitorDiffersFromOwner = (at: Date) => offsetMinutes(visitorTimeZone(), at) !== offsetMinutes(OWNER_TZ, at);

export const formatTime = (d: Date, tz: string) =>
  new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d);

export const formatDay = (d: Date, tz: string, long = false) =>
  new Intl.DateTimeFormat(undefined, {
    timeZone: tz,
    weekday: long ? 'long' : 'short',
    month: long ? 'long' : 'short',
    day: 'numeric',
    ...(long ? { year: 'numeric' } : {}),
  }).format(d);

export const shortZoneName = (tz: string, at: Date) => {
  try {
    return (
      new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
        .formatToParts(at)
        .find((p) => p.type === 'timeZoneName')?.value || tz
    );
  } catch {
    return tz;
  }
};

/** A short, readable reference such as JA-7K3P9Q (no 0/O/1/I to avoid mix-ups). */
export function makeBookingRef() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return 'JA-' + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

// The bookings table has no service or reference columns, so both travel at
// the top of the message and the admin dashboard reads them back out.
export function packMessage(service: string, ref: string, answers: [string, string][], limit = 2000) {
  const head = [`Service: ${service}`, `Ref: ${ref}`, ''];
  const body = answers.filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim()}`);
  let text = [...head, ...body].join('\n').trim();
  // The database accepts at most 2000 characters; trim the longest answers if needed.
  if (text.length > limit) text = text.slice(0, limit - 1) + '…';
  return text;
}

export function unpackMessage(message: string | null | undefined) {
  const text = message || '';
  const service = text.match(/^Service: (.+)$/m)?.[1]?.trim() || null;
  const ref = text.match(/^Ref: (JA-[A-Z0-9]+)$/m)?.[1] || null;
  const details = text
    .replace(/^Service: .+$/m, '')
    .replace(/^Ref: JA-[A-Z0-9]+$/m, '')
    .trim();
  return { service, ref, details };
}

// ---------- calendar links ----------

const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function googleCalendarUrl(s: SlotTimes, title: string, details: string) {
  const { start, end } = slotInstants(s);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${utcStamp(start)}/${utcStamp(end)}`,
    details,
    ctz: visitorTimeZone(),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Lines longer than 75 octets must be folded (RFC 5545).
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  out.push(rest);
  return out.join('\r\n');
};

export function icsFile(s: SlotTimes, uid: string, title: string, details: string) {
  const { start, end } = slotInstants(s);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//justiceansah.com//Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}@justiceansah.com`,
    `DTSTAMP:${utcStamp(new Date())}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    fold(`SUMMARY:${icsEscape(title)}`),
    fold(`DESCRIPTION:${icsEscape(details)}`),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadIcs(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------- appointments booked in this browser ----------
// The public availability file is only refreshed when the admin dashboard is
// opened, so remember what this visitor just booked and treat it as taken.
const TAKEN_KEY = 'booking:taken-appointments';

export type TakenAppointment = { slot_id: string; slot_date: string; start_time: string; end_time: string };

export function rememberBooked(a: TakenAppointment) {
  try {
    const list: TakenAppointment[] = JSON.parse(localStorage.getItem(TAKEN_KEY) || '[]');
    list.push(a);
    localStorage.setItem(TAKEN_KEY, JSON.stringify(list.slice(-50)));
  } catch {
    /* storage unavailable */
  }
}

export function bookedInThisBrowser(): TakenAppointment[] {
  try {
    const list = JSON.parse(localStorage.getItem(TAKEN_KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => x && x.slot_date && x.start_time && x.end_time) : [];
  } catch {
    return [];
  }
}
