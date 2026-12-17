import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { usePageTracking } from "./hooks/usePageTracking";
import { usePrefetchRoutes } from "./hooks/usePrefetchRoutes";
import PageTransition from "./components/PageTransition";
import PullToRefresh from "./components/PullToRefresh";
import OfflineFallback from "./components/OfflineFallback";
import IdleMount from "./components/IdleMount";

// Defer non-critical floating widgets so they don't block first paint.
import Navigation from "./components/Navigation";
const AIChatbot = lazy(() => import("./components/AIChatbot"));

// Eagerly load the home page for fastest initial render
import Home from "./pages/Home";

// Lazy load all other routes for code splitting
const About = lazy(() => import("./pages/About"));
const Resume = lazy(() => import("./pages/Resume"));
const Projects = lazy(() => import("./pages/Projects"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const Watch = lazy(() => import("./pages/Watch"));

const Gallery = lazy(() => import("./pages/Gallery"));
const Certificates = lazy(() => import("./pages/Certificates"));
const Wall = lazy(() => import("./pages/Wall"));
const Admin = lazy(() => import("./pages/Admin"));
const Auth = lazy(() => import("./pages/Auth"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Booking = lazy(() => import("./pages/Booking"));
const Services = lazy(() => import("./pages/Services"));
const SubmitRecommendation = lazy(() => import("./pages/SubmitRecommendation"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const PageTracker = () => {
  usePageTracking();
  usePrefetchRoutes();
  return null;
};

// Shown only while a page's code is still downloading: a slim brand-coloured
// bar along the top, with the page area kept in place (no blank flash, no spinner).
const PageLoader = () => (
  <div className="min-h-screen" aria-busy="true" aria-label="Loading page">
    <Navigation />
    <div className="page-progress" role="progressbar" aria-label="Loading" />
  </div>
);

// Download the other pages quietly once the current one is idle, so moving
// between pages is instant. Skipped on data-saver or very slow connections.
const PAGE_CHUNKS = [
  () => import("./pages/About"),
  () => import("./pages/Services"),
  () => import("./pages/Projects"),
  () => import("./pages/Booking"),
  () => import("./pages/Blog"),
  () => import("./pages/Gallery"),
  () => import("./pages/Certificates"),
  () => import("./pages/Resume"),
  () => import("./pages/ProjectDetail"),
  () => import("./pages/BlogPost"),
  () => import("./pages/Wall"),
];
function preloadPages() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType || "")) return;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  const idle = (cb: () => void) => (w.requestIdleCallback ? w.requestIdleCallback(cb, { timeout: 4000 }) : window.setTimeout(cb, 2500));
  let i = 0;
  const next = () => {
    if (i >= PAGE_CHUNKS.length) return;
    PAGE_CHUNKS[i++]().catch(() => {}).finally(() => idle(next));
  };
  window.setTimeout(() => idle(next), 2500);
}
if (typeof window !== "undefined") {
  if (document.readyState === "complete") preloadPages();
  else window.addEventListener("load", preloadPages, { once: true });
}

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Suspense fallback={<PageLoader />} key={location.pathname}>
        <Routes location={location}>
          <Route path="/" element={<PageTransition><Home /></PageTransition>} />
          <Route path="/about" element={<PageTransition><About /></PageTransition>} />
          <Route path="/services" element={<PageTransition><Services /></PageTransition>} />
          <Route path="/resume" element={<PageTransition><Resume /></PageTransition>} />
          <Route path="/projects" element={<PageTransition><Projects /></PageTransition>} />
          <Route path="/projects/:slug" element={<PageTransition><ProjectDetail /></PageTransition>} />
          <Route path="/blog" element={<PageTransition><Blog /></PageTransition>} />
          <Route path="/blog/:slug" element={<PageTransition><BlogPost /></PageTransition>} />
          <Route path="/vlogs" element={<PageTransition><Blog /></PageTransition>} />
          <Route path="/vlogs/:slug" element={<PageTransition><BlogPost /></PageTransition>} />
          <Route path="/watch/:slug" element={<Watch />} />
          <Route path="/gallery" element={<PageTransition><Gallery /></PageTransition>} />
          <Route path="/certificates" element={<PageTransition><Certificates /></PageTransition>} />
          <Route path="/wall" element={<PageTransition><Wall /></PageTransition>} />
          <Route path="/auth" element={<PageTransition><Auth /></PageTransition>} />
          <Route path="/booking" element={<PageTransition><Booking /></PageTransition>} />
          <Route path="/recommend/:token" element={<PageTransition><SubmitRecommendation /></PageTransition>} />
          <Route path="/reset-password" element={<PageTransition><ResetPassword /></PageTransition>} />
          <Route path="/kyema" element={<PageTransition><Admin /></PageTransition>} />
          <Route path="*" element={<PageTransition><NotFound /></PageTransition>} />
        </Routes>
      </Suspense>
    </AnimatePresence>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <OfflineFallback />
      <BrowserRouter>
        <PageTracker />
        <PullToRefresh>
          <AnimatedRoutes />
        </PullToRefresh>
        <IdleMount>
          <Suspense fallback={null}>
            <AIChatbot />
          </Suspense>
        </IdleMount>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
