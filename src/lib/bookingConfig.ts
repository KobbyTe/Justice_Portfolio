// The four booking pathways: their forms (defined here, in code) and their
// settings (duration, pricing, availability, notifications), which the admin
// edits in the dashboard. Settings are saved as one JSON file in the public
// "portfolio-assets" bucket, so no database change is needed.

import { supabase } from '@/integrations/supabase/client';
import type { DayHours } from '@/lib/scheduling';

export type PathwayId = 'creative' | 'technology' | 'ai' | 'stem';
export type Currency = 'GHS' | 'USD';

export type Field = {
  key: string;
  label: string;
  type: 'select' | 'radio' | 'chips' | 'text' | 'textarea' | 'number' | 'budget';
  options?: string[];
  required?: boolean;
  placeholder?: string;
  help?: string;
  max?: number;
};

/** A bookable service inside a pathway, with its own appointment duration. */
export type Variant = { id: string; label: string; defaultDuration: number };

export type PathwayDef = {
  id: PathwayId;
  name: string;
  short: string;
  icon: 'creative' | 'tech' | 'ai' | 'stem';
  /** The form field whose answer picks the variant (its options are the variant labels). */
  variantField?: string;
  variants: Variant[];
  fields: Field[];
};

// ---------- forms (one per pathway) ----------
export const PATHWAYS: PathwayDef[] = [
  {
    id: 'creative',
    name: 'Creative Innovation & Product Development',
    short: 'Product ideas, design, 3D modelling and printing, personalised products.',
    icon: 'creative',
    variantField: 'consultation',
    variants: [
      { id: 'creative-consultation', label: 'Creative consultation', defaultDuration: 30 },
      { id: 'product-development', label: 'Product development consultation', defaultDuration: 45 },
    ],
    fields: [
      {
        key: 'consultation',
        label: 'Consultation type',
        type: 'radio',
        required: true,
        options: ['Creative consultation', 'Product development consultation'],
      },
      {
        key: 'service_type',
        label: 'Type of creative or product service',
        type: 'select',
        required: true,
        options: [
          'Creative concept development',
          'Product innovation',
          'Product design and development',
          '3D modelling and design',
          '3D printing and prototyping',
          'Digital creative design',
          'Personalised products and keepsakes',
          'Creative problem-solving',
          'Other',
        ],
      },
      {
        key: 'description',
        label: 'Project description',
        type: 'textarea',
        required: true,
        max: 700,
        placeholder: 'What would you like to create, and who is it for?',
      },
      {
        key: 'references',
        label: 'Reference images (links)',
        type: 'textarea',
        max: 400,
        placeholder: 'Paste links to images, e.g. Google Drive, Pinterest or Instagram. One per line.',
        help: 'You can also send images on WhatsApp after booking, quoting your reference.',
      },
      {
        key: 'requirements',
        label: 'Design or delivery requirements',
        type: 'textarea',
        max: 400,
        placeholder: 'Sizes, materials, colours, quantity, file formats, delivery location or date…',
      },
      { key: 'budget', label: 'Budget range', type: 'budget', required: true },
    ],
  },
  {
    id: 'technology',
    name: 'Technology & Engineering',
    short: 'PCB design, IoT, robotics, embedded systems, CAD and software.',
    icon: 'tech',
    variants: [{ id: 'technology-consultation', label: 'Technology & Engineering consultation', defaultDuration: 45 }],
    fields: [
      {
        key: 'project_type',
        label: 'Project type',
        type: 'chips',
        required: true,
        options: ['PCB design', 'IoT', 'Robotics', 'Embedded / ESP32 / Arduino', 'Electronics', 'CAD / mechanical', 'Software / web app', 'Troubleshooting', 'Other'],
      },
      {
        key: 'requirements',
        label: 'Technical requirements',
        type: 'textarea',
        required: true,
        max: 700,
        placeholder: 'What should it do? Sensors, power, connectivity, platforms, constraints…',
      },
      {
        key: 'stage',
        label: 'Project stage',
        type: 'select',
        required: true,
        options: ['Just an idea', 'Requirements ready', 'Prototype exists', 'Improving an existing product', 'Fixing a problem'],
      },
      {
        key: 'deliverables',
        label: 'Expected deliverables',
        type: 'textarea',
        max: 400,
        placeholder: 'e.g. schematic and PCB files, working prototype, firmware, source code, documentation',
      },
      { key: 'budget', label: 'Budget range', type: 'budget', required: true },
      { key: 'deadline', label: 'Deadline', type: 'text', max: 80, placeholder: 'e.g. end of March, or flexible' },
    ],
  },
  {
    id: 'ai',
    name: 'AI Training & Consulting',
    short: 'Private AI tuition, team training and AI workflow consulting.',
    icon: 'ai',
    variantField: 'type',
    variants: [
      { id: 'ai-individual', label: 'Individual tuition', defaultDuration: 60 },
      { id: 'ai-business', label: 'Business consultation', defaultDuration: 45 },
      { id: 'ai-workflow', label: 'Workflow assessment', defaultDuration: 60 },
    ],
    fields: [
      {
        key: 'type',
        label: 'What do you need?',
        type: 'radio',
        required: true,
        options: ['Individual tuition', 'Business consultation', 'Workflow assessment'],
      },
      {
        key: 'topics',
        label: 'Preferred AI topics',
        type: 'chips',
        required: true,
        options: [
          'ChatGPT and Gemini',
          'Prompt engineering',
          'AI-assisted research',
          'Writing and productivity',
          'Content creation',
          'Marketing',
          'Customer communication',
          'Reporting and documentation',
          'Workflow automation',
          'Responsible AI',
        ],
      },
      {
        key: 'level',
        label: 'Experience level',
        type: 'radio',
        required: true,
        options: ['Beginner', 'Some experience', 'Advanced'],
      },
      {
        key: 'duration',
        label: 'Training plan',
        type: 'select',
        required: true,
        options: ['Single session', '2–3 sessions', 'Weekly programme', 'Half-day workshop', 'Full-day workshop', 'Not sure yet'],
      },
      {
        key: 'goals',
        label: 'What would you like to achieve?',
        type: 'textarea',
        max: 500,
        placeholder: 'For a business: team size and the tasks you want AI to help with.',
      },
    ],
  },
  {
    id: 'stem',
    name: 'STEM & Technology Education',
    short: 'Robotics, coding, electronics and AI lessons and workshops.',
    icon: 'stem',
    variantField: 'format',
    variants: [
      { id: 'stem-individual', label: 'Individual tuition', defaultDuration: 60 },
      { id: 'stem-group', label: 'Group workshop', defaultDuration: 120 },
    ],
    fields: [
      {
        key: 'subjects',
        label: 'Subject',
        type: 'chips',
        required: true,
        options: ['Robotics', 'Coding', 'Electronics', 'AI'],
      },
      { key: 'format', label: 'Individual or group', type: 'radio', required: true, options: ['Individual tuition', 'Group workshop'] },
      {
        key: 'learner_level',
        label: 'Student age or learner level',
        type: 'select',
        required: true,
        options: ['Primary (6–11)', 'Junior high (12–14)', 'Senior high (15–18)', 'University', 'Adult learners', 'Teachers'],
      },
      { key: 'participants', label: 'Number of participants', type: 'number', required: true, placeholder: '1' },
      { key: 'mode', label: 'Online or physical', type: 'radio', required: true, options: ['Online', 'Physical'] },
      {
        key: 'schedule',
        label: 'Preferred schedule',
        type: 'text',
        max: 120,
        placeholder: 'e.g. Saturdays for 6 weeks, after school, one-off workshop',
      },
      {
        key: 'location',
        label: 'Location (for physical training)',
        type: 'text',
        max: 120,
        placeholder: 'School or town',
      },
    ],
  },
];

export const pathwayById = (id: string | null | undefined) => PATHWAYS.find((p) => p.id === id) || null;

export const ALL_VARIANTS = PATHWAYS.flatMap((p) => p.variants.map((v) => ({ ...v, pathway: p })));

/** The service variant the client's answers select (the only one, for single-variant pathways). */
export function variantFor(p: PathwayDef, answers: Record<string, string | string[]>): Variant | null {
  if (!p.variantField) return p.variants[0];
  const v = answers[p.variantField];
  return p.variants.find((x) => x.label === v) || null;
}

// ---------- settings (edited by the admin) ----------
export type PriceMode = 'quote' | 'fixed' | 'from' | 'free';

export type PathwaySettings = {
  enabled: boolean;
  /** Legacy single duration (before per-service durations). Not used for scheduling. */
  duration: number;
  price: { mode: PriceMode; GHS: string; USD: string; unit: string; note: string };
  /** Optional extra limit: days this pathway can be booked (0 = Monday … 6 = Sunday). */
  days: number[];
  /** Earliest start and latest end, "HH:MM", in Accra time. */
  from: string;
  to: string;
  /** Who should hear about these bookings. Used for the client's WhatsApp/email buttons. */
  notifyEmail: string;
  notifyWhatsApp: string;
  /** Shown to the client after booking (e.g. what to prepare). */
  confirmationNote: string;
};

export type Availability = {
  /** Working hours, Monday (0) to Sunday (6), in Accra time. */
  weekly: DayHours[];
  /** Minutes kept free between appointments. */
  buffer: number;
  /** Visitors can't book anything starting sooner than this. */
  minNoticeHours: number;
  /** How far ahead the dashboard keeps working-hours windows created. */
  horizonDays: number;
  /** Create windows from the weekly hours automatically when the dashboard opens. */
  autoCreate: boolean;
};

export type BookingConfig = {
  updated_at?: string;
  pathways: Record<PathwayId, PathwaySettings>;
  /** Appointment duration in minutes, per service variant id. */
  durations: Record<string, number>;
  availability: Availability;
  budgets: Record<Currency, string[]>;
};

const base = (duration: number): PathwaySettings => ({
  enabled: true,
  duration,
  price: { mode: 'quote', GHS: '', USD: '', unit: 'per session', note: '' },
  days: [0, 1, 2, 3, 4, 5, 6],
  from: '00:00',
  to: '23:59',
  notifyEmail: 'kwabsstudios@gmail.com',
  notifyWhatsApp: '233599984880',
  confirmationNote: '',
});

const openDay = (from: string, to: string): DayHours => ({ open: true, from, to });

export const DEFAULT_CONFIG: BookingConfig = {
  durations: Object.fromEntries(PATHWAYS.flatMap((p) => p.variants.map((v) => [v.id, v.defaultDuration]))),
  availability: {
    weekly: [
      openDay('09:00', '17:00'),
      openDay('09:00', '17:00'),
      openDay('09:00', '17:00'),
      openDay('09:00', '17:00'),
      openDay('09:00', '17:00'),
      openDay('10:00', '14:00'),
      { open: false, from: '09:00', to: '17:00' },
    ],
    buffer: 15,
    minNoticeHours: 12,
    horizonDays: 28,
    autoCreate: true,
  },
  pathways: {
    creative: base(45),
    technology: base(60),
    ai: { ...base(60), price: { mode: 'quote', GHS: '', USD: '', unit: 'per session', note: '' } },
    stem: base(60),
  },
  budgets: {
    GHS: ['Under GHS 1,000', 'GHS 1,000 – 5,000', 'GHS 5,000 – 20,000', 'Over GHS 20,000', 'Not sure yet'],
    USD: ['Under USD 100', 'USD 100 – 500', 'USD 500 – 2,000', 'Over USD 2,000', 'Not sure yet'],
  },
};

const BUCKET = 'portfolio-assets';
const FILE = 'booking/config.json';
const PUBLIC_URL = supabase.storage.from(BUCKET).getPublicUrl(FILE).data.publicUrl;

/** Merge saved settings over the defaults so new fields always have a value. */
function normalise(raw: any): BookingConfig {
  const out: BookingConfig = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  if (!raw || typeof raw !== 'object') return out;
  for (const p of PATHWAYS) {
    const r = raw.pathways?.[p.id];
    if (!r) continue;
    const d = out.pathways[p.id];
    out.pathways[p.id] = {
      ...d,
      ...r,
      price: { ...d.price, ...(r.price || {}) },
      days: Array.isArray(r.days) ? r.days.filter((n: any) => Number.isInteger(n) && n >= 0 && n <= 6) : d.days,
      duration: Math.min(480, Math.max(15, Number(r.duration) || d.duration)),
    };
  }
  for (const v of ALL_VARIANTS) {
    const n = Number(raw.durations?.[v.id]);
    if (Number.isFinite(n) && n >= 5 && n <= 600) out.durations[v.id] = Math.round(n);
  }
  const a = raw.availability;
  if (a && typeof a === 'object') {
    const num = (x: any, lo: number, hi: number, d: number) => (Number.isFinite(Number(x)) ? Math.min(hi, Math.max(lo, Number(x))) : d);
    out.availability = {
      weekly: Array.isArray(a.weekly) && a.weekly.length === 7
        ? a.weekly.map((d: any, i: number) => ({
            open: !!d?.open,
            from: typeof d?.from === 'string' ? d.from.slice(0, 5) : out.availability.weekly[i].from,
            to: typeof d?.to === 'string' ? d.to.slice(0, 5) : out.availability.weekly[i].to,
          }))
        : out.availability.weekly,
      buffer: num(a.buffer, 0, 240, out.availability.buffer),
      minNoticeHours: num(a.minNoticeHours, 0, 24 * 30, out.availability.minNoticeHours),
      horizonDays: num(a.horizonDays, 1, 120, out.availability.horizonDays),
      autoCreate: a.autoCreate === undefined ? true : !!a.autoCreate,
    };
  }
  for (const c of ['GHS', 'USD'] as Currency[]) {
    const list = raw.budgets?.[c];
    if (Array.isArray(list) && list.some((s: any) => typeof s === 'string' && s.trim())) {
      out.budgets[c] = list.filter((s: any) => typeof s === 'string' && s.trim());
    }
  }
  out.updated_at = raw.updated_at;
  return out;
}

export async function loadBookingConfig(fresh = false): Promise<BookingConfig> {
  try {
    const v = fresh ? Date.now() : Math.floor(Date.now() / 60000);
    const r = await fetch(`${PUBLIC_URL}?v=${v}`, { cache: fresh ? 'no-store' : 'default' });
    if (!r.ok) return normalise(null);
    return normalise(await r.json());
  } catch {
    return normalise(null);
  }
}

/** Admin only. */
export async function saveBookingConfig(cfg: BookingConfig) {
  const body = new Blob([JSON.stringify({ ...cfg, updated_at: new Date().toISOString() }, null, 1)], {
    type: 'application/json',
  });
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(FILE, body, { upsert: true, contentType: 'application/json', cacheControl: '30' });
  if (error) throw new Error(error.message);
}

// ---------- pricing ----------
const money = (c: Currency, amount: string) => {
  const n = Number(String(amount).replace(/[^\d.]/g, ''));
  if (!amount.trim() || !Number.isFinite(n)) return '';
  return `${c} ${n.toLocaleString('en-GH', { maximumFractionDigits: 2 })}`;
};

/** The price line for a pathway in the chosen currency. Never converts between currencies. */
export function priceLabel(s: PathwaySettings, c: Currency) {
  const p = s.price;
  if (p.mode === 'free') return 'Free consultation';
  if (p.mode === 'quote') return 'Contact for a quote';
  const amount = money(c, p[c]);
  if (!amount) return 'Contact for a quote';
  return `${p.mode === 'from' ? 'From ' : ''}${amount}${p.unit ? ` ${p.unit}` : ''}`;
}

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
