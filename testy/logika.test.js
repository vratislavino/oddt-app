import assert from 'node:assert/strict';
import test from 'node:test';
import { BezSpojeni, NeplatnyKlic, github } from '../github.js';
import { precti } from '../odkaz.js';
import { prehled, shrnuti, spoj } from '../prehled.js';

const RANO = new Date(2027, 0, 4, 9, 0);
const pred = (minut) => new Date(RANO - minut * 60e3).toISOString();
const ukol = (number, stitky, zmena = {}) => ({
  number, state: 'open', body: 'https://www.instagram.com/p/ZkouskaAAA1/', user: { login: 'vratislavino' },
  labels: stitky.map((name) => ({ name })), created_at: pred(10), updated_at: pred(10), ...zmena,
});
const komentar = (cislo, body, type = 'User', minut = 600) => ({ issue_url: `https://api.github.com/repos/v/oddt/issues/${cislo}`, body, user: { type }, created_at: pred(minut) });

test('odkaz se pozná ve všech tvarech a sledovací část zmizí', () => {
  for (const text of [
    'https://www.instagram.com/reel/ZkouskaAAA1/?igsh=MTc4bmFk', 'Podívej se: https://www.instagram.com/reel/ZkouskaAAA1/?igsh=x\nposláno z telefonu',
    'https://instagram.com/reels/ZkouskaAAA1', 'https://www.instagram.com/p/ZkouskaAAA1/', 'https://www.instagram.com/nekdo.jiny/reel/ZkouskaAAA1/', 'http://m.instagram.com/tv/ZkouskaAAA1/#a',
  ]) assert.deepEqual(precti(text), { kod: 'ZkouskaAAA1' }, text);
});

test('co není odkaz na reel, dostane vysvětlení', () => {
  assert.match(precti('https://www.instagram.com/share/reel/BAabcdefg/').chyba, /zkrácený/);
  for (const text of [
    'ahoj', 'https://www.instagram.com/nekdo/', 'https://instagram.com.zlo.cz/reel/ZkouskaEEE5/', 'https://www.youtube.com/shorts/ZkouskaEEE5',
    'https://www.instagram.com/reel/abc;rm/', 'https://zly.example/?u=instagram.com/reel/ZkouskaAAA1',
  ]) assert.match(precti(text).chyba, /není odkaz/, text);
  assert.match(precti('  ').chyba, /Nepřišel/);
});

const odpovez = (status, data = {}, hlavicky = {}) => async () => new Response(JSON.stringify(data), { status, headers: hlavicky });

test('zařazení založí úkol jen s čistým odkazem a štítkem', async () => {
  let videl;
  const posli = async (adresa, volby) => { videl = { adresa, ...volby }; return Response.json({ number: 5, labels: [{ name: 'fronta' }] }); };
  assert.equal((await github('tajny', posli).zarad('ZkouskaAAA1')).number, 5);
  assert.equal(videl.adresa, 'https://api.github.com/repos/vratislavino/oddt/issues');
  assert.equal(videl.headers.Authorization, 'Bearer tajny');
  assert.deepEqual(JSON.parse(videl.body), { title: 'Reel ZkouskaAAA1', body: 'https://www.instagram.com/p/ZkouskaAAA1/', labels: ['fronta'] });
});

test('chyby se dělí na neplatný klíč a výpadek', async () => {
  const pripady = [
    [odpovez(401), NeplatnyKlic], [odpovez(404), NeplatnyKlic], [odpovez(403), NeplatnyKlic], [odpovez(201, { labels: [] }), NeplatnyKlic],
    [odpovez(503), BezSpojeni], [odpovez(403, { message: 'You have exceeded a secondary rate limit.' }), BezSpojeni], [odpovez(403, {}, { 'x-ratelimit-remaining': '0' }), BezSpojeni], [async () => { throw new TypeError('Failed to fetch'); }, BezSpojeni],
  ];
  for (const [posli, druh] of pripady) await assert.rejects(github('tajny', posli).zarad('ZkouskaAAA1'), (e) => e instanceof druh && !e.message.includes('tajny'));
});

test('vrátit jde jen odkaz, na kterém počítač ještě nezačal', async () => {
  const volani = [];
  const api = (stitek) => github('k', async (_, { method, body }) => { volani.push([method, body]); return Response.json({ labels: [{ name: stitek }] }); });
  assert.equal((await api('zpracovává se').vrat(3)).labels[0].name, 'zpracovává se');
  assert.equal(volani.length, 1);
  await api('fronta').vrat(3);
  assert.deepEqual(JSON.parse(volani[2][1]), { labels: [], state: 'closed', state_reason: 'not_planned' });
});

test('přehled rozdělí úkoly a ke každému najde zprávu programu', () => {
  const p = prehled([
    ukol(9, ['fronta'], { body: 'https://www.instagram.com/p/ZkouskaAAA1/\n\nhezké menu' }), ukol(8, ['zpracovává se']), ukol(7, ['chyba']),
    ukol(6, ['hotovo'], { state: 'closed' }), ukol(5, ['duplicita'], { state: 'closed' }), ukol(4, [], { state: 'closed' }),
    ukol(3, ['pozor'], { body: 'Claude není přihlášený.' }), ukol(2, ['fronta'], { user: { login: 'cizi' } }), ukol(1, ['chyba'], { state: 'closed' }),
  ], [komentar(6, '@vratislavino Rady: 3', 'Bot'), komentar(6, 'Rady: 3'), komentar(6, 'starší'), komentar(7, 'Nejde stáhnout.')], RANO);
  assert.deepEqual([p.ceka, p.pracuje, p.chyba, p.hotovo].map((s) => s.map((u) => u.cislo)), [[9], [8], [7], [6, 5]]);
  assert.equal(p.ceka[0].poznamka, 'hezké menu');
  assert.deepEqual([p.hotovo[0].zprava, p.hotovo[1].duplicita, p.chyba[0].zprava], ['Rady: 3', true, 'Nejde stáhnout.']);
  assert.deepEqual(p.pozor, ['Claude není přihlášený.']);
  assert.equal(p.dlouho, false);
});

test('na dlouhé čekání upozorní, ale ne kvůli večerní výrobě videí', () => {
  const stary = (ted) => prehled([ukol(1, ['fronta'], { created_at: new Date(ted - 61 * 60e3).toISOString() })], [], ted).dlouho;
  assert.deepEqual([RANO, new Date(2027, 0, 4, 19, 45), new Date(2027, 0, 4, 21, 5), new Date(2027, 0, 4, 21, 15)].map(stary), [true, false, false, true]);
});

test('na dlouhé čekání upozorní i při limitu Clauda, ale ne když počítač zpracovává jiné odkazy', () => {
  // Při limitu program štítek každou půlhodinu přehodí tam a zpátky, čas poslední změny je proto pořád čerstvý.
  const dlouho = [ukol(1, ['fronta'], { created_at: pred(500), updated_at: pred(5) })];
  assert.equal(prehled(dlouho, [], RANO).dlouho, true);
  assert.equal(prehled(dlouho, [komentar(7, 'Nalezené rady: 3', 'User', 20)], RANO).dlouho, false);
  assert.equal(prehled(dlouho, [komentar(1, 'Nepovedlo se', 'User', 400)], RANO).dlouho, false, 'čerstvé Zkusit znovu');
});

test('otevřené úkoly se načtou, i když je překryje mnoho novějších', async () => {
  const posli = async (adresa) => Response.json(new URL(adresa).searchParams.get('state') === 'open' ? [ukol(1, ['chyba'])] : [ukol(60, ['hotovo'], { state: 'closed' })]);
  assert.deepEqual((await github('k', posli).ukoly()).map((u) => u.number), [60, 1]);
});

test('čerstvá změna platí, dokud ji GitHub neukáže v seznamu', () => {
  const novy = ukol(2, ['fronta'], { updated_at: pred(0) });
  assert.deepEqual(spoj([ukol(1, ['hotovo'])], [novy]).map((u) => u.number), [2, 1]);
  assert.equal(spoj([ukol(2, ['chyba'])], [novy])[0], novy);
  const vraceny = { ...novy, labels: [] };
  assert.equal(spoj([novy], [novy, vraceny])[0], vraceny, 'dvě změny ve stejné sekundě');
  const novejsi = ukol(2, ['hotovo'], { updated_at: pred(-1) });
  assert.equal(spoj([novejsi], [novy])[0], novejsi);
});

test('shrnutí česky skloňuje', () => {
  const s = (ceka, pracuje = 0) => shrnuti({ ceka: Array(ceka).fill(0), pracuje: Array(pracuje).fill(0) }).replaceAll('\u00a0', ' ');
  assert.deepEqual([s(0), s(1), s(3), s(5), s(0, 1), s(2, 1)], ['Fronta je prázdná.', 'Čeká 1 odkaz.', 'Čekají 3 odkazy.', 'Čeká 5 odkazů.', 'Zpracovává se 1 reel.', 'Zpracovává se 1 reel.\nČekají 2 odkazy.']);
});
