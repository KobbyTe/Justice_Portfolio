import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Github, Users, CalendarDays } from 'lucide-react';
import SEO from '@/components/SEO';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import ProjectCard from '@/components/ProjectCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { loadProjects } from '@/lib/projectStore';
import { youTubeId } from '@/lib/videoUrl';
import { CASE_STUDY_SECTIONS, projectPath, projectStatus, type Project } from '@/data/projects';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Plain text from the admin form: blank lines split paragraphs, and a block of
// short lines (or lines starting with "-" / "•") becomes a list.
const RichText = ({ text }: { text: string }) => {
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className="space-y-4">
      {blocks.map((block, i) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        const bulleted = lines.length > 1 && lines.every((l) => /^[-•*]\s+/.test(l) || l.length < 140);
        if (bulleted) {
          return (
            <ul key={i} className="list-disc pl-5 space-y-1.5 text-muted-foreground">
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^[-•*]\s+/, '')}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="text-muted-foreground leading-relaxed">
            {lines.join(' ')}
          </p>
        );
      })}
    </div>
  );
};

const ProjectDetail = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [related, setRelated] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      let all: Project[] = [];
      try {
        all = await loadProjects();
      } catch (e) {
        console.error('Error loading project:', e);
      }
      if (cancelled) return;
      const p = all.find((x) => x.slug === slug) || (UUID.test(slug) ? all.find((x) => x.id === slug) : undefined) || null;
      setProject(p);
      setRelated(p ? all.filter((x) => x.id !== p.id && x.category === p.category).slice(0, 3) : []);
      setLoading(false);
      if (p) window.scrollTo({ top: 0 });
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="container mx-auto px-4 sm:px-6 pt-28 pb-16 max-w-4xl space-y-6">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="aspect-video w-full" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-background">
        <SEO title="Project not found" url={`/projects/${slug}`} />
        <Navigation />
        <div className="container mx-auto px-4 pt-32 pb-24 text-center">
          <h1 className="text-2xl font-heading font-semibold mb-4">Project not found</h1>
          <Button asChild variant="outline">
            <Link to="/projects">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to the portfolio
            </Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const status = projectStatus(project.status);
  const ytId = youTubeId(project.video_url);
  const gallery = (project.gallery_urls || []).filter(Boolean);
  const sections = CASE_STUDY_SECTIONS.filter((s) => (project[s.key] || '').trim());
  const url = projectPath(project);
  const year = project.created_at ? new Date(project.created_at).getFullYear() : null;

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title={project.title}
        description={project.description || `${project.title}, a ${project.category} project by Justice Ansah.`}
        image={project.image_url || undefined}
        url={url}
        type="article"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CreativeWork',
          name: project.title,
          description: project.description || undefined,
          image: project.image_url || undefined,
          genre: project.category,
          keywords: (project.technologies || []).join(', ') || undefined,
          creator: { '@type': 'Person', name: 'Justice Ansah', url: 'https://justiceansah.com' },
          url: `https://justiceansah.com${url}`,
          ...(project.created_at ? { dateCreated: project.created_at } : {}),
        }}
      />
      <Navigation />

      <article className="pt-24 sm:pt-28 pb-12 sm:pb-16">
        <div className="container mx-auto px-4 sm:px-6 max-w-4xl">
          <Link to="/projects" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-8">
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            All projects
          </Link>

          {/* Header */}
          <header className="mb-8">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <Link
                to={`/projects?category=${encodeURIComponent(project.category)}`}
                className="px-2.5 py-1 text-xs font-semibold text-primary rounded-full border border-primary/30 hover:border-primary/60"
              >
                {project.category}
              </Link>
              <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${status.className}`}>{status.label}</span>
            </div>
            <h1 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight mb-4">{project.title}</h1>
            {project.description && <p className="text-lg text-muted-foreground leading-relaxed">{project.description}</p>}
            <div className="flex flex-wrap gap-x-6 gap-y-2 mt-5 text-sm text-muted-foreground">
              {project.collaborators && (
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  {project.collaborators}
                </span>
              )}
              {year && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4" />
                  {year}
                </span>
              )}
            </div>
            {(project.project_url || project.github_url) && (
              <div className="flex flex-wrap gap-3 mt-6">
                {project.project_url && (
                  <Button asChild>
                    <a href={project.project_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="w-4 h-4 mr-2" />
                      View project
                    </a>
                  </Button>
                )}
                {project.github_url && (
                  <Button asChild variant="outline">
                    <a href={project.github_url} target="_blank" rel="noopener noreferrer">
                      <Github className="w-4 h-4 mr-2" />
                      Source code
                    </a>
                  </Button>
                )}
              </div>
            )}
          </header>

          {/* Main media: video demo first, otherwise the cover image */}
          {ytId ? (
            <div className="aspect-video rounded-xl overflow-hidden border border-border mb-10 bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                title={`${project.title} demonstration`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
                className="w-full h-full"
              />
            </div>
          ) : project.video_url ? (
            <video
              src={project.video_url}
              poster={project.image_url || undefined}
              controls
              playsInline
              preload="metadata"
              className="w-full rounded-xl border border-border mb-10 bg-black"
            />
          ) : project.image_url ? (
            <img
              src={project.image_url}
              alt={project.title}
              className="w-full rounded-xl border border-border mb-10 object-cover max-h-[560px]"
            />
          ) : null}

          <div className="grid gap-10 lg:grid-cols-[1fr_220px]">
            <div className="space-y-10 min-w-0">
              {sections.length === 0 && !gallery.length && (
                <p className="text-muted-foreground">A full case study for this project is coming soon.</p>
              )}
              {sections.map((s) => (
                <section key={s.key}>
                  <h2 className="font-heading text-xl sm:text-2xl font-semibold mb-3">{s.title}</h2>
                  <RichText text={project[s.key] as string} />
                </section>
              ))}

              {gallery.length > 0 && (
                <section>
                  <h2 className="font-heading text-xl sm:text-2xl font-semibold mb-4">Images</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {gallery.map((src, i) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setLightbox(src)}
                        className="aspect-square rounded-lg overflow-hidden border border-border focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label={`Open image ${i + 1} of ${gallery.length}`}
                      >
                        <img src={src} alt={`${project.title}, image ${i + 1}`} loading="lazy" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Side panel */}
            <aside className="space-y-6 lg:sticky lg:top-24 self-start">
              {project.technologies && project.technologies.length > 0 && (
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Technologies & tools</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {project.technologies.map((t) => (
                      <span key={t} className="px-2 py-1 text-xs bg-secondary text-foreground rounded border border-border">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">Status</h2>
                <span className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full border ${status.className}`}>{status.label}</span>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-muted-foreground mb-3">Want something like this built, or training for your team?</p>
                <Button asChild size="sm" className="w-full">
                  <Link to="/booking">Book a consultation</Link>
                </Button>
              </div>
            </aside>
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="pb-20">
          <div className="container mx-auto px-4 sm:px-6">
            <h2 className="font-heading text-2xl font-semibold mb-6">More {project.category} projects</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map((p) => (
                <ProjectCard
                  key={p.id}
                  title={p.title}
                  category={p.category}
                  image={p.image_url || undefined}
                  description={p.description || undefined}
                  technologies={p.technologies || undefined}
                  status={p.status}
                  href={projectPath(p)}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-5xl p-2 bg-background">
          <DialogTitle className="sr-only">{project.title} image</DialogTitle>
          {lightbox && <img src={lightbox} alt={project.title} className="w-full max-h-[85vh] object-contain rounded" />}
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
};

export default ProjectDetail;
