import { BezSpojeni, NeplatnyKlic, github } from './github.js';
import { DOHLEDANI, OBNOVA, REPO } from './nastaveni.js';
import { adresa, precti } from './odkaz.js';
import { prehled, shrnuti, spoj } from './prehled.js';
import { prepis, pridej, smaz, vsechny } from './uloziste.js';

const KLIC = 'oddt-klic';
const $ = (id) => document.getElementById(id);
const PROC_KLIC = $('proc-klic').textContent;

let gh = localStorage.getItem(KLIC) && github(localStorage.getItem(KLIC));
let nacteno = null; // poslední { ukoly, komentare } z GitHubu
let vTelefonu = []; // odkazy, které ještě neodešly
const potize = { odeslani: '', nacteni: '' }; // proč se nepovedlo odeslat odkaz a načíst nebo změnit přehled
let nepouzitelne = []; // sdílení bez použitelného odkazu, čekají, až je uživatel potvrdí
let chybaKlice = '';
let klicOdmitnut = false;
const mistni = []; // úkoly tak, jak je GitHub vrátil po změně
const nove = new Set(); // zařazené od otevření stránky

const pockej = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Text jde vždy přes textContent, takže obsah z cizích reels nemůže být kód. */
function prvek(znacka, vlastnosti = {}, ...deti) {
  const p = Object.assign(document.createElement(znacka), vlastnosti);
  p.append(...deti.filter(Boolean));
  return p;
}
const tlacitko = (text, onclick) => prvek('button', { type: 'button', className: 'tichy', textContent: text, onclick });

function kdy(cas) {
  const dnes = new Date();
  const hodina = cas.toLocaleTimeString('cs', { hour: 'numeric', minute: '2-digit' });
  if (cas.toDateString() === dnes.toDateString()) return hodina;
  dnes.setDate(dnes.getDate() - 1);
  return cas.toDateString() === dnes.toDateString() ? `včera ${hodina}` : cas.toLocaleDateString('cs', { day: 'numeric', month: 'numeric' });
}

function radek(u, akce) {
  const jmeno = u.kod ? prvek('a', { href: adresa(u.kod), target: '_blank', rel: 'noreferrer', textContent: `Reel ${u.kod}` }) : prvek('span', { textContent: 'Neznámý odkaz' });
  return prvek('li', { className: `radek${nove.has(u.cislo) ? ' novy' : ''}` },
    prvek('div', { className: 'hlavicka' }, jmeno, prvek('time', { dateTime: u.kdy.toISOString(), textContent: kdy(u.kdy) })),
    u.poznamka && prvek('p', { className: 'poznamka', textContent: u.poznamka }),
    u.zprava && prvek('p', { textContent: u.zprava }),
    akce?.length && prvek('div', { className: 'akce' }, ...akce));
}

function sekce(nadpis, radky, trida = '') {
  return radky.length ? prvek('section', { className: trida }, prvek('h2', { textContent: nadpis }), prvek('ul', {}, ...radky)) : null;
}

function upravPoznamku(u, tlacitkoPoznamky) {
  const ulozit = prvek('button', { textContent: 'Uložit' });
  const pole = prvek('input', { value: u.poznamka, ariaLabel: 'Poznámka', maxLength: 300 });
  const formular = prvek('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      ulozit.disabled = true;
      if (await zmen(() => gh.popis(u.cislo, u.kod, pole.value.trim()))) {
        formular.remove();
        vykresli();
      }
      ulozit.disabled = false;
    },
  }, prvek('div', { className: 'pole' }, pole, ulozit), tlacitko('Zrušit', () => { formular.remove(); vykresli(); }));
  tlacitkoPoznamky.closest('.radek').append(formular);
  tlacitkoPoznamky.closest('.akce').remove();
  pole.focus();
}

/** Vymění obsah jen při skutečné změně. Jinak by obnova brala fokus a čtečka by hlášky předčítala dokola. */
function vymen(kam, deti) {
  const novy = kam.cloneNode(false);
  novy.append(...deti.filter(Boolean));
  if (!kam.isEqualNode(novy)) kam.replaceChildren(...novy.childNodes);
}

function vykresli() {
  const potiz = potize.odeslani || potize.nacteni;
  $('klic').hidden = Boolean(gh);
  $('obsah').hidden = !gh;
  $('zpet').hidden = klicOdmitnut || !localStorage.getItem(KLIC);
  $('proc-klic').textContent = chybaKlice ? `${chybaKlice}${vTelefonu.length ? ' Odkaz zatím počká v telefonu.' : ''}`
    : vTelefonu.length ? 'Odkaz je v telefonu a do fronty odejde, jakmile vložíš klíč. Klíč zůstane jen v tomhle zařízení.' : PROC_KLIC;
  const p = nacteno && prehled(spoj(nacteno.ukoly, mistni), nacteno.komentare, new Date());

  vymen($('hlasky'), [
    ...nepouzitelne.map((s) => prvek('div', { className: 'hlaska' }, `${precti(s.text).chyba}\n${s.text}\n`, tlacitko('Rozumím', () => zahodVTelefonu(s.id)))),
    ...(p?.pozor ?? []).map((textContent) => prvek('div', { className: 'hlaska', textContent })),
    p?.dlouho && prvek('div', { className: 'hlaska', textContent: 'Odkaz čeká přes hodinu. Počítač nejspíš neběží, nebo program čeká na další pokus či na obnovení limitu Clauda.' }),
    potiz && prvek('div', { className: 'hlaska', textContent: potize.odeslani && vTelefonu.length ? `${potiz} Odkaz zůstává v telefonu a odejde sám, až to půjde a stránka bude otevřená.` : `${potiz} Zkus to za chvíli znovu.` }),
  ]);

  const zarazeno = Boolean(p?.ceka.some((u) => nove.has(u.cislo)));
  const stav = !gh ? 'ODDT' : zarazeno ? 'Zařazeno' : p ? shrnuti(p) : potiz ? 'Nejde načíst' : 'Načítám…';
  if ($('stav').textContent !== stav) $('stav').textContent = stav;
  document.body.classList.toggle('zarazeno', Boolean(gh) && zarazeno);

  if ($('seznamy').querySelector('form')) return; // rozepsaná poznámka se nesmí ztratit
  vymen($('seznamy'), [
    sekce('Čeká', [
      ...vTelefonu.map((s) => radek({ kod: precti(s.text).kod, kdy: new Date(s.kdy), zprava: potize.odeslani ? 'Čeká v telefonu.' : 'Odesílá se…' }, potize.odeslani && [tlacitko('Zahodit', () => zahodVTelefonu(s.id))])),
      ...(p?.ceka ?? []).map((u) => radek(u, [
        tlacitko('Vrátit', () => zmen(() => gh.vrat(u.cislo))),
        tlacitko(u.poznamka ? 'Upravit poznámku' : 'Přidat poznámku', (e) => upravPoznamku(u, e.currentTarget)),
      ])),
    ]),
    sekce('Zpracovává se', (p?.pracuje ?? []).map((u) => radek(u))),
    sekce('Nepovedlo se', (p?.chyba ?? []).map((u) => radek(u, [
      tlacitko('Zkusit znovu', () => zmen(() => gh.znovu(u.cislo))),
      tlacitko('Zahodit', () => zmen(() => gh.zahod(u.cislo))),
    ])), 'selhalo'),
    sekce('Hotovo', (p?.hotovo ?? []).map((u) => radek(u))),
  ]);
}

/** Vrátí, jestli se povedlo. Žádná chyba nesmí zapadnout, jinak by odkaz tiše zůstal viset. */
async function hlidej(co, druh = 'nacteni') {
  let povedloSe = false;
  try {
    await co();
    potize[druh] = '';
    if (gh) chybaKlice = '';
    povedloSe = true;
  } catch (chyba) {
    if (chyba instanceof NeplatnyKlic) {
      gh = null;
      klicOdmitnut = true;
      chybaKlice = `${chyba.message} Vlož nový.`;
    } else potize[druh] = chyba.message;
  }
  vykresli();
  return povedloSe;
}

const nacti = () => hlidej(async () => {
  if (!gh) return;
  const [ukoly, komentare] = await Promise.all([gh.ukoly(), gh.komentare()]);
  nacteno = { ukoly, komentare };
});

const zmen = (co) => hlidej(async () => { mistni.push(await co()); });

async function nactiTelefon() {
  const vse = await vsechny();
  vTelefonu = vse.filter((s) => precti(s.text).kod);
  nepouzitelne = vse.filter((s) => !precti(s.text).kod);
}

const zahodVTelefonu = (id) => hlidej(async () => {
  await smaz(id);
  await nactiTelefon();
}, 'odeslani').then(odesli);

/** Zařadí odkaz, i když minulý pokus skončil bez odpovědi a GitHub úkol možná založil. */
async function zarad(s) {
  const { kod } = precti(s.text);
  if (s.zkuseno) {
    await pockej(s.zkuseno + DOHLEDANI - Date.now());
    const ukol = await gh.najdi(kod, s.kdy - 60e3); // minuta na rozdíl hodin v telefonu a na GitHubu
    if (ukol) return ukol;
  }
  await prepis({ ...s, zkuseno: Date.now() });
  try {
    return await gh.zarad(kod);
  } catch (chyba) {
    if (!(chyba instanceof BezSpojeni)) await prepis({ ...s, zkuseno: undefined }); // GitHub odmítl, úkol jistě není
    throw chyba;
  }
}

/** Zámek, aby stejný odkaz neodešel dvakrát, když je stránka otevřená víckrát. */
const odesli = () => navigator.locks.request('odesilani', () => hlidej(async () => {
  await nactiTelefon();
  vykresli();
  while (gh && vTelefonu.length) {
    const [s] = vTelefonu;
    const ukol = await zarad(s);
    await smaz(s.id);
    vTelefonu = vTelefonu.filter((x) => x.id !== s.id);
    mistni.push(ukol);
    nove.add(ukol.number);
    nacteno ??= { ukoly: [], komentare: [] };
    vykresli();
  }
}, 'odeslani'));

const obnov = () => odesli().then(nacti);

$('vlozit').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ulozeno = await hlidej(async () => {
    await pridej($('odkaz').value);
    $('vlozit').reset();
  }, 'odeslani');
  if (ulozeno) await odesli();
});

$('klic').addEventListener('submit', async (e) => {
  e.preventDefault();
  const klic = $('klic-pole').value.trim();
  if (!klic.startsWith('github_pat_')) {
    chybaKlice = 'Tohle není klíč z GitHubu, má začínat na github_pat_.';
    vykresli();
    return;
  }
  e.target.reset();
  navigator.storage?.persist?.(); // ať prohlížeč klíč a čekající odkazy sám nesmaže
  localStorage.setItem(KLIC, klic);
  gh = github(klic);
  klicOdmitnut = false;
  await obnov();
});

$('vymenit').addEventListener('click', () => {
  gh = null;
  vykresli();
  $('klic-pole').focus();
});

$('zpet').addEventListener('click', () => {
  gh = github(localStorage.getItem(KLIC));
  chybaKlice = '';
  vykresli();
  obnov();
});

$('novy-klic').href = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'oddt-telefon', description: `Zařazování odkazů do ${REPO}`, expires_in: 365, issues: 'write' })}`;

navigator.serviceWorker?.register('sw.js', { type: 'module', updateViaCache: 'none' });
addEventListener('online', obnov);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && obnov());
setInterval(() => document.visibilityState === 'visible' && gh && obnov(), OBNOVA);
obnov();
