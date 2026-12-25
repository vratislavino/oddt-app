import { pridej } from './uloziste.js';

// Otisky píše `npm run verze`. Nová verze se stáhne celá a každý soubor se ověří,
// takže se nesmíchají staré a nové soubory, i když je GitHub chvíli po zveřejnění vydává namátkou.
const VERZE = '0583e49954ed';
const SOUBORY = {
  'index.html': '46ba78dfec33c5b92cce99349555063b5ef24ede19ca267fb0a8e8d76b43dcd4',
  'styl.css': '95f050b31f696ec91c92068b3c994d1bc16f31bda32ec09d342811fab8c4c725',
  'aplikace.js': '2bd4c52a86967ed6c465c0fa5530ae98658b84add8db10c70a25d0830bda090b',
  'github.js': '4d8b71b5940e9407133b7980cd67e765a8281f26b37644d119220e8f4f172c69',
  'nastaveni.js': 'fb36cbe4be9dc3a32c65d77ecd33450f656b173fae9f51ef087a89f74e80f57f',
  'odkaz.js': '56c1d1cc13983c0edd80b9acae2ae7d34bc9e3787269cafe64429d2d8ee029aa',
  'prehled.js': '09f28dd0d5433377d52ef494589705d5d0b3e2803f74d44afe6bf9ae2d9a6375',
  'uloziste.js': '12c51c4a6aad54d8905feb9019fb27117e8cdc3fd3a1547dc117b6a63e9adcc7',
  'manifest.webmanifest': '317c873cef8d0100c765d2a705759e0e0dd29170c81337a4add74926a23b0f00',
  'ikony/192.png': '8ad5186dd5dfab1ea3ba010df0d696c913ed6a2914940664e0a1b7ce83cec7df',
  'ikony/512.png': 'b2018499ba3385b230080660dba23e36dfd0be990efe600560993df1f76c6b50',
};
const PREDPONA = 'oddt-'; // mezipaměť je společná pro všechny stránky na stejné adrese, cizí se nesmí smazat
const MEZIPAMET = PREDPONA + VERZE;

async function stahni() {
  const mezipamet = await caches.open(MEZIPAMET);
  await Promise.all(Object.entries(SOUBORY).map(async ([soubor, otisk]) => {
    const odpoved = await fetch(soubor, { cache: 'reload' });
    const skutecny = new Uint8Array(await crypto.subtle.digest('SHA-256', await odpoved.clone().arrayBuffer()));
    if ([...skutecny].map((b) => b.toString(16).padStart(2, '0')).join('') !== otisk) throw new Error(`${soubor} je z jiné verze.`);
    await mezipamet.put(soubor, odpoved);
  }));
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(stahni());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((vse) => Promise.all(vse.filter((v) => v.startsWith(PREDPONA) && v !== MEZIPAMET).map((v) => caches.delete(v)))).then(() => self.clients.claim()));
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
  e.respondWith(caches.open(MEZIPAMET).then((c) => c.match(hledany)).then((nalez) => nalez ?? fetch(e.request)));
});
