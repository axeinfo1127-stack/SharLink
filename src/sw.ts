/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const CACHE_NAME = 'sharelink-app-cache-v4';
const PENDING_SHARE_DB = 'amj_pending_share_db';
const PENDING_SHARE_STORE = 'pending_shares';

function savePendingShareToIDB(record: {
  id: string;
  title: string;
  text: string;
  url: string;
  imageDataUrl: string;
  ts: number;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PENDING_SHARE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PENDING_SHARE_STORE)) {
        db.createObjectStore(PENDING_SHARE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(PENDING_SHARE_STORE, 'readwrite');
      tx.objectStore(PENDING_SHARE_STORE).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
    req.onerror = () => reject(req.error);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () =>
      resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

self.addEventListener('install', (event) => {
  const manifestEntries = self.__WB_MANIFEST;
  const urlsToCache = Array.isArray(manifestEntries)
    ? manifestEntries
        .map((entry) => (typeof entry === 'string' ? entry : entry.url))
        .filter((u) => Boolean(u) && !u.includes('assets/aistudio/'))
    : [];

  event.waitUntil(
    (async () => {
      if (urlsToCache.length > 0) {
        const cache = await caches.open(CACHE_NAME);
        await Promise.allSettled(urlsToCache.map((u) => cache.add(u)));
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Intercept Web Share Target POST (supports text, url, title, AND shared image files)
  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const title = String(formData.get('title') || '');
          const text = String(formData.get('text') || '');
          const sharedUrl = String(formData.get('url') || '');

          let imageDataUrl = '';
          const mediaFiles = formData.getAll('media');
          for (const item of mediaFiles) {
            if (item instanceof File && item.type.startsWith('image/') && item.size > 0) {
              imageDataUrl = await blobToDataUrl(item);
              break;
            }
          }

          await savePendingShareToIDB({
            id: 'latest',
            title,
            text,
            url: sharedUrl,
            imageDataUrl,
            ts: Date.now(),
          });
        } catch {
          // Ignore malformed share payloads and still redirect into app
        }
        return Response.redirect('/?shared=1', 303);
      })()
    );
    return;
  }

  // Fallback for GET /share-target requests
  if (event.request.method === 'GET' && url.pathname === '/share-target') {
    const query = url.search || '';
    event.respondWith(Response.redirect(`/${query}`, 303));
    return;
  }

  if (event.request.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/__local_media__')) return;
  if (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@fs') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/src/')
  ) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigations so updates always appear immediately
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(event.request);
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            void cache.put('/index.html', response.clone());
          }
          return response;
        } catch {
          const cachedNav = await caches.match('/index.html');
          if (cachedNav) return cachedNav;
          return Response.error();
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      try {
        return await fetch(event.request);
      } catch {
        return Response.error();
      }
    })()
  );
});
