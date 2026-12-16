const CACHE_VERSION = 'phyzix-cache-v2';
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const PRECACHE_REL_PATHS = [
  '',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'data/manifest.json',
  'data/starter-pyqs.json',
];

function resolveInScope(relPath) {
  return new URL(relPath, self.registration.scope).href;
}

function getScopeRelativePath(requestUrl) {
  const scopeUrl = new URL(self.registration.scope);
  if (requestUrl.origin !== scopeUrl.origin) {
    return null;
  }
  const basePath = scopeUrl.pathname.endsWith('/')
    ? scopeUrl.pathname
    : `${scopeUrl.pathname}/`;
  if (!requestUrl.pathname.startsWith(basePath)) {
    return null;
  }
  return requestUrl.pathname.slice(basePath.length);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then(async (cache) => {
        const urls = PRECACHE_REL_PATHS.map((rel) => resolveInScope(rel));
        await Promise.allSettled(
          urls.map(async (url) => {
            try {
              const response = await fetch(url, { cache: 'no-cache' });
              if (response.ok) {
                await cache.put(url, response);
              }
            } catch {
              // Offline during install or optional pack absent
            }
          }),
        );
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const keepCaches = new Set([APP_SHELL_CACHE, ASSET_CACHE, DATA_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !keepCaches.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    if (fallbackUrl) {
      const shellCache = await caches.open(APP_SHELL_CACHE);
      const fallback = await shellCache.match(fallbackUrl);
      if (fallback) {
        return fallback;
      }
    }
    throw new Error('Offline and no cached response available.');
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok) {
    cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Never intercept Gemini API or any third-party external host
  if (url.hostname === 'generativelanguage.googleapis.com') {
    return;
  }

  const relPath = getScopeRelativePath(url);
  if (relPath === null) {
    return;
  }

  // Network-first for HTML navigation and root index.html
  if (
    request.mode === 'navigate' ||
    relPath === '' ||
    relPath === 'index.html'
  ) {
    event.respondWith(
      networkFirst(request, APP_SHELL_CACHE, resolveInScope('index.html')),
    );
    return;
  }

  // Network-first for JSON data packs & manifest
  if (
    (relPath.startsWith('data/') && relPath.endsWith('.json')) ||
    relPath === 'manifest.webmanifest'
  ) {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }

  // Cache-first for hashed JS/CSS chunks, KaTeX fonts, and PWA icons
  if (
    relPath.startsWith('assets/') ||
    relPath.startsWith('icons/') ||
    /\.(woff2?|ttf|m?js|css|png|svg)$/i.test(relPath)
  ) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
  }
});
