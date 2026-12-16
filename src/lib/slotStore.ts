import { supabase } from '@/integrations/supabase/client';
import { bookingInterval, type Busy, type Window } from '@/lib/scheduling';

// Visitors can't read the appointment_slots or bookings tables (an admin-only
// policy blocks them), so the admin dashboard publishes what the booking page
// needs to a public JSON file in the "portfolio-assets" bucket:
//  - windows: open, upcoming availability windows
//  - busy: the times already taken inside them (no names or contact details)

export type PublicSlot = Window;
export type Availability = { windows: Window[]; busy: Busy[]; updated_at?: string };

const BUCKET = 'portfolio-assets';
const FILE = 'booking/open-slots.json';
const PUBLIC_URL = supabase.storage.from(BUCKET).getPublicUrl(FILE).data.publicUrl;

const today = () => new Date().toISOString().slice(0, 10);

type SlotRow = { id: string; slot_date: string; start_time: string; end_time: string; is_available: boolean };
type BookingRow = { slot_id: string | null; status: string | null; message?: string | null };

/** Admin only: write open windows and the times already booked in them. */
export async function publishOpenSlots(slots: SlotRow[], bookings: BookingRow[]) {
  const from = today();
  const upcoming = slots.filter((s) => s.slot_date >= from);
  const byId = new Map(upcoming.map((s) => [s.id, s]));
  const busy: Busy[] = [];
  for (const b of bookings) {
    if (!b.slot_id || !(b.status === 'pending' || b.status === 'confirmed')) continue;
    const i = bookingInterval(b.message, byId.get(b.slot_id));
    if (i) busy.push(i);
  }
  const windows: Window[] = upcoming
    .filter((s) => s.is_available)
    .map(({ id, slot_date, start_time, end_time }) => ({ id, slot_date, start_time, end_time }))
    .sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time));
  const body = new Blob([JSON.stringify({ updated_at: new Date().toISOString(), windows, busy })], { type: 'application/json' });
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(FILE, body, { upsert: true, contentType: 'application/json', cacheControl: '30' });
  if (error) throw new Error(error.message);
}

/** Admin only: load slots and bookings, then publish. */
export async function refreshOpenSlots() {
  const [s, b] = await Promise.all([
    supabase.from('appointment_slots').select('id, slot_date, start_time, end_time, is_available'),
    supabase.from('bookings').select('slot_id, status, message'),
  ]);
  if (s.error) throw new Error(s.error.message);
  await publishOpenSlots((s.data as SlotRow[]) || [], (b.data as BookingRow[]) || []);
}

/** Public: open windows and booked times. */
export async function loadAvailability(): Promise<Availability> {
  const from = today();
  try {
    const r = await fetch(`${PUBLIC_URL}?v=${Math.floor(Date.now() / 30000)}`);
    if (r.ok) {
      const j = await r.json();
      // Older files had { slots } and no busy list: each slot was taken whole by one booking.
      const windows: Window[] = (Array.isArray(j?.windows) ? j.windows : Array.isArray(j?.slots) ? j.slots : []).filter(
        (s: Window) => s && s.id && s.slot_date >= from
      );
      const busy: Busy[] = Array.isArray(j?.busy) ? j.busy : [];
      return { windows, busy, updated_at: j?.updated_at };
    }
  } catch {
    /* fall through */
  }
  // If visitors can read the table directly (policy fixed), use it; booked times are unknown then.
  const { data, error } = await supabase
    .from('appointment_slots')
    .select('id, slot_date, start_time, end_time')
    .eq('is_available', true)
    .gte('slot_date', from)
    .order('slot_date')
    .order('start_time');
  return { windows: !error && data ? (data as Window[]) : [], busy: [] };
}
