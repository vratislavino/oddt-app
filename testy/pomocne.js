// Skutečný prohlížeč a napodobený GitHub pro průchody stránkou.
// Použije nainstalovaný Chrome, nebo soubor z proměnné PROHLIZEC. Běží s prázdným dočasným profilem.
import { chromium } from 'playwright-core';
import { PORT, server } from './server.js';

export const PUVOD = `http://localhost:${PORT}`;
export const ADRESA = `${PUVOD}/oddt-app/`;
export const KLIC = 'github_pat_zkusebni';
export const ovladej = async (zmena) => (await fetch(`${PUVOD}/ovladani`, { method: 'POST', body: JSON.stringify(zmena) })).json();

await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok));
export const prohlizec = await chromium.launch(process.env.PROHLIZEC ? { executablePath: process.env.PROHLIZEC } : { channel: 'chrome' });
export const k = await prohlizec.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'cs-CZ', colorScheme: 'light' });
k.setDefaultTimeout(6000);
export const chyby = [];
k.on('weberror', (e) => chyby.push(String(e.error())));
k.on('console', (z) => z.text().includes('Content Security') && chyby.push(z.text()));

export const nova = async () => { const s = await k.newPage(); await s.goto(ADRESA); return s; };
export const vidi = (s, text) => s.getByText(text).first().waitFor();
export const nadpis = (s, name) => s.getByRole('heading', { name, exact: true }).waitFor();
export const klikni = (s, name) => s.getByRole('button', { name }).first().click();
export const zmizi = (l) => l.waitFor({ state: 'detached' });
export const snimek = (s, jmeno) => process.argv[2] && s.screenshot({ path: `${process.argv[2]}/${jmeno}.png`, fullPage: true });

/** Totéž, co udělá Android: otevře adresu ze share_target jako odeslaný formulář. */
export async function sdilej(text, { bezSignalu = false } = {}) {
  const s = await k.newPage();
  await s.goto(`${PUVOD}/neni`);
  await k.setOffline(bezSignalu);
  await s.evaluate((t) => {
    const f = Object.assign(document.createElement('form'), { method: 'POST', enctype: 'multipart/form-data', action: '/oddt-app/sdilet' });
    f.append(Object.assign(document.createElement('textarea'), { name: 'text', value: t }));
    document.documentElement.append(f);
    f.submit();
  }, text);
  await s.waitForURL(ADRESA);
  return s;
}

export async function vlozKlic(s) {
  await s.getByLabel('Vlož klíč').fill(KLIC);
  await klikni(s, 'Uložit');
}

export async function spust(pruchod) {
  const pojistka = new Promise((_, ne) => setTimeout(() => ne(new Error('Průchod uvázl.')), 90e3).unref());
  try {
    await Promise.race([pruchod(), pojistka]);
    console.log('Průchod v pořádku.');
  } catch (chyba) {
    for (const s of k.pages()) console.error(await s.locator('body').innerText().catch(() => ''));
    console.error(chyby);
    throw chyba;
  } finally {
    await prohlizec.close();
    server.close();
  }
}
