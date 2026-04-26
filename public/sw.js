const CACHE = "burji-agent-v1";
const STATIC = ["/agent", "/", "/manifest.json"];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(STATIC))
  );
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", e => {
  const url = e.request.url;

  // Skip: non-GET, external APIs, chrome-extension, data URLs
  if (e.request.method !== "GET") return;
  if (url.startsWith("chrome-extension")) return;
  if (url.includes("wttr.in")) return;          // skip weather API
  if (url.includes("supabase.co")) return;      // skip Supabase
  if (url.includes("payom.tj")) return;         // skip SMS API
  if (!url.startsWith("http")) return;

  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(res => {
        // Only cache successful same-origin responses
        if (res.ok && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      }).catch(() => caches.match("/agent"));
    })
  );
});
