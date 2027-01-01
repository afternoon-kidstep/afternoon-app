/* offline support: network first so updates arrive at once, cache when there is no connection */
const CACHE = "afternoon-v22";
const FILES = ["./", "index.html", "styles.css", "app.js", "content.json", "js/state.js", "js/rig.js", "js/things.js", "js/scenes.js", "js/land.js", "js/fx.js", "js/tools.js", "js/share.js", "manifest.webmanifest", "assets/icons/icon-192.png", "assets/fonts/rubik-hebrew-wght-normal.woff2", "assets/fonts/rubik-latin-wght-normal.woff2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("afternoon-") && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || e.request.headers.has("range") || /\.(mp4|webm)$/.test(new URL(e.request.url).pathname)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
