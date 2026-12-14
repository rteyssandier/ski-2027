// Service worker : installation sur téléphone, démarrage hors ligne, photos gardées en cache.
const VERSION = "ski2027-v1";
const SHELL = ["./", "style.css", "supa.js", "extra.js", "pinball.js", "snow.js", "favicon.svg", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
const IMG_CACHE = "ski2027-img";
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== IMG_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function trim(cache, max){ const ks = await cache.keys(); for(let i = 0; i < ks.length - max; i++) await cache.delete(ks[i]); }
self.addEventListener("fetch", e => {
  const req = e.request; if(req.method !== "GET") return;
  const url = new URL(req.url);
  // Photos des annonces : on garde une copie, elles restent visibles même si le lien expire.
  if(/(muscache\.com|holidu\.com)$/.test(url.hostname)){
    e.respondWith(caches.open(IMG_CACHE).then(async c => {
      const hit = await c.match(req); if(hit) return hit;
      try{ const r = await fetch(req); if(r && (r.ok || r.type === "opaque")){ c.put(req, r.clone()); trim(c, 150); } return r; }catch(err){ return hit || Response.error(); }
    }));
    return;
  }
  if(url.origin !== location.origin) return;           // Supabase, météo, cartes : toujours en direct
  if(req.mode === "navigate"){                          // page : réseau d'abord, copie si hors ligne
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put("./", cp)); return r; }).catch(() => caches.match("./")));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {  // fichiers du site : copie tout de suite, mise à jour en fond
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if(r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
