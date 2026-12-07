const CACHE = 'birthday-app-v1.0.0';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/lunar.js',
  './js/storage.js',
  './js/ics.js',
  './js/notifications.js',
  './js/templates.js',
  './js/version.js',
  './manifest.webmanifest',
  './icon.svg'
];

function isSameOrigin(request) {
  try {
    return new URL(request.url).origin === self.location.origin;
  } catch {
    return false;
  }
}

function isAppCodeRequest(request) {
  try {
    const { pathname } = new URL(request.url);
    return (
      pathname.endsWith('/sw.js') ||
      pathname.endsWith('sw.js') ||
      pathname.endsWith('/index.html') ||
      pathname.endsWith('index.html') ||
      pathname.endsWith('/') ||
      pathname.includes('/js/') ||
      pathname.includes('/css/')
    );
  } catch {
    return false;
  }
}

async function networkFirstAppCode(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response && response.status === 200) {
      await cache.put(request, response.clone());
      return response;
    }
    const cached = await cache.match(request, { ignoreSearch: true });
    return cached || response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    return Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  const fetchPromise = fetch(request)
    .then((response) => {
      if (response && response.status === 200 && isSameOrigin(request)) {
        const clone = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, clone));
      }
      return response;
    })
    .catch(() => cached);

  return cached || fetchPromise;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.allSettled(
        PRECACHE_ASSETS.map((asset) => cache.add(asset).catch(() => {}))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (!isSameOrigin(event.request)) return;

  if (isAppCodeRequest(event.request)) {
    event.respondWith(networkFirstAppCode(event.request));
    return;
  }

  event.respondWith(cacheFirst(event.request));
});
