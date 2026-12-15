import { Palette, Cpu, Sparkles, GraduationCap } from 'lucide-react';
import type { ServiceDivision } from '@/data/services';

export const divisionIcon = (icon: ServiceDivision['icon']) =>
  ({ creative: Palette, tech: Cpu, ai: Sparkles, stem: GraduationCap })[icon];
