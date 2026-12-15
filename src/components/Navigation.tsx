import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  Sun,
  Moon,
  Home,
  User,
  FileText,
  Briefcase,
  BookOpen,
  Image as ImageIcon,
  Award,
  Calendar,
  MessageSquare,
  Layers,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { motion, AnimatePresence } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';

interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the desktop bar; everything is always shown in the mobile menu. */
  primary?: boolean;
}

const Navigation = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const lastLinkRef = useRef<HTMLAnchorElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const { theme, setTheme } = useTheme();

  const isActive = (path: string) => location.pathname === path;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close menu on route change
  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (isMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isMenuOpen]);

  // Close the mobile menu with Escape and move focus to the toggle
  useEffect(() => {
    if (!isMenuOpen) return;
    const timer = setTimeout(() => firstLinkRef.current?.focus(), 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(timer);
    };
  }, [isMenuOpen]);

  const navItems: NavItem[] = [
    { path: '/', label: 'Home', icon: Home, primary: true },
    { path: '/about', label: 'About', icon: User, primary: true },
    { path: '/services', label: 'Services', icon: Layers, primary: true },
    { path: '/projects', label: 'Portfolio', icon: Briefcase, primary: true },
    { path: '/blog', label: 'Insights', icon: BookOpen, primary: true },
    { path: '/gallery', label: 'Gallery', icon: ImageIcon, primary: true },
    { path: '/resume', label: 'Resume', icon: FileText },
    { path: '/certificates', label: 'Certificates', icon: Award },
    { path: '/wall', label: 'Wall', icon: MessageSquare },
    { path: '/booking', label: 'Book a Call', icon: Calendar },
  ];

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>, index: number) => {
    if (e.key !== 'Tab') return;
    if (!e.shiftKey && index === navItems.length - 1) {
      e.preventDefault();
      closeButtonRef.current?.focus();
    }
    if (e.shiftKey && index === 0) {
      e.preventDefault();
      closeButtonRef.current?.focus();
    }
  };

  const handleCloseKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    if (e.shiftKey) {
      lastLinkRef.current?.focus();
    } else {
      firstLinkRef.current?.focus();
    }
  };

  return (
    <>
      <motion.nav
        aria-label="Main navigation"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isScrolled
            ? 'bg-background/95 backdrop-blur-md shadow-soft border-b border-border'
            : 'bg-background/40 backdrop-blur-sm sm:bg-transparent'
        }`}>

        {/* Glow accent line on scroll */}
        {isScrolled && (
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
        )}

        <div className="container mx-auto px-4 sm:px-6">
          <div className="flex h-[var(--navigation-height)] items-center justify-between gap-2">
            {/* Logo / Monogram */}
            <Link
              to="/"
              className="flex items-center gap-2 group shrink-0"
              aria-label="Home"
            >
              <img src="/logo-128.png" alt="Justice Ansah – Official Logo" width={64} height={64} className="h-10 w-10 md:h-14 md:w-14 object-contain" fetchPriority="high" />
              <span className="font-heading text-lg sm:text-xl font-extrabold tracking-tight text-foreground group-hover:text-primary transition-colors">
                Justice Ansah
              </span>
            </Link>

            {/* Desktop Navigation Links */}
            <div className="hidden xl:flex items-center space-x-2">
              {navItems.filter((item) => item.primary).map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  aria-current={isActive(item.path) ? 'page' : undefined}
                  className={`relative text-sm font-medium transition-all duration-300 px-3 py-2 rounded-md group ${
                    isActive(item.path)
                      ? 'text-primary'
                      : 'text-foreground hover:text-primary'
                  }`}
                >
                  {item.label}
                  {/* Animated underline indicator */}
                  <span className={`absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 rounded-full bg-primary transition-all duration-300 ${
                    isActive(item.path) ? 'w-4/5 opacity-100' : 'w-0 opacity-0 group-hover:w-3/5 group-hover:opacity-60'
                  }`} />
                </Link>
              ))}
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={`inline-flex items-center gap-1 text-sm font-medium px-3 py-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    navItems.some((i) => !i.primary && i.path !== '/booking' && isActive(i.path)) ? 'text-primary' : 'text-foreground hover:text-primary'
                  }`}
                >
                  More <ChevronDown className="w-4 h-4" aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {navItems
                    .filter((i) => !i.primary && i.path !== '/booking')
                    .map((i) => (
                      <DropdownMenuItem key={i.path} asChild>
                        <Link to={i.path} className="gap-2 cursor-pointer">
                          <i.icon className="w-4 h-4" aria-hidden="true" /> {i.label}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {/* Book CTA + Theme toggle + Mobile Menu */}
            <div className="flex items-center gap-2">
              <Link
                to="/booking"
                className="hidden xl:inline-flex items-center gap-2 h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Calendar className="w-4 h-4" aria-hidden="true" /> Book a Call
              </Link>
              <button
                type="button"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-3 min-w-[48px] min-h-[48px] flex items-center justify-center rounded-lg text-foreground hover:text-primary hover:bg-primary/10 active:bg-primary/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              >
                {theme === 'dark' ? <Sun className="w-5 h-5" aria-hidden="true" /> : <Moon className="w-5 h-5" aria-hidden="true" />}
              </button>

              <button
                type="button"
                ref={menuButtonRef}
                className="xl:hidden p-3 min-w-[48px] min-h-[48px] flex items-center justify-center rounded-lg text-foreground hover:text-primary hover:bg-primary/10 active:bg-primary/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={isMenuOpen}
                aria-controls="mobile-menu"
              >
                {isMenuOpen ? (
                  <X className="w-6 h-6 transition-transform duration-200 rotate-0" aria-hidden="true" />
                ) : (
                  <Menu className="w-6 h-6" aria-hidden="true" />
                )}
              </button>

            </div>
          </div>
        </div>
      </motion.nav>

      {/* Mobile Menu — modern bottom-sheet drawer (sibling of nav to avoid fixed-position ancestor transform issues) */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              key="mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              aria-hidden="true"
              className="xl:hidden fixed inset-0 z-40 bg-background/60 backdrop-blur-sm"
              onClick={() => setIsMenuOpen(false)}
            />

            {/* Bottom sheet */}
            <motion.div
              key="mobile-menu"
              id="mobile-menu"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="xl:hidden fixed inset-x-0 bottom-0 z-50 max-h-[calc(100dvh-var(--navigation-height)-env(safe-area-inset-top)-1rem)] overflow-y-auto overscroll-contain bg-background/98 backdrop-blur-xl rounded-t-[2rem] border-t border-border shadow-[0_-8px_32px_-8px_hsl(var(--foreground)/0.12)]"
              style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
              {/* Drag handle affordance */}
              <div className="w-full pt-3 pb-1 flex justify-center" aria-hidden="true">
                <div className="w-10 h-1.5 rounded-full bg-muted-foreground/25" />
              </div>

              {/* Sheet header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-border/50">
                <span className="font-heading font-bold text-lg text-foreground">
                  Menu
                </span>
                <button
                  type="button"
                  ref={closeButtonRef}
                  onClick={() => {
                    setIsMenuOpen(false);
                    menuButtonRef.current?.focus();
                  }}
                  onKeyDown={handleCloseKeyDown}
                  className="p-2 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Navigation grid */}
              <nav aria-label="Mobile pages" className="p-5">
                <div className="grid grid-cols-3 gap-3">
                  {navItems.map((item, index) => {
                    const Icon = item.icon;
                    const active = isActive(item.path);
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        ref={(el) => {
                          if (index === 0) firstLinkRef.current = el;
                          if (index === navItems.length - 1) lastLinkRef.current = el;
                        }}
                        aria-current={active ? 'page' : undefined}
                        onKeyDown={(e) => handleGridKeyDown(e, index)}
                        className={`flex flex-col items-center justify-center gap-2 p-3 rounded-2xl min-h-[88px] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active
                            ? 'bg-primary text-primary-foreground shadow-glow'
                            : 'bg-muted/50 text-muted-foreground hover:bg-primary/10 hover:text-primary'
                        }`}
                      >
                        <Icon className="w-6 h-6" aria-hidden="true" />
                        <span className="text-xs font-semibold leading-tight text-center">
                          {item.label}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default Navigation;
