export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  // Only register in production builds (skip unit tests / dev HMR)
  if (import.meta.env.DEV || import.meta.env.MODE === 'test') {
    return;
  }

  window.addEventListener('load', () => {
    const swUrl = new URL('./sw.js', window.location.href).href;
    navigator.serviceWorker
      .register(swUrl, { scope: './' })
      .catch((error) => {
        console.warn('[Phyzix PWA] Service worker registration skipped:', error);
      });
  });
}
