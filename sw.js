/* ================================================================
   ROAD RESCUE SYSTEM — Progressive Web App Service Worker
   ================================================================
   Implements safe application shell caching for offline reliability
   while strictly avoiding caching of:
   - Supabase auth, user records, database queries, and RPCs
   - Overpass API and Nominatim external directory queries
   - Map tiles (Leaflet / OpenStreetMap / HOT)
   - Dynamic user submissions and rescue tickets
   ================================================================ */

'use strict';

const CACHE_NAME = 'road-rescue-shell-v1';

// Static application shell assets
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/global.css',
  '/css/components.css',
  '/css/layout.css',
  '/css/landing.css',
  '/css/admin-portal.css',
  '/css/responsive.css',
  '/js/toast.js',
  '/js/modal.js',
  '/js/navigation.js',
  '/js/auth.js',
  '/js/dashboard.js',
  '/js/provider.js',
  '/js/admin.js',
  '/js/supabaseClient.js',
  '/js/app.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/icon.svg'
];

// Domains and paths that must NEVER be cached
const NEVER_CACHE_PATTERNS = [
  /supabase\.co/i,
  /\/api\/overpass/i,
  /overpass/i,
  /nominatim\.openstreetmap\.org/i,
  /tile\.openstreetmap/i,
  /tile\.openstreetmap\.fr/i,
  /hotosm\.org/i,
  /arcgisonline\.com/i,
  /google\.com/i,
  /googleapis\.com/i
];

function shouldBypassCache(url, request) {
  // Only cache GET requests
  if (request.method !== 'GET') return true;

  // Never cache requests with auth headers
  if (request.headers.get('Authorization')) return true;

  // Check excluded hosts and endpoints
  for (const pattern of NEVER_CACHE_PATTERNS) {
    if (pattern.test(url.href)) {
      return true;
    }
  }

  return false;
}

// ── Install Event: Precache Application Shell ────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        // Cache resources individually so one missing optional asset doesn't break installation
        return Promise.allSettled(
          PRECACHE_ASSETS.map((asset) =>
            fetch(asset, { cache: 'no-cache' })
              .then((response) => {
                if (response.ok) {
                  return cache.put(asset, response);
                }
              })
              .catch((err) => {
                console.warn('[PWA SW] Precache skipped for:', asset, err.message);
              })
          )
        );
      })
      .then(() => {
        console.log('[PWA SW] Application shell pre-cached successfully.');
        return self.skipWaiting();
      })
  );
});

// ── Activate Event: Clean up Old Caches & Claim Clients ──────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((name) => {
            if (name !== CACHE_NAME) {
              console.log('[PWA SW] Removing outdated cache:', name);
              return caches.delete(name);
            }
          })
        );
      })
      .then(() => {
        console.log('[PWA SW] Active and controlling clients.');
        return self.clients.claim();
      })
  );
});

// ── Fetch Event: Network-First for Navigation, Stale-While-Revalidate for Static Shell ──
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // If request should bypass cache, let network handle it directly
  if (shouldBypassCache(url, event.request)) {
    return;
  }

  // Handle SPA navigation requests: Network-First with cached fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match('/index.html')
            .then((cachedShell) => {
              if (cachedShell) return cachedShell;
              return new Response(
                '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Road Rescue — Offline</title>' +
                '<meta name="viewport" content="width=device-width, initial-scale=1">' +
                '<style>body{font-family:sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;padding:20px;text-align:center;}' +
                '.card{background:#1e293b;padding:32px;border-radius:16px;max-width:400px;border:1px solid #334155;}' +
                'h2{color:#f59e0b;margin-top:0;}p{color:#94a3b8;line-height:1.5;}a{color:#38bdf8;text-decoration:none;font-weight:600;}' +
                '</style></head><body><div class="card"><h2>📡 You are currently offline</h2>' +
                '<p>Road Rescue System requires an active internet connection to submit emergency rescue requests and discover nearby businesses.</p>' +
                '<p><a href="/" onclick="window.location.reload(); return false;">↻ Check Connection & Retry</a></p></div></body></html>',
                { headers: { 'Content-Type': 'text/html' } }
              );
            });
        })
    );
    return;
  }

  // Handle static assets: Stale-While-Revalidate
  event.respondWith(
    caches.match(event.request)
      .then((cachedResponse) => {
        const fetchPromise = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.ok && event.request.url.startsWith(self.location.origin)) {
              const clone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return networkResponse;
          })
          .catch((err) => {
            // Network failed, nothing to do if cached response is present
            return null;
          });

        return cachedResponse || fetchPromise;
      })
  );
});

// ── Message Event: Immediate Activation on Demand ────────────
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
