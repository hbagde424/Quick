// service-worker.js — caches the static app shell so the "app" opens instantly
// and works offline for pages already visited. API calls always go to the network
// (course data, auth, etc. must stay fresh) and are never cached.
'use strict';

const CACHE_NAME = 'quick-tricks-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/courses.html',
  '/course.html',
  '/login.html',
  '/register.html',
  '/dashboard.html',
  '/profile.html',
  '/quiz.html',
  '/wishlist.html',
  '/certificate.html',
  '/offline.html',
  '/css/style.css',
  '/js/api.js',
  '/js/auth.js',
  '/js/home.js',
  '/js/courses.js',
  '/js/course.js',
  '/js/dashboard.js',
  '/js/profile.js',
  '/js/quiz.js',
  '/js/wishlist.js',
  '/js/certificate.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never cache API calls — always hit the network so data (courses, auth, progress) stays live.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request).catch(() => new Response(
      JSON.stringify({ error: 'You appear to be offline.' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    )));
    return;
  }

  if (request.method !== 'GET') return;

  // Cache-first for the app shell (HTML/CSS/JS/icons); fall back to network, then offline page.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && url.origin === self.location.origin) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === 'navigate') return caches.match('/offline.html');
        });
    })
  );
});
