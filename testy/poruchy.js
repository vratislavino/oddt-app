// Co se nesmí stát, když se něco pokazí: npm run poruchy
import assert from 'node:assert/strict';
import { PUVOD, k, klikni, nadpis, nova, ovladej, sdilej, spust, vidi, vlozKlic, zmizi } from './pomocne.js';

const reel = (kod) => `https://www.instagram.com/reel/${kod}/`;
const vloz = async (s, text) => { await s.getByLabel('Odkaz z Instagramu').fill(text); await klikni(s, 'Zařadit'); };
const pocet = async (kod) => (await ovladej({})).ukoly.filter((u) => u.body.includes(kod)).length;

await spust(async () => {
  // Mezipaměť je společná pro všechny stránky na téže adrese. Cizí se nesmí smazat.
  let s = await k.newPage();
  await s.goto(`${PUVOD}/neni`);
  await s.evaluate(() => caches.open('jina-stranka'));
  await s.close();
  s = await nova();
  await s.evaluate(async () => { await navigator.serviceWorker.ready; });
  await vlozKlic(s);
  await nadpis(s, 'Fronta je prázdná.');
  assert.equal(await s.evaluate(() => caches.has('jina-stranka')), true, 'smazala cizí mezipaměť');

  // Z výměny klíče jde vycouvat.
  await klikni(s, 'Vyměnit klíč');
  await vidi(s, 'Zůstane jen v tomhle zařízení.');
  await klikni(s, 'Zpět');
  await nadpis(s, 'Fronta je prázdná.');
  await s.close();

  // Nepoužitelné odkazy počkají, dokud je uživatel nepotvrdí, i když mezitím sdílí další.
  await (await sdilej('https://www.instagram.com/share/reel/BAprvni/')).close();
  s = await sdilej('https://www.instagram.com/share/reel/BAdruhy/');
  await vidi(s, 'BAprvni');
  await vidi(s, 'BAdruhy');
  await klikni(s, 'Rozumím');
  await zmizi(s.getByText('BAprvni'));
  await s.reload();
  await vidi(s, 'BAdruhy');
  await klikni(s, 'Rozumím');
  await zmizi(s.getByText('BAdruhy'));

  // GitHub úkol založil, ale odpověď nedorazila. Druhý pokus ho musí najít, ne založit znovu.
  await ovladej({ ztrat: true });
  await vloz(s, reel('ZtracenaAAA'));
  await vidi(s, 'GitHub neodpovídá.');
  await nadpis(s, 'Zařazeno');
  assert.equal(await pocet('ZtracenaAAA'), 1, 'odkaz odešel dvakrát');
  await zmizi(s.getByText('GitHub neodpovídá.'));

  // Obnovování přehledu nesmí brát fokus klávesnici ani čtečce.
  await s.getByRole('button', { name: 'Vrátit' }).focus();
  await s.waitForTimeout(2600);
  assert.equal(await s.evaluate(() => document.activeElement.textContent), 'Vrátit', 'obnova sebrala fokus');

  // Z poznámky jde vycouvat.
  await klikni(s, 'Přidat poznámku');
  await klikni(s, 'Zrušit');
  await s.getByRole('button', { name: 'Vrátit' }).waitFor();

  // Dvojité klepnutí na Zahodit během odesílání nesmí ostatní odkazy poslat dvakrát.
  await ovladej({ kod: 503 });
  for (const kod of ['TrojiceAAA', 'TrojiceBBB', 'TrojiceCCC']) {
    await vloz(s, reel(kod));
    await s.getByRole('link', { name: `Reel ${kod}` }).waitFor();
  }
  await ovladej({ kod: 200, zdrzeni: 300 });
  await s.getByRole('listitem').filter({ hasText: 'TrojiceCCC' }).getByRole('button', { name: 'Zahodit' }).evaluate((b) => { dispatchEvent(new Event('online')); b.click(); b.click(); });
  await s.getByRole('listitem').filter({ hasText: 'TrojiceBBB' }).getByRole('button', { name: 'Vrátit' }).waitFor({ timeout: 12000 });
  assert.deepEqual([await pocet('TrojiceAAA'), await pocet('TrojiceBBB'), await pocet('TrojiceCCC')], [1, 1, 0]);
  await ovladej({ zdrzeni: 0 });

  // Když se odkaz nepodaří uložit, zůstane v poli a stránka to řekne.
  await s.evaluate(() => { IDBFactory.prototype.open = () => { throw new Error('plno'); }; });
  await vloz(s, reel('NeulozenAAA'));
  await vidi(s, 'Úložiště v prohlížeči nefunguje');
  assert.equal(await s.getByLabel('Odkaz z Instagramu').inputValue(), reel('NeulozenAAA'));
  assert.equal(await s.getByText('zůstává v telefonu').count(), 0, 'tvrdí, že odkaz je v telefonu');
  await s.close();

  // Když se nepovede první načtení, stránka se vzpamatuje sama.
  await ovladej({ kod: 503 });
  s = await nova();
  await nadpis(s, 'Nejde načíst');
  await ovladej({ kod: 200 });
  await nadpis(s, 'Čekají 3 odkazy.');

  // Vypršelý klíč, když v telefonu čeká odkaz: důvod je vidět i po otevření stránky a nezmizí.
  await ovladej({ kod: 503 });
  await vloz(s, reel('PockaAAA'));
  await vidi(s, 'Odkaz zůstává v telefonu');
  await ovladej({ kod: 401 });
  await s.reload();
  await vidi(s, 'Klíč přestal platit.');
  await s.waitForTimeout(2500);
  await vidi(s, 'Klíč přestal platit. Vlož nový. Odkaz zatím počká v telefonu.');
  assert.equal(await s.getByRole('button', { name: 'Zpět' }).count(), 0, 'nabízí návrat k neplatnému klíči');
});
