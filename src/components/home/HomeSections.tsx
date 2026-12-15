import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { ArrowRight, Sparkles, Image as ImageIcon } from 'lucide-react';
import { BRAND, SERVICE_DIVISIONS } from '@/data/services';
import { divisionIcon } from '@/lib/divisionIcon';

const Eyebrow = ({ children }: { children: React.ReactNode }) => (
  <p className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3">{children}</p>
);

const SectionHead = ({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) => (
  <div className="text-center mb-10 sm:mb-14 max-w-2xl mx-auto">
    <Eyebrow>{eyebrow}</Eyebrow>
    <h2 className="text-2xl sm:text-3xl lg:text-4xl font-heading font-bold text-foreground">{title}</h2>
    {intro && <p className="text-muted-foreground mt-3">{intro}</p>}
  </div>
);

/** 2. Professional introduction */
export const ProfessionalIntro = () => (
  <section className="py-16 sm:py-24 border-t border-border">
    <div className="container mx-auto px-4 sm:px-6 max-w-3xl text-center">
      <Eyebrow>{BRAND.title}</Eyebrow>
      <p className="text-xl sm:text-2xl font-heading font-semibold text-foreground leading-relaxed">
        {BRAND.positioning}
      </p>
      <p className="text-primary font-medium mt-6">{BRAND.tagline}</p>
      <Button asChild variant="outline" className="mt-8 border-primary/40 text-primary hover:bg-primary/10">
        <Link to="/about">
          More about me <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  </section>
);

/** 3. Four service divisions */
export const ServiceDivisionsGrid = () => (
  <section className="py-16 sm:py-24 border-t border-border">
    <div className="container mx-auto px-4 sm:px-6">
      <SectionHead eyebrow="What I Do" title="Four ways I can help" />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {SERVICE_DIVISIONS.map((d) => {
          const Icon = divisionIcon(d.icon);
          return (
            <Link
              key={d.id}
              to={`/services#${d.id}`}
              className="group glass-card glow-border-hover p-6 flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-heading font-bold text-foreground leading-snug">{d.title}</h3>
              <p className="text-sm text-muted-foreground mt-2 flex-1">{d.summary}</p>
              <span className="text-sm font-medium text-primary mt-4 inline-flex items-center gap-1">
                Learn more <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  </section>
);

interface ProjectRow {
  id: string;
  title: string;
  category: string | null;
  description: string | null;
  image_url: string | null;
}

/** 4. Featured projects (projects marked "featured" in the admin, else the newest) */
export const FeaturedProjects = () => {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  useEffect(() => {
    supabase
      .from('projects')
      .select('id, title, category, description, image_url, is_featured, created_at')
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(3)
      .then(({ data }) => setProjects((data as ProjectRow[]) || []));
  }, []);

  if (!projects.length) return null;
  return (
    <section className="py-16 sm:py-24 border-t border-border">
      <div className="container mx-auto px-4 sm:px-6">
        <SectionHead eyebrow="Portfolio" title="Featured projects" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((p) => (
            <Link key={p.id} to="/projects" className="group glass-card glow-border-hover overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-secondary overflow-hidden">
                {p.image_url ? (
                  <img
                    src={p.image_url}
                    alt={p.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                    <ImageIcon className="w-8 h-8" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="p-5">
                {p.category && <p className="text-xs font-semibold text-primary uppercase tracking-wider">{p.category}</p>}
                <h3 className="font-heading font-bold text-foreground mt-1">{p.title}</h3>
                {p.description && <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{p.description}</p>}
              </div>
            </Link>
          ))}
        </div>
        <div className="text-center mt-10">
          <Button asChild variant="outline" className="border-primary/40 text-primary hover:bg-primary/10">
            <Link to="/projects">
              Explore all my work <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
};

/** 5. AI training & consulting promotion */
export const AiPromo = () => {
  const ai = SERVICE_DIVISIONS.find((d) => d.icon === 'ai');
  return (
    <section className="py-16 sm:py-24 border-t border-border">
      <div className="container mx-auto px-4 sm:px-6 max-w-5xl">
        <div className="rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card p-6 sm:p-12 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <Eyebrow>AI Training & Consulting</Eyebrow>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-heading font-bold text-foreground">
              Work Smarter. Create Better. Achieve More with AI.
            </h2>
            <p className="text-muted-foreground mt-4">
              Private AI tuition for individuals, and hands-on AI training and workflow consulting for teams and
              businesses in Ghana and abroad.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-8">
              <Button asChild>
                <Link to="/booking">
                  <Sparkles className="w-4 h-4 mr-2" aria-hidden="true" />
                  Book an AI session
                </Link>
              </Button>
              <Button asChild variant="outline" className="border-primary/40 text-primary hover:bg-primary/10">
                <Link to="/services#ai-training-consulting">See what's covered</Link>
              </Button>
            </div>
          </div>
          <ul className="grid gap-3">
            {ai?.groups.map((g) => (
              <li key={g.title} className="rounded-xl border border-border bg-background/60 p-4">
                <p className="font-semibold text-foreground">{g.title}</p>
                <p className="text-sm text-muted-foreground mt-1">{g.items.slice(0, 3).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

/** 6. Creative works showcase (latest gallery photos) */
export const CreativeShowcase = () => {
  const [items, setItems] = useState<{ id: string; title: string | null; image_url: string | null; webp_url: string | null }[]>([]);
  useEffect(() => {
    supabase
      .from('gallery')
      .select('id, title, image_url, webp_url')
      .eq('is_active', true)
      .order('sort_order')
      .limit(6)
      .then(({ data }) => setItems((data || []).filter((g) => g.image_url || g.webp_url)));
  }, []);

  if (!items.length) return null;
  return (
    <section className="py-16 sm:py-24 border-t border-border">
      <div className="container mx-auto px-4 sm:px-6">
        <SectionHead
          eyebrow="Creative Works"
          title="Making, building and teaching"
          intro="Designs, prototypes, workshops and experiments from my studio and classrooms."
        />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {items.map((g) => (
            <Link key={g.id} to="/gallery" className="block aspect-square overflow-hidden rounded-xl bg-secondary group">
              <img
                src={g.webp_url || g.image_url || ''}
                alt={g.title || 'Creative work by Justice Ansah'}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </Link>
          ))}
        </div>
        <div className="text-center mt-10">
          <Button asChild variant="outline" className="border-primary/40 text-primary hover:bg-primary/10">
            <Link to="/gallery">
              View the gallery <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
};

/** 9. Latest insights */
export const LatestInsights = () => {
  const [posts, setPosts] = useState<
    { id: string; title: string; slug: string; excerpt: string | null; published_at: string | null; featured_video_url: string | null }[]
  >([]);
  useEffect(() => {
    supabase
      .from('blog_posts')
      .select('id, title, slug, excerpt, published_at, featured_video_url')
      .eq('is_published', true)
      .order('published_at', { ascending: false })
      .limit(3)
      .then(({ data }) => setPosts(data || []));
  }, []);

  if (!posts.length) return null;
  return (
    <section className="py-16 sm:py-24 border-t border-border">
      <div className="container mx-auto px-4 sm:px-6">
        <SectionHead eyebrow="Insights" title="Latest articles and videos" />
        <div className="grid md:grid-cols-3 gap-5">
          {posts.map((p) => (
            <Link
              key={p.id}
              to={p.featured_video_url ? `/watch/${p.slug}` : `/blog/${p.slug}`}
              className="glass-card glow-border-hover p-6 flex flex-col"
            >
              <p className="text-xs text-muted-foreground">
                {p.featured_video_url ? 'Video' : 'Article'}
                {p.published_at && ` · ${new Date(p.published_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`}
              </p>
              <h3 className="font-heading font-bold text-foreground mt-2">{p.title}</h3>
              {p.excerpt && <p className="text-sm text-muted-foreground mt-2 line-clamp-3 flex-1">{p.excerpt}</p>}
            </Link>
          ))}
        </div>
        <div className="text-center mt-10">
          <Button asChild variant="outline" className="border-primary/40 text-primary hover:bg-primary/10">
            <Link to="/blog">
              All insights <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
};
