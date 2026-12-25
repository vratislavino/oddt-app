// Ověří zveřejněnou stránku: node nastroje/nasazeno.js https://…/oddt-app/
import { chromium } from 'playwright-core';

const prohlizec = await chromium.launch(process.env.PROHLIZEC ? { executablePath: process.env.PROHLIZEC } : { channel: 'chrome' });
const s = await prohlizec.newPage();
const chyby = [];
s.on('pageerror', (e) => chyby.push(e.message));
s.on('console', (z) => z.type() === 'error' && chyby.push(z.text()));
await s.goto(process.argv[2]);
console.log(await s.evaluate(async () => {
  await Promise.race([navigator.serviceWorker.ready, new Promise((_, ne) => setTimeout(() => ne(new Error('service worker se do 15 s nespustil')), 15e3))]);
  const [verze] = await caches.keys();
  const manifest = await (await fetch('manifest.webmanifest')).json();
  return { verze, souboru: (await (await caches.open(verze)).keys()).length, sdileni: manifest.share_target.action, klic: document.querySelector('#klic').hidden ? 'skrytý' : 'chce klíč' };
}), chyby);
await prohlizec.close();
