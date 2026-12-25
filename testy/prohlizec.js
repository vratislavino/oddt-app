// Běžné použití stránky od vložení klíče po přehled: npm run prohlizec [-- složka na snímky]
import assert from 'node:assert/strict';
import { ADRESA, chyby, k, klikni, nadpis, nova, ovladej, prohlizec, sdilej, snimek, spust, vidi, vlozKlic, zmizi } from './pomocne.js';

await spust(async () => {
  let s = await nova();
  await s.evaluate(async () => { await navigator.serviceWorker.ready; });
  await vidi(s, 'Klíč ke GitHubu');
  await snimek(s, '1-klic');
  await s.close();

  // Sdílení bez klíče: odkaz počká v telefonu a odejde hned po vložení klíče.
  s = await sdilej('https://www.instagram.com/reel/ZkouskaAAA1/?igsh=MTc4bmFk');
  await s.getByLabel('Vlož klíč').fill('heslo');
  await klikni(s, 'Uložit');
  await vidi(s, 'Tohle není klíč z GitHubu');
  await vlozKlic(s);
  await nadpis(s, 'Zařazeno');
  let { ukoly } = await ovladej({});
  assert.deepEqual(ukoly.map((u) => [u.body, u.labels]), [['https://www.instagram.com/p/ZkouskaAAA1/', [{ name: 'fronta' }]]]);
  await s.waitForTimeout(900);
  await snimek(s, '2-zarazeno');

  await klikni(s, 'Přidat poznámku');
  await s.getByLabel('Poznámka').fill('hezké menu');
  await ovladej({ kod: 503 });
  await klikni(s, 'Uložit');
  await vidi(s, 'GitHub teď neodpovídá.');
  assert.equal(await s.getByLabel('Poznámka').inputValue(), 'hezké menu', 'nepovedené uložení nesmí poznámku zahodit');
  await ovladej({ kod: 200 });
  await klikni(s, 'Uložit');
  await vidi(s, 'hezké menu');
  assert.match((await ovladej({})).ukoly[0].body, /\/\n\nhezké menu$/);
  await s.close();

  // Bez signálu: stránka se otevře z telefonu, odkaz se neztratí a po obnovení spojení odejde jednou.
  s = await sdilej('https://www.instagram.com/p/ZkouskaBBB2/', { bezSignalu: true });
  await vidi(s, 'Odkaz zůstává v telefonu');
  await snimek(s, '3-bez-signalu');
  await s.close();
  await k.setOffline(false);
  const [prvni, druha] = await Promise.all([nova(), nova()]); // dvě otevřené stránky nesmí odeslat totéž dvakrát
  await Promise.any([nadpis(prvni, 'Zařazeno'), nadpis(druha, 'Zařazeno')]);
  await prvni.waitForTimeout(300);
  assert.equal((await ovladej({})).ukoly.length, 2);
  await druha.close();
  s = prvni;
  await s.reload();

  // Neznámá chyba nesmí zapadnout a odkaz počká.
  await ovladej({ kod: 422, jen: 'POST' });
  await s.getByLabel('Odkaz z Instagramu').fill('https://www.instagram.com/reel/ZkouskaCCC3/');
  await klikni(s, 'Zařadit');
  await vidi(s, 'GitHub vrátil chybu 422.');
  await s.evaluate(() => dispatchEvent(new Event('online')));
  await s.waitForTimeout(400);
  await vidi(s, 'GitHub vrátil chybu 422.'); // načtený přehled nesmí hlášku o odkazu smazat
  await klikni(s, 'Zahodit');
  await zmizi(s.getByRole('link', { name: 'Reel ZkouskaCCC3' }));
  await ovladej({ kod: 200 });

  // Vrátit jde jen to, na čem počítač ještě nezačal.
  await klikni(s, 'Vrátit');
  await zmizi(s.getByRole('link', { name: 'Reel ZkouskaBBB2' }));
  await nadpis(s, 'Čeká 1 odkaz.');
  assert.equal((await ovladej({})).ukoly[0].state, 'closed');
  await ovladej({ cislo: 1, stitek: 'zpracovává se' });
  await klikni(s, 'Vrátit');
  await nadpis(s, 'Zpracovává se');
  assert.equal((await ovladej({})).ukoly[1].state, 'open');

  // Neplatný klíč: odkaz počká na nový.
  await ovladej({ kod: 401 });
  await s.getByLabel('Odkaz z Instagramu').fill('https://www.instagram.com/reel/ZkouskaCCC3/');
  await klikni(s, 'Zařadit');
  await vidi(s, 'Klíč přestal platit.');
  await ovladej({ kod: 200 });
  await vlozKlic(s);
  await s.getByRole('link', { name: 'Reel ZkouskaCCC3' }).waitFor();
  await s.close();

  // Nepoužitelný odkaz se ukáže jako text a do fronty nejde.
  s = await sdilej('https://www.instagram.com/share/reel/BAabcdefg/ <img src=x onerror=alert(1)>');
  await vidi(s, '<img src=x onerror=alert(1)>');
  await vidi(s, 'Otevři ho v prohlížeči');
  assert.equal((await ovladej({})).ukoly.length, 3);
  await s.close();

  // Plný přehled v různých velikostech.
  await ovladej({ cislo: 1, stitek: 'hotovo', zprava: 'Reel od nekdo.jiny\nNalezené rady: 10\noddt-web: nové 6, už tam bylo 4' });
  await ovladej({ novy: { body: 'https://www.instagram.com/p/ZkouskaDDD4/', labels: ['chyba'], minut: 1500 } });
  await ovladej({ cislo: 4, stitek: 'chyba', zprava: 'Nepovedlo se: reel je soukromý nebo smazaný.' });
  await ovladej({ novy: { body: 'https://www.instagram.com/p/ZkouskaEEE5/\n\nplynulé přechody mezi stránkami', labels: ['zpracovává se'], minut: 6 } });
  await ovladej({ novy: { body: 'https://www.instagram.com/p/ZkouskaFFF6/', labels: ['duplicita'], minut: 3000 } });
  await ovladej({ cislo: 6, stitek: 'duplicita', zprava: 'Tenhle reel už zpracovaný je.\nNalezené rady: 12' });
  s = await nova();
  await nadpis(s, 'Nepovedlo se');
  await snimek(s, '4-prehled');
  await s.emulateMedia({ colorScheme: 'dark' });
  await snimek(s, '5-prehled-tmavy');
  await s.emulateMedia({ colorScheme: 'light' });
  for (const [width, height] of [[1280, 800], [320, 640]]) {
    const jiny = await prohlizec.newContext({ viewport: { width, height }, locale: 'cs-CZ', storageState: await k.storageState() });
    const w = await jiny.newPage();
    await w.goto(ADRESA);
    await nadpis(w, 'Nepovedlo se');
    await snimek(w, `6-sirka-${width}`);
    assert.ok(await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `přetéká při šířce ${width}`);
    await jiny.close();
  }
  await klikni(s, 'Zkusit znovu');
  await zmizi(s.getByRole('heading', { name: 'Nepovedlo se' }));
  await s.waitForTimeout(1700);
  await s.evaluate(() => dispatchEvent(new Event('online')));
  await s.waitForTimeout(400);
  assert.equal(await s.getByRole('heading', { name: 'Nepovedlo se' }).count(), 0);
  assert.deepEqual((await ovladej({})).ukoly[2].labels, [{ name: 'fronta' }]);
  assert.deepEqual(chyby, []);
});
