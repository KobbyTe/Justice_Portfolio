import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { ThemeProvider } from 'next-themes'
import { MotionConfig } from 'framer-motion'
import App from './App.tsx'
import './index.css'
import { hideSplash } from './lib/splash'

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      {/* reducedMotion="user" honors the OS-level prefers-reduced-motion. */}
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </ThemeProvider>
  </HelmetProvider>
);

// Never leave the loading screen up if something goes wrong while loading.
window.setTimeout(hideSplash, 8000);
