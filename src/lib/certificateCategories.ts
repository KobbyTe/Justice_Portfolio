export const CERTIFICATE_CATEGORIES = [
  'Robotics',
  'STEM & Technology',
  'Artificial Intelligence',
  'Cybersecurity',
  'Renewable Energy',
  'Agriculture',
  'Business & Entrepreneurship',
  'Education & Conferences',
  'Leadership & Volunteering',
  'Other',
] as const;

export type CertificateCategory = (typeof CERTIFICATE_CATEGORIES)[number];

const LEGACY_MAP: Record<string, CertificateCategory> = {
  stem: 'STEM & Technology',
  'space / stem': 'STEM & Technology',
  ai: 'Artificial Intelligence',
  leadership: 'Leadership & Volunteering',
};

export const normalizeCertificateCategory = (value: string | null | undefined): CertificateCategory => {
  if (!value) return 'Other';
  const exact = CERTIFICATE_CATEGORIES.find((c) => c.toLowerCase() === value.trim().toLowerCase());
  return exact ?? LEGACY_MAP[value.trim().toLowerCase()] ?? 'Other';
};
