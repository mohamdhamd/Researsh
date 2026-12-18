const SHELL_CACHE = 'research-shell-v6';
const STATIC_CACHE = 'research-static-v6';

const APP_SHELL_URLS = [
  '/',
  '/folders',
  '/inbox',
  '/topics',
  '/topics/offline',
  '/courses',
  '/courses/offline',
  '/courses/offline/lessons/offline',
  '/reports/new',
  '/reports/offline',
  '/account',
  '/login',
  '/manifest.webmanifest',
  '/pdf.worker.min.mjs',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' }))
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
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache /api/* routes (Dexie.js handles offline data & sync)
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Cache-First for immutable Next.js static bundles, PDF worker, fonts, and PWA icons
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/pdf.worker.min.mjs' ||
    url.pathname === '/icon.svg' ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Network-First for document navigations with App Shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok && !networkResponse.redirected) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const direct = await cache.match(request, { ignoreSearch: true });
          if (direct) return direct;

          if (
            url.pathname.startsWith('/reports/') &&
            url.pathname !== '/reports/new'
          ) {
            const reportShell = await cache.match('/reports/offline');
            if (reportShell) return reportShell;
          }

          if (/^\/courses\/[^/]+\/lessons\/[^/]+/.test(url.pathname)) {
            const lessonShell = await cache.match('/courses/offline/lessons/offline');
            if (lessonShell) return lessonShell;
          }

          if (/^\/courses\/[^/]+/.test(url.pathname)) {
            const courseShell = await cache.match('/courses/offline');
            if (courseShell) return courseShell;
          }

          if (/^\/topics\/[^/]+/.test(url.pathname)) {
            const topicShell = await cache.match('/topics/offline');
            if (topicShell) return topicShell;
          }

          const rootShell = await cache.match('/');
          if (rootShell) return rootShell;

          return new Response(
            '<!DOCTYPE html><html lang="ar" dir="rtl"><body style="font-family:sans-serif;padding:2rem;text-align:center"><h2>لا يوجد اتصال بالإنترنت</h2><p>أعد فتح الصفحة من الشاشة الرئيسية بعد استعادة الاتصال لمرة واحدة.</p></body></html>',
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          );
        }
      })()
    );
    return;
  }

  // Network-First with cache fallback for remaining same-origin GETs (RSC payloads, etc.)
  event.respondWith(
    caches.open(STATIC_CACHE).then(async (cache) => {
      try {
        const response = await fetch(request);
        if (response && response.ok && !url.searchParams.has('_rsc')) {
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw new Error('Offline resource unavailable');
      }
    })
  );
});
