/**
 * MindPal Service Worker
 *
 * Provides offline functionality for the PWA:
 * - Caches public static assets only
 * - Never caches API responses or account-scoped pages (always network only)
 * - Push notifications support
 *
 * Cache Strategy:
 * - Public static assets: Cache First
 * - API calls and account pages: Network only
 * - Images: Cache First with network fallback
 */

// Bump these whenever the cached asset list or caching rules change so old
// caches (including ones that held account pages) are removed on activation.
const CACHE_NAME = 'mindpal-v2';
const STATIC_CACHE_NAME = 'mindpal-static-v2';
const CURRENT_CACHES = [CACHE_NAME, STATIC_CACHE_NAME];

// Public assets to cache immediately. Account-scoped routes are deliberately
// excluded: they can contain user data and must always come from the network.
const STATIC_ASSETS = [
  '/',
  '/login',
  '/signup',
  '/offline',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

// Paths whose responses must never be cached or served from cache.
const ACCOUNT_ROUTE_PREFIXES = [
  '/dashboard',
  '/analytics',
  '/profile',
  '/shared',
  '/study-rooms',
  '/document',
];

function isAccountRoute(pathname) {
  return ACCOUNT_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isApiRoute(pathname) {
  return pathname.startsWith('/api/');
}

function isNeverCachedUrl(rawUrl) {
  try {
    const url = new URL(rawUrl, location.href);
    return isApiRoute(url.pathname) || isAccountRoute(url.pathname);
  } catch {
    // Unknown/malformed URLs should not be cached.
    return true;
  }
}

/**
 * Install Event
 * Triggered when the service worker is first installed
 */
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing...');

  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Caching public static assets');
      // Cache individually so one missing asset cannot fail the whole install.
      const assets = STATIC_ASSETS.filter((url) => !isNeverCachedUrl(url));
      return Promise.allSettled(assets.map((url) => cache.add(url)));
    })
  );

  // Force the waiting service worker to become the active service worker
  self.skipWaiting();
});

/**
 * Activate Event
 * Triggered when the service worker becomes active
 * Remove stale caches and any private entries that an older version left behind
 */
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating...');

  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      // Old cache names: drop them wholesale (their contents may be stale).
      await Promise.all(
        cacheNames.map((cacheName) => {
          if (!CURRENT_CACHES.includes(cacheName)) {
            console.log('[Service Worker] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
          return undefined;
        })
      );

      // Same-name caches can still hold private entries added by an older
      // client, so sweep those as well.
      await Promise.all(
        CURRENT_CACHES.map(async (cacheName) => {
          const cache = await caches.open(cacheName);
          const requests = await cache.keys();
          await Promise.all(
            requests.map(async (request) => {
              const url = new URL(request.url);
              if (
                isNeverCachedUrl(request.url) ||
                url.origin !== location.origin
              ) {
                console.log('[Service Worker] Removing stale cached entry:', request.url);
                await cache.delete(request);
              }
            })
          );
        })
      );
    })()
  );

  // Claim all clients immediately
  return self.clients.claim();
});

/**
 * Fetch Event
 * Intercept all network requests and apply caching strategies
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip cross-origin requests, except the local API origin used in dev.
  const isLocalApiOrigin =
    url.origin !== location.origin && url.href.includes('localhost:3001');
  if (url.origin !== location.origin && !isLocalApiOrigin) {
    return;
  }

  // API requests and account-scoped navigations are network-only: never serve
  // them from cache and never persist their responses.
  if (isLocalApiOrigin || isNeverCachedUrl(request.url)) {
    event.respondWith(fetch(request));
    return;
  }

  // Handle static assets
  event.respondWith(handleStaticRequest(request));
});

/**
 * Handle Static Asset Requests
 * Strategy: Cache First, Network Fallback
 */
async function handleStaticRequest(request) {
  // Defensive: even if called directly, private/API responses must not be cached.
  if (isNeverCachedUrl(request.url)) {
    return fetch(request);
  }

  const cache = await caches.open(STATIC_CACHE_NAME);

  // Try cache first
  const cachedResponse = await cache.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  try {
    // Fallback to network
    const networkResponse = await fetch(request);

    // Cache the response for next time
    if (networkResponse.ok && !isNeverCachedUrl(request.url)) {
      cache.put(request, networkResponse.clone());
    }

    return networkResponse;
  } catch (error) {
    console.log('[Service Worker] Both cache and network failed:', request.url);

    // Return offline page for HTML requests
    if (request.headers.get('accept')?.includes('text/html')) {
      const offlineResponse = await cache.match('/offline');
      if (offlineResponse) {
        return offlineResponse;
      }
    }

    throw error;
  }
}

/**
 * Push Notification Event
 * Handle incoming push notifications
 */
self.addEventListener('push', (event) => {
  console.log('[Service Worker] Push notification received');

  const data = event.data?.json() || {};
  const title = data.title || 'MindPal';
  const options = {
    body: data.body || 'You have a new notification',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-72x72.png',
    tag: data.tag || 'default',
    data: data.data || {},
    actions: data.actions || [],
    vibrate: [200, 100, 200],
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

/**
 * Notification Click Event
 * Handle notification clicks
 */
self.addEventListener('notificationclick', (event) => {
  console.log('[Service Worker] Notification clicked');

  event.notification.close();

  const urlToOpen = event.notification.data?.url || '/dashboard';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Focus existing window if available
        for (const client of clientList) {
          if (client.url === urlToOpen && 'focus' in client) {
            return client.focus();
          }
        }

        // Open new window
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});

/**
 * Message Event
 * Handle messages from the client
 */
self.addEventListener('message', (event) => {
  console.log('[Service Worker] Message received:', event.data);

  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data?.type === 'CACHE_URLS') {
    const urls = Array.isArray(event.data.urls) ? event.data.urls : [];
    // Only public, same-origin assets may be added to the cache.
    const cacheable = urls.filter((rawUrl) => {
      try {
        const url = new URL(rawUrl, location.href);
        return url.origin === location.origin && !isNeverCachedUrl(rawUrl);
      } catch {
        return false;
      }
    });
    event.waitUntil(
      caches.open(STATIC_CACHE_NAME).then((cache) =>
        Promise.allSettled(cacheable.map((url) => cache.add(url)))
      )
    );
  }
});

console.log('[Service Worker] Script loaded');
