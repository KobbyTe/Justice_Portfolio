import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, ChevronUp, Loader2, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  ALL_VARIANTS,
  DAY_NAMES,
  DEFAULT_CONFIG,
  PATHWAYS,
  loadBookingConfig,
  priceLabel,
  saveBookingConfig,
  type BookingConfig,
  type PathwayId,
  type PathwaySettings,
  type PriceMode,
} from '@/lib/bookingConfig';

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const PRICE_MODES: { value: PriceMode; label: string }[] = [
  { value: 'quote', label: 'Contact for a quote' },
  { value: 'from', label: 'Starting price ("From …")' },
  { value: 'fixed', label: 'Fixed price' },
  { value: 'free', label: 'Free consultation' },
];

/** Per-pathway duration, pricing, availability and notification settings. */
const BookingSettings = ({ slotLengths }: { slotLengths: number[] }) => {
  const [open, setOpen] = useState(false);
  const [cfg, setCfg] = useState<BookingConfig>(DEFAULT_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    loadBookingConfig(true).then((c) => {
      setCfg(c);
      setLoaded(true);
    });
  }, []);

  const update = (id: PathwayId, patch: Partial<PathwaySettings>) => {
    setCfg((c) => ({ ...c, pathways: { ...c.pathways, [id]: { ...c.pathways[id], ...patch } } }));
    setDirty(true);
  };
  const updatePrice = (id: PathwayId, patch: Partial<PathwaySettings['price']>) =>
    update(id, { price: { ...cfg.pathways[id].price, ...patch } });

  const save = async () => {
    for (const [i, d] of cfg.availability.weekly.entries()) {
      if (d.open && d.from >= d.to) return toast.error(`${DAY_NAMES[i]}: closing time must be after opening time`);
    }
    for (const v of ALL_VARIANTS) {
      const d = cfg.durations[v.id];
      if (!(d >= 5 && d <= 600)) return toast.error(`${v.pathway.name}, ${v.label}: enter a duration between 5 and 600 minutes`);
    }
    for (const p of PATHWAYS) {
      const s = cfg.pathways[p.id];
      if (s.from >= s.to) return toast.error(`${p.name}: "Only until" must be after "Only from"`);
      if (!s.days.length && s.enabled) return toast.error(`${p.name}: choose at least one day, or switch the pathway off`);
      if ((s.price.mode === 'fixed' || s.price.mode === 'from') && !s.price.GHS.trim() && !s.price.USD.trim())
        return toast.error(`${p.name}: enter a price in GHS or USD, or choose "Contact for a quote"`);
    }
    const clean = {
      ...cfg,
      budgets: {
        GHS: cfg.budgets.GHS.map((b) => b.trim()).filter(Boolean),
        USD: cfg.budgets.USD.map((b) => b.trim()).filter(Boolean),
      },
    };
    setSaving(true);
    try {
      await saveBookingConfig(clean);
      setCfg(clean);
      setDirty(false);
      toast.success('Booking settings saved. The booking page updates within a minute.');
    } catch (e) {
      toast.error(`Could not save: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const longestSlot = slotLengths.length ? Math.max(...slotLengths) : 0;
  const av = cfg.availability;
  const setAv = (patch: Partial<BookingConfig['availability']>) => {
    setCfg((c) => ({ ...c, availability: { ...c.availability, ...patch } }));
    setDirty(true);
  };
  const setDay = (i: number, patch: Partial<BookingConfig['availability']['weekly'][number]>) =>
    setAv({ weekly: av.weekly.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const setDuration = (id: string, minutes: number) => {
    setCfg((c) => ({ ...c, durations: { ...c.durations, [id]: minutes } }));
    setDirty(true);
  };

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card>
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/30 transition-colors rounded-t-lg">
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Settings2 className="w-5 h-5" /> Booking settings: working hours, durations, pricing, notifications
              </span>
              {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </CardTitle>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-6">
            {!loaded ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : (
              <>
                {/* Availability */}
                <div className="rounded-lg border p-4 space-y-4">
                  <h3 className="font-semibold">Working hours (when clients can book)</h3>
                  <p className="text-sm text-muted-foreground">
                    Clients book individual appointments inside these hours. Each appointment lasts its service's duration (below), with
                    the buffer kept free between appointments. The buffer is never added to the client's appointment.
                  </p>
                  <div className="space-y-2">
                    {DAY_NAMES.map((d, i) => (
                      <div key={d} className="flex items-center gap-3 flex-wrap">
                        <label className="flex items-center gap-2 w-24 text-sm">
                          <Switch checked={av.weekly[i].open} onCheckedChange={(v) => setDay(i, { open: v })} />
                          {d}
                        </label>
                        {av.weekly[i].open ? (
                          <>
                            <Input type="time" className="w-32 h-8" value={av.weekly[i].from} onChange={(e) => setDay(i, { from: e.target.value })} />
                            <span className="text-sm text-muted-foreground">to</span>
                            <Input type="time" className="w-32 h-8" value={av.weekly[i].to} onChange={(e) => setDay(i, { to: e.target.value })} />
                          </>
                        ) : (
                          <span className="text-sm text-muted-foreground">Unavailable</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium">Buffer between appointments (minutes)</label>
                      <Input type="number" min={0} max={240} step={5} value={av.buffer} onChange={(e) => setAv({ buffer: Math.max(0, Number(e.target.value) || 0) })} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium">Minimum notice (hours)</label>
                      <Input type="number" min={0} max={720} value={av.minNoticeHours} onChange={(e) => setAv({ minNoticeHours: Math.max(0, Number(e.target.value) || 0) })} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium">Open bookings this many days ahead</label>
                      <Input type="number" min={1} max={120} value={av.horizonDays} onChange={(e) => setAv({ horizonDays: Math.min(120, Math.max(1, Number(e.target.value) || 28)) })} />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={av.autoCreate} onCheckedChange={(v) => setAv({ autoCreate: v })} />
                    Add these hours to the calendar automatically (days you have already set up, blocked or changed are left alone)
                  </label>
                  <p className="text-xs text-muted-foreground">
                    To take a day off or change one day's hours, use "Block day" or edit that day's window under Availability windows.
                  </p>
                </div>

                {/* Durations */}
                <div className="rounded-lg border p-4 space-y-3">
                  <h3 className="font-semibold">Appointment duration per service</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {ALL_VARIANTS.map((v) => {
                      const d = cfg.durations[v.id] ?? v.defaultDuration;
                      return (
                        <label key={v.id} className="flex items-center justify-between gap-3 text-sm border rounded-md px-3 py-2">
                          <span>
                            <span className="text-muted-foreground">{v.pathway.name}:</span> {v.label}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Input type="number" min={5} max={600} step={5} className="w-20 h-8" value={d} onChange={(e) => setDuration(v.id, Number(e.target.value) || 0)} />
                            min
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {longestSlot > 0 && ALL_VARIANTS.some((v) => (cfg.durations[v.id] ?? v.defaultDuration) > longestSlot) && (
                    <p className="text-xs text-destructive">Some durations are longer than all your availability windows ({longestSlot} min), so those services will show no times.</p>
                  )}
                </div>

                <p className="text-sm text-muted-foreground">
                  Prices are shown exactly as you enter them; GHS and USD are never converted. You can also limit a service to certain
                  days or hours within your working hours.
                </p>

                {PATHWAYS.map((p) => {
                  const s = cfg.pathways[p.id];
                  return (
                    <div key={p.id} className={`rounded-lg border p-4 space-y-4 ${s.enabled ? '' : 'opacity-60'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold">{p.name}</h3>
                        <label className="flex items-center gap-2 text-sm">
                          <Switch checked={s.enabled} onCheckedChange={(v) => update(p.id, { enabled: v })} />
                          {s.enabled ? 'Bookable' : 'Hidden'}
                        </label>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">Only from (GMT)</label>
                          <Input type="time" value={s.from} onChange={(e) => update(p.id, { from: e.target.value || '00:00' })} />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">Only until (GMT)</label>
                          <Input type="time" value={s.to} onChange={(e) => update(p.id, { to: e.target.value || '23:59' })} />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Days this service can be booked (within your working hours)</label>
                        <div className="flex flex-wrap gap-1.5">
                          {DAY_NAMES.map((d, i) => {
                            const on = s.days.includes(i);
                            return (
                              <button
                                key={d}
                                type="button"
                                aria-pressed={on}
                                onClick={() => update(p.id, { days: on ? s.days.filter((x) => x !== i) : [...s.days, i].sort() })}
                                className={`px-2.5 py-1 rounded-md border text-xs ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card'}`}
                              >
                                {d}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-4">
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-medium">Pricing</label>
                          <select className={selectClass} value={s.price.mode} onChange={(e) => updatePrice(p.id, { mode: e.target.value as PriceMode })}>
                            {PRICE_MODES.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {(s.price.mode === 'fixed' || s.price.mode === 'from') && (
                          <>
                            <div className="space-y-1.5">
                              <label className="text-xs font-medium">Price in GHS</label>
                              <Input inputMode="decimal" placeholder="e.g. 300" value={s.price.GHS} onChange={(e) => updatePrice(p.id, { GHS: e.target.value })} />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-xs font-medium">Price in USD</label>
                              <Input inputMode="decimal" placeholder="e.g. 25" value={s.price.USD} onChange={(e) => updatePrice(p.id, { USD: e.target.value })} />
                            </div>
                            <div className="space-y-1.5 sm:col-span-2">
                              <label className="text-xs font-medium">Price unit</label>
                              <Input placeholder="per session, per hour, per project…" value={s.price.unit} onChange={(e) => updatePrice(p.id, { unit: e.target.value })} />
                            </div>
                          </>
                        )}
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-medium">Price note (optional)</label>
                          <Input placeholder="e.g. Group discounts available" value={s.price.note} onChange={(e) => updatePrice(p.id, { note: e.target.value })} />
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Visitors see: <strong>{priceLabel(s, 'GHS')}</strong> or <strong>{priceLabel(s, 'USD')}</strong>
                      </p>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">Notification email</label>
                          <Input type="email" value={s.notifyEmail} onChange={(e) => update(p.id, { notifyEmail: e.target.value.trim() })} />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">Notification WhatsApp number (with country code)</label>
                          <Input inputMode="tel" placeholder="233599984880" value={s.notifyWhatsApp} onChange={(e) => update(p.id, { notifyWhatsApp: e.target.value.replace(/\D/g, '') })} />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-medium">Message shown to the client after booking (optional)</label>
                          <Textarea rows={2} placeholder="e.g. Please bring your laptop. I'll send a Google Meet link the day before." value={s.confirmationNote} onChange={(e) => update(p.id, { confirmationNote: e.target.value })} />
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="rounded-lg border p-4 space-y-3">
                  <h3 className="font-semibold">Budget ranges (one per line)</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(['GHS', 'USD'] as const).map((c) => (
                      <div key={c} className="space-y-1.5">
                        <label className="text-xs font-medium">{c}</label>
                        <Textarea
                          rows={5}
                          value={cfg.budgets[c].join('\n')}
                          onChange={(e) => {
                            setCfg((x) => ({ ...x, budgets: { ...x.budgets, [c]: e.target.value.split('\n') } }));
                            setDirty(true);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3">
                  {dirty && <span className="text-sm text-muted-foreground">Unsaved changes</span>}
                  <Button onClick={save} disabled={saving || !dirty}>
                    {saving ? 'Saving…' : 'Save booking settings'}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
};

export default BookingSettings;
