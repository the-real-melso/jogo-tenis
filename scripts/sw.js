// Modelo do service worker: scripts/build-sw.mjs preenche as listas depois do build.
const BASE = '__BASE__', CAMERA = '__CAMERA__', PHOTOS = '__PHOTOS__';
const FILES = __FILES__, CAMERA_FILES = __CAMERA_FILES__, PHOTO_FILES = __PHOTO_FILES__;
const at = (path) => new URL(path, self.registration.scope).href;
// Guardados só quando usados pela primeira vez: câmera e materiais fotografados.
const later = new Map([...CAMERA_FILES.map((f) => [at(f), CAMERA]), ...PHOTO_FILES.map((f) => [at(f), PHOTOS])]);

self.addEventListener('install', (e) => e.waitUntil((async () => {
  // 'reload' pula o cache do navegador, que poderia misturar versões.
  await (await caches.open(BASE)).addAll(FILES.map((f) => new Request(at(f), { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('tenis-') && ![BASE, CAMERA, PHOTOS].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(request.mode === 'navigate' ? page(request) : file(e));
});

/** A página vem da rede, para as novidades chegarem; sem rede, ou com rede ruim, vem do aparelho. */
async function page(request) {
  const saved = await (await caches.open(BASE)).match(at('index.html'));
  const net = fetch(request).then((r) => (r.ok || !saved ? r : saved));
  if (!saved) return net;
  return Promise.race([net.catch(() => saved), new Promise((done) => setTimeout(done, 3000, saved))]);
}
async function file(e) {
  const url = e.request.url.split(/[?#]/)[0];
  const hit = await caches.match(url);
  if (hit) return hit;
  const r = await fetch(e.request);
  if (r.status === 200 && later.has(url)) {
    const copy = r.clone();
    e.waitUntil(caches.open(later.get(url)).then((c) => c.put(url, copy)).catch(() => {})); // sem espaço: segue só com a rede
  }
  return r;
}
