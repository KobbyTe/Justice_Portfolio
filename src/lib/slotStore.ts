import { supabase } from '@/integrations/supabase/client';

// Visitors currently can't read the appointment_slots table: its admin policy
// applies to everyone and calls has_role(), which anonymous visitors aren't
// allowed to run. Until that policy is limited to signed-in users, the admin
// dashboard publishes the open slots to a public JSON file in the
// "portfolio-assets" bucket and the booking page reads that file.

export type PublicSlot = { id: string; slot_date: string; start_time: string; end_time: string };

const BUCKET = 'portfolio-assets';
const FILE = 'booking/open-slots.json';
const PUBLIC_URL = supabase.storage.from(BUCKET).getPublicUrl(FILE).data.publicUrl;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

type SlotRow = { id: string; slot_date: string; start_time: string; end_time: string; is_available: boolean };
type BookingRow = { slot_id: string | null; status: string | null };

/** Admin only: write the open, upcoming, not-yet-booked slots to the public file. */
export async function publishOpenSlots(slots: SlotRow[], bookings: BookingRow[]) {
  const taken = new Set(
    bookings.filter((b) => b.slot_id && (b.status === 'pending' || b.status === 'confirmed')).map((b) => b.slot_id)
  );
  const from = today();
  const open: PublicSlot[] = slots
    .filter((s) => s.is_available && s.slot_date >= from && !taken.has(s.id))
    .map(({ id, slot_date, start_time, end_time }) => ({ id, slot_date, start_time, end_time }))
    .sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time));
  const body = new Blob([JSON.stringify({ updated_at: new Date().toISOString(), slots: open })], {
    type: 'application/json',
  });
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(FILE, body, { upsert: true, contentType: 'application/json', cacheControl: '30' });
  if (error) throw new Error(error.message);
}

/** Admin only: load slots and bookings, then publish. */
export async function refreshOpenSlots() {
  const [s, b] = await Promise.all([
    supabase.from('appointment_slots').select('id, slot_date, start_time, end_time, is_available'),
    supabase.from('bookings').select('slot_id, status'),
  ]);
  if (s.error) throw new Error(s.error.message);
  await publishOpenSlots((s.data as SlotRow[]) || [], (b.data as BookingRow[]) || []);
}

/** Public: open slots, from the table if visitors can read it, otherwise from the published file. */
export async function loadOpenSlots(): Promise<PublicSlot[]> {
  const from = today();
  const { data, error } = await supabase
    .from('appointment_slots')
    .select('id, slot_date, start_time, end_time')
    .eq('is_available', true)
    .gte('slot_date', from)
    .order('slot_date')
    .order('start_time');
  if (!error && data) return data as PublicSlot[];

  try {
    const r = await fetch(`${PUBLIC_URL}?v=${Math.floor(Date.now() / 30000)}`);
    if (!r.ok) return [];
    const j = await r.json();
    const list: PublicSlot[] = Array.isArray(j?.slots) ? j.slots : [];
    return list.filter((s) => s && s.id && s.slot_date >= from);
  } catch {
    return [];
  }
}
