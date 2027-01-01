// src/sw.ts
var CACHE_NAME = "sharelink-app-cache-v4";
var PENDING_SHARE_DB = "amj_pending_share_db";
var PENDING_SHARE_STORE = "pending_shares";
function savePendingShareToIDB(record) {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(PENDING_SHARE_DB, 1);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(PENDING_SHARE_STORE)) db.createObjectStore(PENDING_SHARE_STORE, { keyPath: "id" });
		};
		req.onsuccess = () => {
			const db = req.result;
			const tx = db.transaction(PENDING_SHARE_STORE, "readwrite");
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
function blobToDataUrl(blob) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : "");
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}
self.addEventListener("install", (event) => {
	const manifestEntries = [{"revision":"61644b0e7545255a903240deaf62543c","url":"index.html"},{"revision":null,"url":"assets/workbox-window.prod.es5-CzJxx9q2.js"},{"revision":null,"url":"assets/index-Da1v3hOI.js"},{"revision":null,"url":"assets/index-DQaktSxg.css"},{"revision":null,"url":"assets/hls-DQjp7HLx.js"},{"revision":null,"url":"assets/aistudio/index_27880752.html"},{"revision":"16e1a4a0f28d115229d23d362563a966","url":"apple-touch-icon.png"},{"revision":"5df1b9a4fdc211caec994b9e4ed71493","url":"icon.svg"},{"revision":"3ac94905c7ea535c5755c8ea3e1954b3","url":"pwa-192x192.png"},{"revision":"d201980766a01c712ad0ea7d61c0de89","url":"pwa-512x512.png"},{"revision":"cdcdb6923c25089965514fc7524a455b","url":"pwa-maskable-512x512.png"},{"revision":"19d036433ca520bb2d76059bb0365043","url":"manifest.webmanifest"}];
	const urlsToCache = Array.isArray(manifestEntries) ? manifestEntries.map((entry) => typeof entry === "string" ? entry : entry.url).filter((u) => Boolean(u) && !u.includes("assets/aistudio/")) : [];
	event.waitUntil((async () => {
		if (urlsToCache.length > 0) {
			const cache = await caches.open(CACHE_NAME);
			await Promise.allSettled(urlsToCache.map((u) => cache.add(u)));
		}
		await self.skipWaiting();
	})());
});
self.addEventListener("activate", (event) => {
	event.waitUntil((async () => {
		const keys = await caches.keys();
		await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
		await self.clients.claim();
	})());
});
self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (event.request.method === "POST" && url.pathname === "/share-target") {
		event.respondWith((async () => {
			try {
				const formData = await event.request.formData();
				const title = String(formData.get("title") || "");
				const text = String(formData.get("text") || "");
				const sharedUrl = String(formData.get("url") || "");
				let imageDataUrl = "";
				const mediaFiles = formData.getAll("media");
				for (const item of mediaFiles) if (item instanceof File && item.type.startsWith("image/") && item.size > 0) {
					imageDataUrl = await blobToDataUrl(item);
					break;
				}
				await savePendingShareToIDB({
					id: "latest",
					title,
					text,
					url: sharedUrl,
					imageDataUrl,
					ts: Date.now()
				});
			} catch {}
			return Response.redirect("/?shared=1", 303);
		})());
		return;
	}
	if (event.request.method === "GET" && url.pathname === "/share-target") {
		const query = url.search || "";
		event.respondWith(Response.redirect(`/${query}`, 303));
		return;
	}
	if (event.request.method !== "GET") return;
	if (url.pathname.startsWith("/api/")) return;
	if (url.pathname.startsWith("/__local_media__")) return;
	if (url.pathname.startsWith("/@vite") || url.pathname.startsWith("/@fs") || url.pathname.startsWith("/@react-refresh") || url.pathname.startsWith("/node_modules/") || url.pathname.startsWith("/src/")) return;
	if (url.origin !== self.location.origin) return;
	if (event.request.mode === "navigate") {
		event.respondWith((async () => {
			try {
				const response = await fetch(event.request);
				if (response && response.ok) (await caches.open(CACHE_NAME)).put("/index.html", response.clone());
				return response;
			} catch {
				const cachedNav = await caches.match("/index.html");
				if (cachedNav) return cachedNav;
				return Response.error();
			}
		})());
		return;
	}
	event.respondWith((async () => {
		const cached = await caches.match(event.request);
		if (cached) return cached;
		try {
			return await fetch(event.request);
		} catch {
			return Response.error();
		}
	})());
});
