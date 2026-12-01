DROP POLICY IF EXISTS "Public read resume_files" ON public.resume_files;
CREATE POLICY "Public read current resume" ON public.resume_files FOR SELECT TO anon, authenticated USING (is_current = true);
DROP POLICY IF EXISTS "Anyone can read available slots" ON public.appointment_slots;
CREATE POLICY "Anyone can read available upcoming slots" ON public.appointment_slots FOR SELECT TO anon, authenticated USING (is_available = true AND slot_date >= CURRENT_DATE);