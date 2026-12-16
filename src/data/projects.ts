// Portfolio categories, status labels and helpers shared by the public
// portfolio, the project pages and the admin dashboard.
// Keep in step with api/render.js (PROJECT_STATUS).

export const PROJECT_CATEGORIES = [
  'Creative Works',
  'Product Innovation',
  'Electronics',
  'PCB Design',
  'Robotics',
  'IoT',
  'Software Development',
  'AI Projects',
  'CAD and 3D Printing',
  'STEM Education',
] as const;

export const PROJECT_STATUSES = [
  { value: 'completed', label: 'Completed', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' },
  { value: 'prototype', label: 'Working prototype', className: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30' },
  { value: 'in_development', label: 'In development', className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' },
  { value: 'concept', label: 'Concept / research', className: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30' },
  { value: 'collaborative', label: 'Collaborative project', className: 'bg-pink-500/15 text-pink-600 dark:text-pink-400 border-pink-500/30' },
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]['value'];

export const projectStatus = (value: string | null | undefined) =>
  PROJECT_STATUSES.find((s) => s.value === value) || PROJECT_STATUSES[0];

// The projects table keeps its original columns (id, title, description,
// category, image_url, project_url, github_url, technologies, is_featured).
// Everything added for case studies lives in a JSON file in storage; see
// src/lib/projectStore.ts.
export interface ProjectExtra {
  slug?: string;
  category?: string;
  status?: string;
  sort_order?: number;
  problem?: string;
  solution?: string;
  objectives?: string;
  process?: string;
  contribution?: string;
  results?: string;
  challenges?: string;
  collaborators?: string;
  video_url?: string;
  gallery_urls?: string[];
}

export interface Project {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  category: string;
  status: string;
  image_url: string | null;
  project_url: string | null;
  github_url: string | null;
  technologies: string[] | null;
  is_featured: boolean | null;
  problem: string | null;
  solution: string | null;
  objectives: string | null;
  process: string | null;
  contribution: string | null;
  results: string | null;
  challenges: string | null;
  collaborators: string | null;
  video_url: string | null;
  gallery_urls: string[];
  sort_order: number;
  created_at: string | null;
}

// Old database categories shown under the new names.
export const displayCategory = (dbCategory: string | null | undefined) =>
  dbCategory === 'Web app' || dbCategory === 'Mobile app'
    ? 'Software Development'
    : dbCategory === 'AI'
      ? 'AI Projects'
      : dbCategory || 'Projects';

// The database column only accepts 'Robotics' | 'Web app' | 'Mobile app' | 'AI'.
// The real category is kept in the JSON file; this is the closest stored value.
export const dbCategoryFor = (category: string): 'Robotics' | 'Web app' | 'Mobile app' | 'AI' =>
  category === 'AI Projects' ? 'AI' : category === 'Software Development' ? 'Web app' : 'Robotics';

// Case-study sections, in the order the spec lists them.
export const CASE_STUDY_SECTIONS = [
  { key: 'problem', title: 'The problem', hint: 'What problem does this project address, and for whom?' },
  { key: 'solution', title: 'The solution', hint: 'What did you build, and how does it solve the problem?' },
  { key: 'objectives', title: 'Objectives', hint: 'What were the goals? One per line works well.' },
  { key: 'process', title: 'Design and development process', hint: 'How it was designed, built and tested.' },
  { key: 'contribution', title: 'My contribution', hint: 'What you personally did on this project.' },
  { key: 'results', title: 'Results and achievements', hint: 'Outcomes, awards, users, measurable results.' },
  { key: 'challenges', title: 'Challenges and lessons learned', hint: 'What was hard, and what you learned.' },
] as const;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

export const projectPath = (p: Pick<Project, 'slug' | 'id'>) => `/projects/${p.slug || p.id}`;

