import { supabase } from '@/integrations/supabase/client';
import { displayCategory, slugify, type Project, type ProjectExtra } from '@/data/projects';

// Case-study details are stored as one JSON file in the public
// "portfolio-assets" bucket, keyed by project id. The admin can write it
// (storage policies already allow admins to upload and update there), and
// anyone can read it. api/render.js reads the same file for search engines.
const BUCKET = 'portfolio-assets';
const FILE = 'projects/case-studies.json';
const PUBLIC_URL = supabase.storage.from(BUCKET).getPublicUrl(FILE).data.publicUrl;

export type ExtrasMap = Record<string, ProjectExtra>;

/** fresh=true skips every cache (admin); otherwise data is at most ~a minute old. */
export async function loadExtras(fresh = false): Promise<ExtrasMap> {
  const v = fresh ? Date.now() : Math.floor(Date.now() / 60000);
  try {
    const r = await fetch(`${PUBLIC_URL}?v=${v}`, { cache: fresh ? 'no-store' : 'default' });
    if (!r.ok) return {};
    const j = await r.json();
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as ExtrasMap) : {};
  } catch {
    return {};
  }
}

async function writeExtras(map: ExtrasMap) {
  const body = new Blob([JSON.stringify(map, null, 1)], { type: 'application/json' });
  const { error } = await supabase.storage.from(BUCKET).upload(FILE, body, {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '30',
  });
  if (error) throw new Error(error.message);
}

export async function saveExtra(id: string, extra: ProjectExtra) {
  const map = await loadExtras(true);
  map[id] = extra;
  await writeExtras(map);
}

export async function removeExtra(id: string) {
  const map = await loadExtras(true);
  if (!(id in map)) return;
  delete map[id];
  await writeExtras(map);
}

type Row = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  image_url: string | null;
  project_url: string | null;
  github_url: string | null;
  technologies: string[] | null;
  is_featured: boolean | null;
  created_at: string | null;
};

const txt = (s: unknown) => (typeof s === 'string' && s.trim() ? s : null);

export function mergeProjects(rows: Row[], extras: ExtrasMap): Project[] {
  const taken = new Set<string>();
  const merged = rows.map((r) => {
    const x = extras[r.id] || {};
    let slug = slugify(x.slug || r.title || '') || r.id;
    if (taken.has(slug)) slug = `${slug}-${r.id.slice(0, 6)}`;
    taken.add(slug);
    return {
      id: r.id,
      title: r.title,
      slug,
      description: r.description,
      category: x.category || displayCategory(r.category),
      status: x.status || 'completed',
      image_url: r.image_url,
      project_url: r.project_url,
      github_url: r.github_url,
      technologies: r.technologies,
      is_featured: r.is_featured,
      problem: txt(x.problem),
      solution: txt(x.solution),
      objectives: txt(x.objectives),
      process: txt(x.process),
      contribution: txt(x.contribution),
      results: txt(x.results),
      challenges: txt(x.challenges),
      collaborators: txt(x.collaborators),
      video_url: txt(x.video_url),
      gallery_urls: Array.isArray(x.gallery_urls) ? x.gallery_urls.filter((u) => typeof u === 'string' && u) : [],
      sort_order: Number(x.sort_order) || 0,
      created_at: r.created_at,
    } satisfies Project;
  });
  return merged.sort(
    (a, b) =>
      Number(!!b.is_featured) - Number(!!a.is_featured) ||
      a.sort_order - b.sort_order ||
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
  );
}

/** All projects, merged with their case-study details, in display order. */
export async function loadProjects(fresh = false): Promise<Project[]> {
  const [{ data, error }, extras] = await Promise.all([
    supabase.from('projects').select('*').order('created_at', { ascending: false }),
    loadExtras(fresh),
  ]);
  if (error) throw new Error(error.message);
  return mergeProjects((data as Row[]) || [], extras);
}
