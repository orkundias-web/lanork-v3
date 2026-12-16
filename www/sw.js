const CACHE_NAME = 'lanork-v7';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './data.js',
  './dict.js',
  './media-db.js',
  './songs-catalog.js',
  './songs-data.js',
  './songs.js',
  './audio.js',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './icon-192.svg',
  './icon-512.svg'
];

const STATIC_EXT_RE = /\.(?:js|css|png|svg|webp|ico|json|woff2?|ttf)$/i;

const BYPASS_HOSTS = [
  'noembed.com',
  'lrclib.net',
  'itunes.apple.com',
  'youtube.com',
  'youtu.be',
  'ytimg.com',
  'googlevideo.com',
  'translate.googleapis.com'
];

function isBypassHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return BYPASS_HOSTS.some((domain) => host === domain || host.endsWith('.' + domain));
}

function isHtmlRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/html')) return true;
  return url.pathname.endsWith('/') || /\.html?$/i.test(url.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_ASSETS.map((asset) =>
            fetch(new Request(asset, { cache: 'reload' }))
              .then((res) => {
                if (res && res.ok) {
                  return cache.put(asset, res);
                }
              })
              .catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never cache external APIs or cross-origin requests; pass straight to network
  if (isBypassHost(url.hostname) || url.origin !== self.location.origin) {
    return;
  }

  // HTML / navigation requests: Network-First with cache fallback
  if (isHtmlRequest(request, url)) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches
            .match(request, { ignoreSearch: true })
            .then((cached) => cached || caches.match('./index.html', { ignoreSearch: true }))
            .then((fallback) => fallback || new Response('', { status: 503, statusText: 'Offline' }))
        )
    );
    return;
  }

  // Static JS/CSS/PNG/SVG assets: Stale-While-Revalidate
  if (STATIC_EXT_RE.test(url.pathname)) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }

        return networkFetch.then(
          (res) => res || new Response('', { status: 503, statusText: 'Offline' })
        );
      })
    );
    return;
  }

  // Other same-origin GET requests: Network-First with ignoreSearch cache fallback
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches
          .match(request, { ignoreSearch: true })
          .then((cached) => cached || new Response('', { status: 503, statusText: 'Offline' }))
      )
  );
});
