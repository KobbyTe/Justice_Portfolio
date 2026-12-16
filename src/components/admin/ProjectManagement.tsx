import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Edit2, Trash2, Star, ExternalLink, X, Loader2, ImagePlus, Film } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { uploadVlogVideo } from '@/lib/uploadVlogVideo';
import { validateVlogVideo, videoUploadError } from '@/lib/videoUploadRules';
import { loadProjects, saveExtra, removeExtra } from '@/lib/projectStore';
import {
  CASE_STUDY_SECTIONS,
  dbCategoryFor,
  type ProjectExtra,
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  projectPath,
  projectStatus,
  slugify,
  type Project,
} from '@/data/projects';

type Form = {
  title: string;
  slug: string;
  category: string;
  status: string;
  is_featured: boolean;
  sort_order: string;
  description: string;
  problem: string;
  solution: string;
  objectives: string;
  process: string;
  contribution: string;
  results: string;
  challenges: string;
  technologies: string;
  collaborators: string;
  project_url: string;
  github_url: string;
  video_url: string;
  image_url: string;
  gallery_urls: string[];
};

const EMPTY: Form = {
  title: '',
  slug: '',
  category: '',
  status: 'completed',
  is_featured: false,
  sort_order: '0',
  description: '',
  problem: '',
  solution: '',
  objectives: '',
  process: '',
  contribution: '',
  results: '',
  challenges: '',
  technologies: '',
  collaborators: '',
  project_url: '',
  github_url: '',
  video_url: '',
  image_url: '',
  gallery_urls: [],
};

const fromProject = (p: Project): Form => ({
  title: p.title || '',
  slug: p.slug || '',
  category: p.category || '',
  status: p.status || 'completed',
  is_featured: !!p.is_featured,
  sort_order: String(p.sort_order ?? 0),
  description: p.description || '',
  problem: p.problem || '',
  solution: p.solution || '',
  objectives: p.objectives || '',
  process: p.process || '',
  contribution: p.contribution || '',
  results: p.results || '',
  challenges: p.challenges || '',
  technologies: (p.technologies || []).join(', '),
  collaborators: p.collaborators || '',
  project_url: p.project_url || '',
  github_url: p.github_url || '',
  video_url: p.video_url || '',
  image_url: p.image_url || '',
  gallery_urls: p.gallery_urls || [],
});

const nullIfEmpty = (s: string) => (s.trim() ? s.trim() : null);

interface Props {
  onFileUpload: (file: File) => Promise<string>;
}

const ProjectManagement = ({ onFileUpload }: Props) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const formTop = useRef<HTMLDivElement>(null);

  const load = async () => {
    try {
      setProjects(await loadProjects(true));
    } catch (e) {
      toast.error(`Could not load projects: ${(e as Error).message}`);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const reset = () => {
    setForm(EMPTY);
    setEditingId(null);
    setSlugTouched(false);
    setVideoProgress(null);
  };

  const startEdit = (p: Project) => {
    setForm(fromProject(p));
    setEditingId(p.id);
    setSlugTouched(true);
    formTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const uploadImages = async (files: FileList | null, target: 'cover' | 'gallery') => {
    if (!files || !files.length) return;
    setBusy(target);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) {
          toast.error(`${file.name} is not an image`);
          continue;
        }
        urls.push(await onFileUpload(file));
      }
      if (target === 'cover' && urls[0]) set('image_url', urls[0]);
      if (target === 'gallery' && urls.length) setForm((f) => ({ ...f, gallery_urls: [...f.gallery_urls, ...urls] }));
      if (urls.length) toast.success(urls.length === 1 ? 'Image uploaded' : `${urls.length} images uploaded`);
    } catch (e) {
      toast.error(`Image upload failed: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const uploadVideo = async (file: File | undefined) => {
    if (!file) return;
    try {
      validateVlogVideo(file);
    } catch (e) {
      toast.error(videoUploadError(e));
      return;
    }
    setBusy('video');
    setVideoProgress(0);
    try {
      const url = await uploadVlogVideo(file, setVideoProgress);
      set('video_url', url);
      toast.success('Video uploaded');
    } catch (e) {
      toast.error(videoUploadError(e));
    } finally {
      setBusy(null);
      setVideoProgress(null);
    }
  };

  const moveGallery = (i: number, dir: -1 | 1) =>
    setForm((f) => {
      const g = [...f.gallery_urls];
      const j = i + dir;
      if (j < 0 || j >= g.length) return f;
      [g[i], g[j]] = [g[j], g[i]];
      return { ...f, gallery_urls: g };
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || busy) return;
    const title = form.title.trim();
    if (!title) return toast.error('Please enter a project title');
    if (!form.category) return toast.error('Please choose a category');
    const slug = slugify(form.slug || title);
    if (!slug) return toast.error('Please enter a URL name (slug) using letters or numbers');
    if (projects.some((p) => p.slug === slug && p.id !== editingId)) {
      return toast.error(`Another project already uses the URL /projects/${slug}. Change the URL name.`);
    }

    // Core fields go in the projects table (unchanged columns); the case study goes in the JSON file.
    const row = {
      title,
      category: dbCategoryFor(form.category),
      is_featured: form.is_featured,
      description: nullIfEmpty(form.description),
      technologies: form.technologies.split(',').map((t) => t.trim()).filter(Boolean),
      project_url: nullIfEmpty(form.project_url),
      github_url: nullIfEmpty(form.github_url),
      image_url: nullIfEmpty(form.image_url),
    };
    const extra: ProjectExtra = {
      slug,
      category: form.category,
      status: form.status,
      sort_order: Number.parseInt(form.sort_order, 10) || 0,
      gallery_urls: form.gallery_urls,
    };
    for (const k of ['problem', 'solution', 'objectives', 'process', 'contribution', 'results', 'challenges', 'collaborators', 'video_url'] as const) {
      const v = form[k].trim();
      if (v) extra[k] = v;
    }

    setSaving(true);
    try {
      let id = editingId;
      if (id) {
        const { error } = await supabase.from('projects').update(row).eq('id', id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('projects').insert([row]).select('id').single();
        if (error) throw error;
        id = data.id;
      }
      try {
        await saveExtra(id!, extra);
      } catch (e) {
        toast.error(`The project was saved, but its case study could not be: ${(e as Error).message}. Open it and save again.`);
        load();
        return;
      }
      toast.success(editingId ? 'Project updated' : 'Project added');
      reset();
      load();
    } catch (e) {
      toast.error(`Could not save the project: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: Project) => {
    if (!window.confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
    const { error } = await supabase.from('projects').delete().eq('id', p.id);
    if (error) return toast.error(`Could not delete: ${error.message}`);
    removeExtra(p.id).catch(() => {});
    toast.success('Project deleted');
    if (editingId === p.id) reset();
    load();
  };

  const toggleFeatured = async (p: Project) => {
    const { error } = await supabase.from('projects').update({ is_featured: !p.is_featured }).eq('id', p.id);
    if (error) return toast.error(error.message);
    load();
  };

  const categoryOptions = [...PROJECT_CATEGORIES] as string[];
  if (form.category && !categoryOptions.includes(form.category)) categoryOptions.push(form.category);

  return (
    <div className="space-y-6">
      <div ref={formTop} />
      <Card>
        <CardHeader>
          <CardTitle>{editingId ? `Edit: ${form.title || 'project'}` : 'Add project'}</CardTitle>
          <p className="text-sm text-muted-foreground">
            Only the title and category are required. Every case-study section you fill in appears on the project's page; empty ones are hidden.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-8">
            {/* Basics */}
            <fieldset className="space-y-4">
              <legend className="font-semibold mb-2">Basics</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="p-title">Project title *</Label>
                  <Input
                    id="p-title"
                    value={form.title}
                    onChange={(e) => {
                      set('title', e.target.value);
                      if (!slugTouched) set('slug', slugify(e.target.value));
                    }}
                    placeholder="e.g. Smart Attendance Deck"
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="p-slug">Page address</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground whitespace-nowrap">justiceansah.com/projects/</span>
                    <Input
                      id="p-slug"
                      value={form.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
                      }}
                      placeholder="smart-attendance-deck"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Category *</Label>
                  <Select value={form.category} onValueChange={(v) => set('category', v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryOptions.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => set('status', v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PROJECT_STATUSES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-3">
                  <Switch id="p-featured" checked={form.is_featured} onCheckedChange={(v) => set('is_featured', v)} />
                  <Label htmlFor="p-featured">Featured (shown first and on the homepage)</Label>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-order">Display order (lower shows first)</Label>
                  <Input id="p-order" type="number" value={form.sort_order} onChange={(e) => set('sort_order', e.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="p-desc">Overview</Label>
                  <Textarea
                    id="p-desc"
                    value={form.description}
                    onChange={(e) => set('description', e.target.value)}
                    rows={3}
                    placeholder="One or two sentences shown on the project card and at the top of the page."
                  />
                </div>
              </div>
            </fieldset>

            {/* Case study */}
            <fieldset className="space-y-4">
              <legend className="font-semibold mb-1">Case study</legend>
              <p className="text-xs text-muted-foreground -mt-1">
                Leave a blank line between paragraphs. Short lines, or lines starting with "-", show as a bulleted list.
              </p>
              {CASE_STUDY_SECTIONS.map((s) => (
                <div key={s.key} className="space-y-1.5">
                  <Label htmlFor={`p-${s.key}`}>{s.title}</Label>
                  <Textarea
                    id={`p-${s.key}`}
                    value={form[s.key]}
                    onChange={(e) => set(s.key, e.target.value)}
                    rows={s.key === 'process' ? 6 : 4}
                    placeholder={s.hint}
                  />
                </div>
              ))}
            </fieldset>

            {/* Details */}
            <fieldset className="space-y-4">
              <legend className="font-semibold mb-2">Details and links</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="p-tech">Technologies and tools (comma separated)</Label>
                  <Input id="p-tech" value={form.technologies} onChange={(e) => set('technologies', e.target.value)} placeholder="ESP32, KiCad, Fusion 360, React" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="p-collab">Client or collaborators (optional)</Label>
                  <Input id="p-collab" value={form.collaborators} onChange={(e) => set('collaborators', e.target.value)} placeholder="e.g. Built with the InovTech STEM Center team" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-url">Live project link</Label>
                  <Input id="p-url" type="url" value={form.project_url} onChange={(e) => set('project_url', e.target.value)} placeholder="https://" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-gh">GitHub link</Label>
                  <Input id="p-gh" type="url" value={form.github_url} onChange={(e) => set('github_url', e.target.value)} placeholder="https://github.com/..." />
                </div>
              </div>
            </fieldset>

            {/* Media */}
            <fieldset className="space-y-5">
              <legend className="font-semibold mb-2">Images and video</legend>

              <div className="space-y-2">
                <Label>Cover image (shown on the card)</Label>
                <div className="flex items-center gap-4">
                  {form.image_url ? (
                    <div className="relative">
                      <img src={form.image_url} alt="" className="w-28 h-20 object-cover rounded border" />
                      <button type="button" onClick={() => set('image_url', '')} className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5" aria-label="Remove cover image">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : null}
                  <Input type="file" accept="image/*" disabled={!!busy} onChange={(e) => uploadImages(e.target.files, 'cover')} className="max-w-xs" />
                  {busy === 'cover' && <Loader2 className="w-4 h-4 animate-spin" />}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <ImagePlus className="w-4 h-4" /> Image gallery (photos, CAD renders, PCB layouts, prototypes)
                </Label>
                <Input type="file" accept="image/*" multiple disabled={!!busy} onChange={(e) => uploadImages(e.target.files, 'gallery')} className="max-w-xs" />
                {busy === 'gallery' && (
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Uploading...
                  </p>
                )}
                {form.gallery_urls.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-2">
                    {form.gallery_urls.map((src, i) => (
                      <div key={src} className="relative group">
                        <img src={src} alt="" className="w-24 h-24 object-cover rounded border" />
                        <button type="button" onClick={() => set('gallery_urls', form.gallery_urls.filter((u) => u !== src))} className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5" aria-label={`Remove image ${i + 1}`}>
                          <X className="w-3.5 h-3.5" />
                        </button>
                        <div className="absolute bottom-1 inset-x-1 flex justify-between">
                          <button type="button" onClick={() => moveGallery(i, -1)} disabled={i === 0} className="bg-background/80 text-xs px-1.5 rounded disabled:opacity-30" aria-label="Move left">
                            ‹
                          </button>
                          <button type="button" onClick={() => moveGallery(i, 1)} disabled={i === form.gallery_urls.length - 1} className="bg-background/80 text-xs px-1.5 rounded disabled:opacity-30" aria-label="Move right">
                            ›
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="p-video" className="flex items-center gap-2">
                  <Film className="w-4 h-4" /> Video demonstration
                </Label>
                <Input id="p-video" value={form.video_url} onChange={(e) => set('video_url', e.target.value)} placeholder="Paste a YouTube link, or upload a short video below" />
                <Input type="file" accept="video/*" disabled={!!busy} onChange={(e) => uploadVideo(e.target.files?.[0])} className="max-w-xs" />
                {videoProgress !== null && <Progress value={videoProgress} className="max-w-xs" />}
                <p className="text-xs text-muted-foreground">Uploaded videos must be under 50 MB. For longer demos, upload to YouTube and paste the link.</p>
              </div>
            </fieldset>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saving || !!busy}>
                {saving ? 'Saving...' : editingId ? 'Update project' : 'Add project'}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={reset}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Current projects ({projects.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {projects.map((p) => {
              const st = projectStatus(p.status);
              const filled = CASE_STUDY_SECTIONS.filter((s) => (p[s.key] || '').trim()).length;
              return (
                <div key={p.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 border rounded">
                  <div className="flex items-center gap-4 min-w-0">
                    {p.image_url ? (
                      <img src={p.image_url} alt="" className="w-16 h-16 object-cover rounded shrink-0" />
                    ) : (
                      <div className="w-16 h-16 rounded bg-secondary shrink-0" />
                    )}
                    <div className="min-w-0">
                      <h3 className="font-medium truncate">{p.title}</h3>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        <Badge variant="secondary">{p.category}</Badge>
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${st.className}`}>{st.label}</span>
                        <span className="text-xs text-muted-foreground">
                          Case study {filled}/{CASE_STUDY_SECTIONS.length}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button variant={p.is_featured ? 'default' : 'outline'} size="sm" onClick={() => toggleFeatured(p)} title={p.is_featured ? 'Unfeature' : 'Feature'} aria-label={p.is_featured ? 'Unfeature project' : 'Feature project'}>
                      <Star className="w-4 h-4" />
                    </Button>
                    <Button asChild variant="outline" size="sm" title="View page">
                      <Link to={projectPath(p)} target="_blank" aria-label="View project page">
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => startEdit(p)} aria-label="Edit project">
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => remove(p)} aria-label="Delete project">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
            {projects.length === 0 && <p className="text-sm text-muted-foreground">No projects yet.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default ProjectManagement;
