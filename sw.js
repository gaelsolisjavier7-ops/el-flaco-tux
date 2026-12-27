/**
 * EL FLACO TUX - Service Worker
 * ---------------------------------------------------------------
 * Cachea el shell de la app (HTML, CSS, JS y fuentes WOFF2) para
 * arranque rápido y resiliencia offline.
 *
 * Nunca intercepta llamadas a Firebase, Google Auth ni WhatsApp.
 */

const CACHE_VERSION = 'v17';
const CACHE_NAME = `flaco-tux-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  './',
  './index.html',
  './css/estilo.css',
  './css/404.css',
  './js/catalogo.js',
  './js/app.js',
  './js/acceso.js',
  './assets/fonts/anton.woff2',
  './assets/fonts/dm400.woff2',
  './assets/fonts/dm700.woff2',
  './manifest.json',
  './assets/images/el_flaco_tux_logo.png',
  './assets/icons/tux-192.png',
  './assets/icons/tux-512.png'
];

const BYPASS_HOSTS = [
  'googleapis.com',
  'gstatic.com',
  'firebaseapp.com',
  'accounts.google.com',
  'google.com',
  'recaptcha.net',
  'wa.me'
];

// ---------- INSTALL: precache limpio sin interrumpir sesiones en curso ----------
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      try {
        await cache.add(new Request(url, { cache: 'reload' }));
      } catch (error) {
        console.warn('[SW] No se pudo precachear:', url, error);
      }
    }));
    await self.skipWaiting();
  })());
});

// ---------- ACTIVATE: limpia cachés de versiones anteriores ----------
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

// ---------- FETCH ----------
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Dejar pasar directo a red cualquier origen externo, las rutas /api/, Firebase Auth
  // y el módulo privado de control operativo (siempre fresco, sin caché SW).
  if (url.origin !== self.location.origin) return;
  if (BYPASS_HOSTS.some((h) => url.hostname.endsWith(h))) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/__/auth/') || url.pathname.startsWith('/__/firebase/')) return;
  if (
    url.pathname === '/control.html' ||
    url.pathname === '/css/control.css' ||
    url.pathname === '/js/control.js' ||
    url.pathname === '/js/control-db.js' ||
    url.pathname === '/js/control-data.js'
  ) return;

  // 1. Navegación HTML: red primero con respaldo offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          const cacheKey = (url.pathname === '/' || url.pathname === '/index.html')
            ? new Request('./index.html')
            : request;
          cache.put(cacheKey, fresh.clone());
        }
        return fresh;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('./index.html')) ||
               (await cache.match('./')) ||
               new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  const isCode = request.destination === 'script' ||
                 request.destination === 'style' ||
                 /\.(?:js|css)$/i.test(url.pathname);

  // 2. CSS y JS: red primero para evitar desfase entre módulos ES, con respaldo offline.
  if (isCode) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, fresh.clone());
        }
        return fresh;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request, { ignoreSearch: true });
        return cached || new Response('', { status: 504, statusText: 'Sin conexión' });
      }
    })());
    return;
  }

  // 3. Fuentes e imágenes locales: caché primero + actualización en segundo plano.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });

    const network = fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return response;
      })
      .catch(() => null);

    if (cached) {
      network.catch(() => {});
      return cached;
    }

    const response = await network;
    return response || new Response('', { status: 504, statusText: 'Sin conexión' });
  })());
});
