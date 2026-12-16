import SEO from '@/components/SEO';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Check, Calendar, ArrowRight } from 'lucide-react';
import { BRAND, SERVICE_DIVISIONS } from '@/data/services';
import { divisionIcon } from '@/lib/divisionIcon';

// Which booking service each division's "Book a consultation" button preselects.
const BOOKING_SERVICE_FOR: Record<string, string> = {
  'creative-innovation': 'Creative Product Consultation',
  'technology-engineering': 'Technology Project Consultation',
  'ai-training-consulting': 'AI Business Consultation',
  'stem-education': 'STEM Training Consultation',
};

const Services = () => {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Services by Justice Ansah',
    itemListElement: SERVICE_DIVISIONS.map((d, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Service',
        name: d.title,
        description: d.summary,
        provider: { '@id': 'https://justiceansah.com/#person' },
        areaServed: ['Ghana', 'Worldwide'],
      },
    })),
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Services"
        description="Creative product development, technology and engineering, AI training and consulting, and STEM education services by Justice Ansah, for clients in Ghana and worldwide."
        url="/services"
        jsonLd={jsonLd}
      />
      <Navigation />

      <section className="pt-28 pb-12 sm:pt-32 sm:pb-16">
        <div className="container mx-auto px-4 sm:px-6 max-w-4xl text-center animate-fade-up">
          <p className="text-primary text-sm font-medium tracking-widest uppercase mb-3">Work With Me</p>
          <h1 className="section-heading text-center text-3xl sm:text-4xl lg:text-5xl mb-5">Services</h1>
          <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto">{BRAND.positioning}</p>

          {/* Jump links */}
          <nav aria-label="Service divisions" className="flex flex-wrap justify-center gap-2 mt-8">
            {SERVICE_DIVISIONS.map((d) => (
              <a
                key={d.id}
                href={`#${d.id}`}
                className="px-4 py-2 text-sm font-medium rounded-full border border-border text-muted-foreground hover:text-primary hover:border-primary/60 transition-colors"
              >
                {d.title}
              </a>
            ))}
          </nav>
        </div>
      </section>

      <div className="container mx-auto px-4 sm:px-6 max-w-5xl pb-16 sm:pb-24 space-y-8 sm:space-y-10">
        {SERVICE_DIVISIONS.map((d) => {
          const Icon = divisionIcon(d.icon);
          return (
            <section
              key={d.id}
              id={d.id}
              aria-labelledby={`${d.id}-title`}
              className="scroll-mt-28 rounded-2xl border border-border bg-card/60 p-6 sm:p-10"
            >
              <div className="flex items-start gap-4 mb-6">
                <div className="shrink-0 w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Icon className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary mb-1">Division {d.letter}</p>
                  <h2 id={`${d.id}-title`} className="text-xl sm:text-2xl font-heading font-bold text-foreground">
                    {d.title}
                  </h2>
                  <p className="text-muted-foreground mt-1">{d.summary}</p>
                </div>
              </div>

              <div className={`grid gap-8 ${d.groups.length > 1 ? 'md:grid-cols-3' : ''}`}>
                {d.groups.map((g, gi) => (
                  <div key={gi}>
                    {g.title && <h3 className="font-semibold text-foreground mb-3">{g.title}</h3>}
                    <ul className={`grid gap-x-8 gap-y-2.5 ${d.groups.length > 1 ? '' : 'sm:grid-cols-2'}`}>
                      {g.items.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-sm sm:text-base text-muted-foreground">
                          <Check className="w-4 h-4 mt-1 shrink-0 text-primary" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Button asChild>
                  <Link to={`/booking?service=${encodeURIComponent(BOOKING_SERVICE_FOR[d.id] || 'General Consultation')}`}>
                    <Calendar className="w-4 h-4 mr-2" aria-hidden="true" />
                    Book a consultation
                  </Link>
                </Button>
                <Button asChild variant="outline" className="border-primary/40 text-primary hover:bg-primary/10">
                  <Link to="/projects">
                    See related work
                    <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </section>
          );
        })}

        <section className="rounded-2xl border border-primary/30 bg-primary/5 p-6 sm:p-10 text-center">
          <h2 className="text-xl sm:text-2xl font-heading font-bold text-foreground">Not sure which service fits?</h2>
          <p className="text-muted-foreground mt-2 max-w-xl mx-auto">
            Tell me about your idea or problem in a short call, and I'll suggest the best way to approach it. Prices are
            quoted per project, in GHS or USD.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link to="/booking">
              <Calendar className="w-4 h-4 mr-2" aria-hidden="true" />
              Book a consultation
            </Link>
          </Button>
        </section>
      </div>

      <Footer />
    </div>
  );
};

export default Services;
