import { pridej } from './uloziste.js';

// Otisk všech souborů, píše ho `npm run verze`. Nová verze se stáhne celá najednou, takže se nikdy nepotkají staré a nové soubory.
const VERZE = '4b5344bdefb4';
const SOUBORY = ['index.html', 'styl.css', 'aplikace.js', 'github.js', 'nastaveni.js', 'odkaz.js', 'prehled.js', 'uloziste.js', 'manifest.webmanifest', 'ikony/192.png', 'ikony/512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERZE).then((c) => c.addAll(SOUBORY.map((s) => new Request(s, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((vse) => Promise.all(vse.filter((v) => v !== VERZE).map((v) => caches.delete(v)))).then(() => self.clients.claim()));
});

/** Sdílení zpracuje telefon sám, odkaz na server stránky nikdy nedorazí. */
async function prijmi(zadost) {
  const data = await zadost.formData();
  await pridej(['url', 'text', 'title'].map((p) => data.get(p)).filter(Boolean).join('\n'));
  return Response.redirect('./', 303);
}

self.addEventListener('fetch', (e) => {
  const adresa = new URL(e.request.url);
  if (adresa.origin !== location.origin) return;
  if (e.request.method === 'POST' && adresa.pathname.endsWith('/sdilet')) return e.respondWith(prijmi(e.request));
  if (e.request.method !== 'GET') return;
  const hledany = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(VERZE).then((c) => c.match(hledany)).then((nalez) => nalez ?? fetch(e.request)));
});
