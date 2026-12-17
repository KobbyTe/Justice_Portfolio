// Fades out the branded loading screen in index.html once the first page has
// rendered. Safe to call many times.
let done = false;

export function hideSplash() {
  if (done || typeof document === 'undefined') return;
  done = true;
  const el = document.getElementById('splash');
  if (!el) return;
  // Wait one frame so the page has painted underneath before fading.
  requestAnimationFrame(() => {
    el.classList.add('is-hidden');
    window.setTimeout(() => el.remove(), 600);
  });
}
