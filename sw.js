// Faz o app abrir rápido e funcionar mesmo sem internet (os lançamentos sobem quando a conexão voltar).
const CACHE = 'tuiuiu-v1';
const BASE = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // bibliotecas do Firebase: guarda uma cópia e usa ela
  if (u.hostname === 'www.gstatic.com') { e.respondWith(caches.match(r).then(c => c || fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(ca => ca.put(r, cp)); return res; }))); return; }
  if (u.origin !== location.origin) return; // banco de dados e login passam direto
  // arquivos do app: tenta a internet primeiro (versão mais nova); sem internet, usa a cópia
  e.respondWith(fetch(r).then(res => { if (res.ok && !u.pathname.endsWith('precos.json')) { const cp = res.clone(); caches.open(CACHE).then(ca => ca.put(r, cp)); } return res; })
    .catch(() => caches.match(r).then(c => c || caches.match('index.html'))));
});
