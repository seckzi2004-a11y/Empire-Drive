// Service worker d'Empire Drive : l'application s'ouvre même avec une connexion faible.
// Stratégie : on essaie toujours le réseau d'abord (le site est donc toujours à jour),
// et on ne se rabat sur la copie enregistrée que si le réseau est indisponible.
const CACHE = "empire-drive-v1";
const SHELL = [
  "./", "index.html", "css/style.css", "js/main.js", "js/firebase-config.js",
  "favicon.svg", "icon-192.png", "images/ford-fusion.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // On ne touche qu'aux fichiers du site (jamais Firebase, polices, WhatsApp…)
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // L'espace admin reste toujours en direct
  if (url.pathname.endsWith("/admin.html") || url.pathname.endsWith("/js/admin.js")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
  );
});
