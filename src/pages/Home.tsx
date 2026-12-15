import SEO from '@/components/SEO';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import heroWorkspace2 from '@/assets/hero-workspace-2.jpg';
import heroWorkspace3 from '@/assets/hero-workspace-3.jpg';
import heroWorkspace4 from '@/assets/hero-workspace-4.jpg';
import { Github, Linkedin, Twitter, Instagram, ArrowDown, ArrowRight, ExternalLink, Calendar, Briefcase, User, Layers, BookOpen, Image, Award, FileText, MessageSquare } from 'lucide-react';
import { BRAND } from '@/data/services';
import { Link } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

const ROLES = ['Creative Technologist', 'Innovation Specialist', 'AI Trainer & Consultant', 'Robotics & IoT Engineer', 'STEM Educator'];

const PAGE_LINKS = [
  { path: '/about', label: 'About', icon: User },
  { path: '/services', label: 'Services', icon: Layers },
  { path: '/projects', label: 'Portfolio', icon: Briefcase },
  { path: '/blog', label: 'Insights', icon: BookOpen },
  { path: '/gallery', label: 'Gallery', icon: Image },
  { path: '/certificates', label: 'Certificates', icon: Award },
  { path: '/resume', label: 'Resume', icon: FileText },
  { path: '/wall', label: 'Wall', icon: MessageSquare },
  { path: '/booking', label: 'Book a Call', icon: Calendar },
];

const Home = () => {
  // Use the preloaded /hero-lcp.jpg as the FIRST hero image — it matches the
  // <link rel="preload"> in index.html, so it paints instantly.
  const fallbackImages = ['/hero-lcp.jpg', heroWorkspace2, heroWorkspace3, heroWorkspace4];
  const [heroImages, setHeroImages] = useState(fallbackImages);
  const [socialLinks, setSocialLinks] = useState([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // Typewriter state
  const [roleIndex, setRoleIndex] = useState(0);
  const [displayed, setDisplayed] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const typeRef = useRef<ReturnType<typeof setTimeout>>();

  // Scroll-reveal
  const heroRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Defer non-critical data fetching until the browser is idle so it doesn't
    // compete with hero image decode / first paint.
    const run = () => {
      supabase.from('hero_images').select('*').eq('is_active', true).then(({ data }) => {
        if (data && data.length > 0) setHeroImages(data.map((img: any) => img.image_url));
      });
      supabase.from('social_links').select('*').eq('is_active', true).order('sort_order').then(({ data }) => {
        setSocialLinks(data || []);
      });
    };

    const w = window as any;
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(run, 200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Start on the preloaded LCP image; rotation begins after first paint.
    setCurrentImageIndex(0);
    const interval = setInterval(() => {
      setCurrentImageIndex((prev) => (prev + 1) % heroImages.length);
    }, 10000);
    return () => clearInterval(interval);
  }, [heroImages.length]);

  // Typewriter effect
  useEffect(() => {
    const currentRole = ROLES[roleIndex];
    const typingSpeed = isDeleting ? 50 : 90;
    const pauseDelay = isDeleting ? 0 : 1800;

    if (!isDeleting && displayed === currentRole) {
      typeRef.current = setTimeout(() => setIsDeleting(true), pauseDelay);
      return;
    }
    if (isDeleting && displayed === '') {
      setIsDeleting(false);
      setRoleIndex((prev) => (prev + 1) % ROLES.length);
      return;
    }

    typeRef.current = setTimeout(() => {
      setDisplayed(isDeleting
        ? currentRole.slice(0, displayed.length - 1)
        : currentRole.slice(0, displayed.length + 1)
      );
    }, typingSpeed);

    return () => clearTimeout(typeRef.current);
  }, [displayed, isDeleting, roleIndex]);

  const getIcon = (platform: string) => {
    switch (platform.toLowerCase()) {
      case 'github': return <Github className="w-5 h-5" />;
      case 'linkedin': return <Linkedin className="w-5 h-5" />;
      case 'twitter': return <Twitter className="w-5 h-5" />;
      case 'instagram': return <Instagram className="w-5 h-5" />;
      default: return <ExternalLink className="w-5 h-5" />;
    }
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <SEO fullTitle="Justice Ansah | Creative Technologist & Innovation Specialist" url="/" />
      <Navigation />

      <main>

      {/* Full-screen Hero Section */}
      <section className="relative min-h-[calc(100svh-2rem)] flex items-center pt-[calc(var(--navigation-height)+env(safe-area-inset-top)+1.5rem)] pb-20">
        {/* Background Image */}
        <div className="absolute inset-0 z-0">
          {heroImages.map((img, idx) => {
            const isNear = idx === currentImageIndex || idx === (currentImageIndex + 1) % heroImages.length || idx === (currentImageIndex - 1 + heroImages.length) % heroImages.length;
            if (!isNear) return null;
            return (
              <img
                key={idx}
                src={img}
                alt="Developer workspace"
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 will-change-[opacity] ${
                  idx === currentImageIndex ? 'opacity-100' : 'opacity-0'
                }`}
                loading={idx === 0 ? 'eager' : 'lazy'}
                {...(idx === 0 ? { fetchpriority: 'high' } : {})}
                decoding="async"
                style={{
                  maskImage: 'radial-gradient(ellipse at center, rgba(0,0,0,1) 60%, rgba(0,0,0,0.8) 80%, rgba(0,0,0,0.3) 100%)',
                  WebkitMaskImage: 'radial-gradient(ellipse at center, rgba(0,0,0,1) 60%, rgba(0,0,0,0.8) 80%, rgba(0,0,0,0.3) 100%)'
                }}
              />
            );
          })}
          {/* Stronger overlay on mobile for text readability */}
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/95 to-background/60 sm:from-background sm:via-background/90 sm:to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent sm:from-background/60" />
          {/* Animated radial glow — smaller on mobile */}
          <div className="absolute top-1/4 left-1/4 w-48 h-48 sm:w-96 sm:h-96 rounded-full bg-primary/5 blur-3xl animate-float pointer-events-none" />
        </div>

        {/* Content */}
        <div ref={heroRef} className="container mx-auto px-4 sm:px-6 relative z-10">
          <div className="max-w-2xl">
            <div className="space-y-5 sm:space-y-8 animate-fade-up">
              <div className="space-y-3 sm:space-y-4">
                <p className="text-primary font-medium text-sm sm:text-base tracking-widest uppercase">
                  Justice Ansah · {BRAND.shortTitle}
                </p>
                <h1 className="hero-text text-[2.25rem] leading-[1.1] sm:text-5xl md:text-6xl">
                  Ideas. Creativity. <span className="font-black">Technology. Innovation.</span>
                </h1>
                {/* Typewriter */}
                <div className="text-lg sm:text-2xl md:text-3xl font-heading font-semibold h-8 sm:h-10 flex items-center">
                  <span className="text-primary typewriter-cursor">{displayed}</span>
                </div>
                <p className="hero-subtitle text-sm sm:text-base md:text-lg max-w-xl">
                  I am <strong className="text-foreground">Justice Ansah</strong>, a multidisciplinary creative
                  technologist and innovation specialist helping individuals, businesses and institutions turn ideas
                  into practical solutions.
                </p>
                <p className="hero-subtitle text-sm sm:text-base max-w-xl hidden sm:block">
                  From technology development and creative product innovation to AI productivity training and STEM
                  education, I bring creativity and technical thinking together to make things happen.
                </p>
              </div>

              {/* CTA Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Button asChild size="lg" className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-glow transition-all duration-300 hover:shadow-[0_0_28px_hsl(var(--primary)/0.5)] h-12 sm:h-11">
                  <Link to="/projects">
                    <ExternalLink className="w-4 h-4 mr-2" aria-hidden="true" />
                    Explore My Work
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full sm:w-auto border-primary/40 text-primary hover:bg-primary/10 hover:border-primary font-semibold transition-all duration-300 h-12 sm:h-11">
                  <Link to="/services">
                    <Briefcase className="w-4 h-4 mr-2" aria-hidden="true" />
                    Work With Me
                  </Link>
                </Button>
                <Button asChild size="lg" variant="ghost" className="w-full sm:w-auto text-foreground hover:text-primary hover:bg-primary/10 font-semibold h-12 sm:h-11">
                  <Link to="/booking">
                    <Calendar className="w-4 h-4 mr-2" aria-hidden="true" />
                    Book a Consultation
                  </Link>
                </Button>
              </div>

              {/* Social Links */}
              <div className="flex items-center space-x-2 sm:space-x-3 pt-2">
                {socialLinks.map((link: any) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.platform}
                    className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all duration-200"
                  >
                    {getIcon(link.platform)}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Image indicator dots */}
        <div className="absolute bottom-4 sm:bottom-8 left-1/2 -translate-x-1/2 flex gap-1.5 sm:gap-2 z-10 max-w-[80vw] overflow-hidden">
          {heroImages.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentImageIndex(idx)}
              aria-label={`Go to image ${idx + 1}`}
              className={`rounded-full transition-all duration-300 min-w-[10px] min-h-[10px] ${
                idx === currentImageIndex
                  ? 'w-5 sm:w-6 h-2.5 sm:h-2 bg-primary'
                  : 'w-2.5 sm:w-2 h-2.5 sm:h-2 bg-muted-foreground/40 hover:bg-muted-foreground/70'
              }`}
            />
          ))}
        </div>

        {/* Scroll indicator - hide on mobile */}
        <div className="absolute bottom-8 right-8 hidden sm:flex flex-col items-center gap-2 z-10 text-muted-foreground/60">
          <span className="text-xs tracking-widest uppercase rotate-90 origin-center mb-2">Scroll</span>
          <ArrowDown className="w-4 h-4 animate-bounce-y" />
        </div>
      </section>

      <section aria-labelledby="explore-pages-title" className="py-12 sm:py-16 border-t border-border">
        <div className="container mx-auto px-4 sm:px-6 max-w-5xl">
          <h2 id="explore-pages-title" className="section-heading text-center">Explore the website</h2>
          <nav aria-label="Explore pages" className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {PAGE_LINKS.map(({ path, label, icon: Icon }) => (
              <Link key={path} to={path} className="group glass-card glow-border-hover flex items-center gap-3 p-4 sm:p-5 min-h-[64px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Icon className="w-5 h-5 shrink-0 text-primary" aria-hidden="true" />
                <span className="font-heading font-semibold text-sm sm:text-base">{label}</span>
                <ArrowRight className="hidden sm:block w-4 h-4 ml-auto shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </div>
      </section>
      </main>
      <Footer />
    </div>
  );
};

export default Home;
