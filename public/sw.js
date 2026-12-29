// Ri88 Tools Portal Root PWA Service Worker
// Scoped to '/' with strict isolation from '/ri88-app/' (ri88-public-app-*) and control routes.
const CACHE_PREFIX = 'ri88-tools-pwa-';
const CACHE_NAME = 'ri88-tools-pwa-v1';

const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/favicon.ico',
];

const STATIC_ASSET_RE = /\.(?:css|js|mjs|woff2?|ttf|eot|svg|png|jpe?g|webp|gif|ico|bcmap)$/i;

const OFFLINE_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>غير متصل بالإنترنت | Ri88</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; font-family: "IBM Plex Sans Arabic", system-ui, -apple-system, sans-serif; background: #f6f6f8; color: #111216; }
    @media (prefers-color-scheme: dark) { body { background: #0b0c10; color: #f5f5f8; } .card { background: #15171e; border-color: rgba(255,255,255,.12); } .btn { background: #24B1B1; color: #061818; } }
    .card { max-width: 440px; width: 100%; background: #fff; border: 1px solid rgba(17,18,22,.1); border-radius: 20px; padding: 28px; text-align: center; }
    h1 { margin: 0 0 10px; font-size: 1.35rem; }
    p { margin: 0 0 20px; font-size: .95rem; line-height: 1.7; opacity: .78; }
    .btn { display: inline-block; padding: 10px 20px; border-radius: 12px; background: #0D9488; color: #fff; text-decoration: none; font-weight: 700; font-size: .9rem; }
  </style>
</head>
<body>
  <main class="card">
    <h1>لا يوجد اتصال بالإنترنت حالياً</h1>
    <p>تعذّر تحميل هذه الصفحة دون اتصال. أعد المحاولة عند عودة الشبكة للوصول إلى جميع أدوات Ri88.</p>
    <a class="btn" href="/">إعادة المحاولة</a>
  </main>
</body>
</html>`;

function shouldBypassPath(pathname) {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/ri88-app' ||
    pathname.startsWith('/ri88-app/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/auth' ||
    pathname.startsWith('/auth/') ||
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname === '/pro' ||
    pathname.startsWith('/pro/') ||
    pathname === '/sw.js' ||
    pathname === '/service-worker.js' ||
    pathname === '/ads.txt' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml'
  );
}

function isStaticAssetRequest(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/pdfjs/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/favicon.ico' ||
    STATIC_ASSET_RE.test(url.pathname)
  );
}

function isCacheableResponse(response) {
  if (!response) return false;
  if (!response.ok || response.status !== 200) return false;
  if (response.type !== 'basic') return false;
  if (response.redirected) return false;
  if (response.headers && response.headers.get('X-Ri88-Owner-Bypass') === '1') return false;
  const cacheControl = (
    (response.headers && response.headers.get('Cache-Control')) ||
    ''
  ).toLowerCase();
  if (cacheControl.includes('no-store')) return false;
  return true;
}

function writeToCache(event, request, response) {
  const copy = response.clone();
  const writePromise = caches
    .open(CACHE_NAME)
    .then(function (cache) {
      return cache.put(request, copy);
    })
    .catch(function () {});
  if (typeof event.waitUntil === 'function') {
    event.waitUntil(writePromise);
  }
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(PRECACHE_URLS).catch(function () {});
      })
      .catch(function () {})
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (name) {
              // Strictly clean ONLY previous versions of ri88-tools-pwa-*.
              // NEVER touch ri88-public-app-* or unrelated caches.
              return name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME && !name.startsWith('ri88-public-app-');
            })
            .map(function (name) {
              return caches.delete(name).catch(function () {});
            })
        );
      })
      .catch(function () {})
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly bypass cross-origin requests (e.g. AdSense, external fonts)
  if (url.origin !== self.location.origin) return;

  // Strictly bypass API, admin, auth, login, pro, /ri88-app/, and crawler files
  if (shouldBypassPath(url.pathname)) return;

  // 1. HTML Navigations: STRICT Network-First (never caches 503 maintenance, redirects, or no-store)
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request)
        .then(function (response) {
          if (isCacheableResponse(response)) {
            writeToCache(event, request, response);
          }
          return response;
        })
        .catch(function () {
          return caches
            .match(request)
            .catch(function () {
              return undefined;
            })
            .then(function (cached) {
              if (cached) return cached;
              return caches
                .match('/')
                .catch(function () {
                  return undefined;
                })
                .then(function (rootCached) {
                  if (rootCached) return rootCached;
                  return new Response(OFFLINE_HTML, {
                    status: 503,
                    statusText: 'Offline',
                    headers: { 'Content-Type': 'text/html; charset=utf-8' },
                  });
                });
            });
        })
    );
    return;
  }

  // 2. Same-origin Static Assets: Cache-First (enforcing identical cacheability & offline safety)
  if (isStaticAssetRequest(url)) {
    event.respondWith(
      caches
        .match(request)
        .catch(function () {
          return undefined;
        })
        .then(function (cached) {
          if (cached) return cached;
          return fetch(request)
            .then(function (response) {
              if (isCacheableResponse(response)) {
                writeToCache(event, request, response);
              }
              return response;
            })
            .catch(function () {
              return new Response('', { status: 503, statusText: 'Offline' });
            });
        })
    );
  }
});
