// Stránka na http://localhost:8795/oddt-app/ s napodobeným GitHubem. Nic neodesílá ven.
// Stav jde měnit přes POST /ovladani: { "kod": 401 }, { "kod": 422, "jen": "POST" } nebo { "cislo": 3, "stitek": "hotovo", "zprava": "…" }.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

export const PORT = Number(process.env.PORT ?? 8795);
const KOREN = new URL('../', import.meta.url);
const DRUH = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const ZPOZDENI = 1500; // GitHub ukazuje změny v seznamu až po chvíli, ve skutečnosti asi po 10 s
const cas = (kdy = Date.now()) => new Date(kdy).toISOString().replace(/\.\d+/, ''); // celé sekundy jako GitHub
const ukoly = [], komentare = [];
let podoby = [];
let kod = 200, jen;

function zaloz({ body, labels, minut = 0 }) {
  const kdy = cas(Date.now() - minut * 60e3);
  ukoly.unshift({ number: ukoly.length + 1, state: 'open', body, user: { login: 'vratislavino' }, labels: labels.map((name) => ({ name })), created_at: kdy, updated_at: kdy });
  return ukoly[0];
}
function zmen(ukol, { labels, ...zbytek }) {
  return Object.assign(ukol, zbytek, labels && { labels: labels.map((name) => ({ name })) }, { updated_at: cas() });
}
const zapamatuj = (kdy = Date.now()) => podoby.push({ kdy, ukoly: structuredClone(ukoly) });
const seznam = () => podoby.findLast((p) => p.kdy <= Date.now() - ZPOZDENI)?.ukoly ?? [];
function okomentuj(cislo, body) {
  komentare.unshift({ issue_url: `/issues/${cislo}`, body, user: { type: 'User' } });
}

export const server = createServer(async (dotaz, odpoved) => {
  const { pathname } = new URL(dotaz.url, 'http://localhost');
  let telo = '';
  for await (const kus of dotaz) telo += kus;
  const posli = (stav, data, druh = 'application/json') => odpoved.writeHead(stav, { 'content-type': druh, 'cache-control': 'no-store' }).end(druh === 'application/json' ? JSON.stringify(data) : data);

  if (pathname === '/ovladani') {
    const zmena = JSON.parse(telo);
    if (zmena.kod) ({ kod, jen } = zmena);
    if (zmena.novy) zaloz(zmena.novy);
    if (zmena.cislo) zmen(ukoly.find((u) => u.number === zmena.cislo), { labels: [zmena.stitek], state: zmena.stitek === 'chyba' || zmena.stitek === 'zpracovává se' ? 'open' : 'closed' });
    if (zmena.zprava) okomentuj(zmena.cislo, zmena.zprava);
    podoby = [];
    zapamatuj(0);
    return posli(200, { ukoly, komentare });
  }
  if (pathname.startsWith('/api/')) {
    if (kod !== 200 && (!jen || jen === dotaz.method)) return posli(kod, {});
    const cislo = Number(/issues\/(\d+)$/.exec(pathname)?.[1]);
    const jeden = ukoly.find((u) => u.number === cislo);
    if (dotaz.method === 'GET') return posli(200, cislo ? jeden : pathname.endsWith('/comments') ? komentare : seznam());
    const vysledek = cislo ? zmen(jeden, JSON.parse(telo)) : zaloz(JSON.parse(telo));
    zapamatuj();
    return posli(cislo ? 200 : 201, vysledek);
  }
  // GitHub Pages na POST odpovídá 405. Projde sem jen tehdy, když sdílení nezachytí sw.js.
  if (dotaz.method !== 'GET') return posli(405, { chyba: 'sdílení došlo až na server' });
  if (pathname === '/oddt-app/nastaveni.js') return posli(200, "export const API = '/api';\nexport const VLASTNIK = 'vratislavino';\nexport const REPO = 'vratislavino/oddt';\n", DRUH['.js']);
  const soubor = pathname.replace(/^\/oddt-app\//, '') || 'index.html';
  try {
    return posli(200, await readFile(new URL(soubor, KOREN)), DRUH[extname(soubor)] ?? 'text/plain');
  } catch {
    return posli(404, 'není', 'text/plain');
  }
});

if (process.argv[1] === new URL(import.meta.url).pathname) server.listen(PORT, '127.0.0.1');
