// Service worker: guarda os arquivos da ferramenta para ela abrir sem internet.
// Estratégia "rede primeiro": online sempre pega a versão nova; offline usa a cópia guardada.
const CACHE = 'recortador-brincolar-2d-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys().then(chaves => Promise.all(chaves.filter(c => c !== CACHE).map(c => caches.delete(c)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', evento => {
  const req = evento.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  evento.respondWith(
    fetch(req)
      .then(resp => {
        const copia = resp.clone();
        caches.open(CACHE).then(c => c.put(req, copia));
        return resp;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('./'))),
  );
});
