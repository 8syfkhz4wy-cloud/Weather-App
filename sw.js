// Offline-Unterstützung: App-Dateien und Psalmen werden zwischengespeichert.
const CACHE = "wetter-psalm-v55";
const ASSETS = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "weather-fx.js",
  "fcb-live.js",
  "dani-chat.js",
  "gta-art.js",
  "gta-game.js",
  "chess-game.js",
  "arcade.js",
  "heist-game.js",
  "jump-game.js",
  "blocks-game.js",
  "advent.js",
  "silvester.js",
  "paris.js",
  "sound.js",
  "psalms.json",
  "manifest.webmanifest",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  // "reload": am Browser-Zwischenspeicher vorbei direkt vom Server holen
  const fresh = ASSETS.map((url) => new Request(url, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(fresh)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Wetter-APIs nicht abfangen – die App speichert die letzten Daten selbst.
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;

  // Netzwerk zuerst (für Updates), bei Offline aus dem Cache. "no-cache" fragt den Server
  // jedes Mal, ob es eine neuere Version gibt (sonst bis zu 10 Minuten alte Dateien).
  // Kommt bei schlechtem Empfang 5 Sekunden lang keine Antwort, startet die App aus dem Cache.
  const cached = () => caches.match(event.request, { ignoreSearch: true });
  const network = fetch(event.request, { cache: "no-cache" })
    .then((res) => {
      // Fehlerseiten (z. B. 404) nicht speichern, sonst ersetzen sie offline die letzte gute Version
      if (res.ok) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(event.request, copy)));
      }
      return res;
    })
    .catch(() => cached().then((hit) => hit || Response.error()));
  const slow = new Promise((resolve) => setTimeout(resolve, 5000)).then(cached).then((hit) => hit || network);
  event.waitUntil(network);
  event.respondWith(Promise.race([network, slow]));
});
