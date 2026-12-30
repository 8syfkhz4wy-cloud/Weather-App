// Offline-Unterstützung: App-Dateien und Psalmen werden zwischengespeichert.
const CACHE = "wetter-psalm-v61";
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
  "geburtstag.js",
  "silvester.js",
  "paris.js",
  "sound.js",
  "psalms.json",
  "warnungen/orte.json",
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

// Die Dateien der App selbst (ohne Suchteil), dazu die Startadresse
const APP_FILES = new Set(ASSETS.map((url) => new URL(url, self.location).href));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Wetter-APIs nicht abfangen – die App speichert die letzten Daten selbst.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const cached = () => caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true }));
  // "no-cache" fragt den Server jedes Mal, ob es eine neuere Fassung gibt (sonst bis zu 10 Minuten alte Dateien)
  const network = fetch(request, { cache: "no-cache" }).then((res) => {
    // Fehlerseiten (z. B. 404) nicht speichern, sonst ersetzen sie offline die letzte gute Version
    if (res.ok) {
      const copy = res.clone();
      event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
    }
    return res;
  });
  event.waitUntil(network.catch(() => {}));

  // App-Dateien: sofort vom Gerät, damit die App auch bei schlechtem Empfang ohne Warten startet; im
  // Hintergrund wird trotzdem nachgeschaut. Eine neue Version bringt der neue Service Worker (install),
  // danach lädt app.js die Seite einmal neu.
  if (APP_FILES.has(url.origin + url.pathname)) {
    event.respondWith(cached().then((hit) => hit || network));
    return;
  }

  // Daten (News, Meldungen …): Netzwerk zuerst, ohne Netz oder nach 5 Sekunden Warten der letzte Stand
  const fallback = network.catch(() => cached().then((hit) => hit || Response.error()));
  const slow = new Promise((resolve) => setTimeout(resolve, 5000)).then(cached).then((hit) => hit || fallback);
  event.respondWith(Promise.race([fallback, slow]));
});
