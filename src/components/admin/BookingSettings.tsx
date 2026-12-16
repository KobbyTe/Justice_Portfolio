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
    for (const p of PATHWAYS) {
      const s = cfg.pathways[p.id];
      if (s.from >= s.to) return toast.error(`${p.name}: the latest time must be after the earliest time`);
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

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card>
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/30 transition-colors rounded-t-lg">
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Settings2 className="w-5 h-5" /> Booking services: duration, pricing, availability, notifications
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
                <p className="text-sm text-muted-foreground">
                  Each service uses your open times below, filtered by its own days and hours. A time is offered only if it is at
                  least as long as the service's appointment. Prices are shown exactly as you enter them; GHS and USD are never
                  converted.
                </p>

                {PATHWAYS.map((p) => {
                  const s = cfg.pathways[p.id];
                  const tooLong = longestSlot > 0 && s.duration > longestSlot;
                  return (
                    <div key={p.id} className={`rounded-lg border p-4 space-y-4 ${s.enabled ? '' : 'opacity-60'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold">{p.name}</h3>
                        <label className="flex items-center gap-2 text-sm">
                          <Switch checked={s.enabled} onCheckedChange={(v) => update(p.id, { enabled: v })} />
                          {s.enabled ? 'Bookable' : 'Hidden'}
                        </label>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">Appointment length (minutes)</label>
                          <Input type="number" min={15} max={480} step={15} value={s.duration} onChange={(e) => update(p.id, { duration: Number(e.target.value) || 15 })} />
                          {tooLong && <p className="text-xs text-destructive">Longer than all your open times ({longestSlot} min), so nothing will show.</p>}
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">Earliest start (GMT)</label>
                          <Input type="time" value={s.from} onChange={(e) => update(p.id, { from: e.target.value || '00:00' })} />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">Latest finish (GMT)</label>
                          <Input type="time" value={s.to} onChange={(e) => update(p.id, { to: e.target.value || '23:59' })} />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Days this service can be booked</label>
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
