import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import SEO from '@/components/SEO';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import ProjectCard from '@/components/ProjectCard';
import { Input } from '@/components/ui/input';
import { loadProjects } from '@/lib/projectStore';
import { PROJECT_CATEGORIES, PROJECT_STATUSES, projectPath, type Project } from '@/data/projects';

const ALL = 'All';

const Projects = () => {
  const [params, setParams] = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(params.get('q') || '');
  const activeCategory = params.get('category') || ALL;
  const activeStatus = params.get('status') || ALL;

  useEffect(() => {
    (async () => {
      try {
        setProjects(await loadProjects());
      } catch (error) {
        console.error('Error loading projects:', error);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === ALL) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  // Show the spec's categories in their set order, plus any older ones still in use.
  const categories = useMemo(() => {
    const used = new Set(projects.map((p) => p.category).filter(Boolean));
    const known = PROJECT_CATEGORIES.filter((c) => used.has(c));
    const extra = [...used].filter((c) => !(PROJECT_CATEGORIES as readonly string[]).includes(c)).sort();
    return [ALL, ...known, ...extra];
  }, [projects]);

  const statuses = useMemo(() => {
    const used = new Set(projects.map((p) => p.status || 'completed'));
    return PROJECT_STATUSES.filter((s) => used.has(s.value));
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (activeCategory !== ALL && p.category !== activeCategory) return false;
      if (activeStatus !== ALL && (p.status || 'completed') !== activeStatus) return false;
      if (!q) return true;
      return [p.title, p.description, p.category, p.collaborators, ...(p.technologies || [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [projects, query, activeCategory, activeStatus]);

  const pill = (active: boolean) =>
    `relative px-4 py-2 text-sm font-medium rounded-full border transition-all duration-300 ${
      active
        ? 'bg-primary text-primary-foreground border-primary shadow-glow'
        : 'border-border text-muted-foreground hover:text-primary hover:border-primary/60 bg-transparent'
    }`;

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Portfolio"
        description="Portfolio and case studies by Justice Ansah: product innovation, electronics and PCB design, robotics, IoT, software, AI projects, CAD and 3D printing, and STEM education."
        url="/projects"
      />
      <Navigation />

      <section className="py-16 sm:py-24">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="text-center mb-10 animate-fade-up">
            <p className="text-primary text-sm font-medium tracking-widest uppercase mb-3">Portfolio</p>
            <h1 className="section-heading text-center text-3xl sm:text-4xl lg:text-5xl mb-4">Projects & case studies</h1>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Products, prototypes and solutions across creative design, engineering, software, AI and STEM education. Open a project to see the problem, the process and the results.
            </p>
          </div>

          {/* Search */}
          <div className="max-w-md mx-auto mb-6 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setParam('q', e.target.value);
              }}
              placeholder="Search projects, tools or technologies"
              aria-label="Search projects"
              className="pl-9 pr-9 h-11 rounded-full"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setParam('q', '');
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category filters */}
          {categories.length > 2 && (
            <div className="flex flex-wrap justify-center gap-2 sm:gap-3 mb-4" role="group" aria-label="Filter by category">
              {categories.map((c) => (
                <button key={c} type="button" onClick={() => setParam('category', c)} className={pill(activeCategory === c)} aria-pressed={activeCategory === c}>
                  {c}
                </button>
              ))}
            </div>
          )}

          {/* Status filters */}
          {statuses.length > 1 && (
            <div className="flex flex-wrap justify-center gap-2 mb-10 sm:mb-14" role="group" aria-label="Filter by status">
              <button type="button" onClick={() => setParam('status', ALL)} className={`${pill(activeStatus === ALL)} text-xs px-3 py-1.5`} aria-pressed={activeStatus === ALL}>
                Any status
              </button>
              {statuses.map((s) => (
                <button key={s.value} type="button" onClick={() => setParam('status', s.value)} className={`${pill(activeStatus === s.value)} text-xs px-3 py-1.5`} aria-pressed={activeStatus === s.value}>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="glass-card aspect-[4/3] animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-muted-foreground text-lg">No projects match your search.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground mb-4" aria-live="polite">
                {filtered.length} project{filtered.length === 1 ? '' : 's'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
                {filtered.map((project) => (
                  <ProjectCard
                    key={project.id}
                    title={project.title}
                    category={project.category}
                    image={project.image_url || undefined}
                    description={project.description || undefined}
                    projectUrl={project.project_url || undefined}
                    githubUrl={project.github_url || undefined}
                    technologies={project.technologies || undefined}
                    status={project.status}
                    href={projectPath(project)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Projects;
