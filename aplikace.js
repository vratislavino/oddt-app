import { NeplatnyKlic, github } from './github.js';
import { REPO } from './nastaveni.js';
import { adresa, precti } from './odkaz.js';
import { prehled, shrnuti, spoj } from './prehled.js';
import { pridej, smaz, vsechny } from './uloziste.js';

const KLIC = 'oddt-klic';
const OBNOVA = 20e3;
const $ = (id) => document.getElementById(id);

let gh = localStorage.getItem(KLIC) && github(localStorage.getItem(KLIC));
let nacteno = null; // poslední { ukoly, komentare } z GitHubu
let vTelefonu = []; // odkazy, které ještě neodešly
const potize = { odeslani: '', nacteni: '' }; // proč se nepovedlo odeslat odkaz a načíst nebo změnit přehled
let neznamy = null; // sdílení, ve kterém není použitelný odkaz
let chybaKlice = '';
const mistni = []; // úkoly tak, jak je GitHub vrátil po změně
const nove = new Set(); // zařazené od otevření stránky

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
    className: 'pole',
    onsubmit: async (e) => {
      e.preventDefault();
      ulozit.disabled = true;
      if (await zmen(() => gh.popis(u.cislo, u.kod, pole.value.trim()))) {
        formular.remove();
        vykresli();
      }
      ulozit.disabled = false;
    },
  }, pole, ulozit);
  tlacitkoPoznamky.closest('.radek').append(formular);
  tlacitkoPoznamky.closest('.akce').remove();
  pole.focus();
}

function vykresli() {
  const potiz = potize.odeslani || potize.nacteni;
  $('klic').hidden = Boolean(gh);
  $('obsah').hidden = !gh;
  if (chybaKlice) $('proc-klic').textContent = `${chybaKlice}${vTelefonu.length ? ' Odkaz zatím počká v telefonu.' : ''}`;
  else if (vTelefonu.length) $('proc-klic').textContent = 'Odkaz je v telefonu a do fronty odejde, jakmile vložíš klíč. Klíč zůstane jen v tomhle zařízení.';
  const p = nacteno && prehled(spoj(nacteno.ukoly, mistni), nacteno.komentare, new Date());

  const hlasky = [
    neznamy && prvek('div', { className: 'hlaska' }, `${neznamy.chyba}\n${neznamy.text}\n`, tlacitko('Rozumím', () => { neznamy = null; vykresli(); })),
    ...(p?.pozor ?? []).map((textContent) => prvek('div', { className: 'hlaska', textContent })),
    p?.dlouho && prvek('div', { className: 'hlaska', textContent: 'Odkaz čeká přes hodinu. Počítač nejspíš neběží, nebo program čeká na další pokus či na obnovení limitu Clauda.' }),
    potiz && prvek('div', { className: 'hlaska', textContent: potize.odeslani ? `${potiz} Odkaz zůstává v telefonu a odejde sám, až to půjde a stránka bude otevřená.` : `${potiz} Zkus to za chvíli znovu.` }),
  ].filter(Boolean);
  // Čtečka obrazovky hlášky předčítá při každé výměně, proto jen při skutečné změně.
  if (hlasky.map((h) => h.textContent).join() !== [...$('hlasky').children].map((h) => h.textContent).join()) $('hlasky').replaceChildren(...hlasky);

  const zarazeno = Boolean(p?.ceka.some((u) => nove.has(u.cislo)));
  const stav = !gh ? 'ODDT' : zarazeno ? 'Zařazeno' : p ? shrnuti(p) : potiz ? 'Nejde načíst' : 'Načítám…';
  if ($('stav').textContent !== stav) $('stav').textContent = stav;
  document.body.classList.toggle('zarazeno', Boolean(gh) && zarazeno);

  if ($('seznamy').querySelector('form')) return; // rozepsaná poznámka se nesmí ztratit
  $('seznamy').replaceChildren(...[
    sekce('Čeká', [
      ...vTelefonu.map((s) => radek({ kod: precti(s.text).kod, kdy: new Date(s.kdy), zprava: potize.odeslani ? 'Čeká v telefonu.' : 'Odesílá se…' }, potize.odeslani && [tlacitko('Zahodit', () => smaz(s.id).then(nactiTelefon).then(vykresli))])),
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
  ].filter(Boolean));
}

/** Vrátí, jestli se povedlo. Žádná chyba nesmí zapadnout, jinak by odkaz tiše zůstal viset. */
async function hlidej(co, druh = 'nacteni') {
  let povedloSe = false;
  try {
    await co();
    potize[druh] = chybaKlice = '';
    povedloSe = true;
  } catch (chyba) {
    if (chyba instanceof NeplatnyKlic) {
      gh = null;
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
  vTelefonu = [];
  for (const s of await vsechny()) {
    const { chyba } = precti(s.text);
    if (chyba) {
      neznamy = { chyba, text: s.text };
      await smaz(s.id);
    } else vTelefonu.push(s);
  }
}

/** Zámek, aby stejný odkaz neodešel dvakrát, když je stránka otevřená víckrát. */
const odesli = () => navigator.locks.request('odesilani', () => hlidej(async () => {
  await nactiTelefon();
  vykresli();
  while (gh && vTelefonu.length) {
    const [s] = vTelefonu;
    const ukol = await gh.zarad(precti(s.text).kod);
    await smaz(s.id);
    vTelefonu.shift();
    mistni.push(ukol);
    nove.add(ukol.number);
    nacteno ??= { ukoly: [], komentare: [] };
    vykresli();
  }
}, 'odeslani'));

const obnov = () => odesli().then(nacti);

$('vlozit').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('odkaz').value;
  e.target.reset();
  neznamy = null;
  await pridej(text);
  await odesli();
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
  await obnov();
});

$('vymenit').addEventListener('click', () => {
  gh = null;
  vykresli();
  $('klic-pole').focus();
});

$('novy-klic').href = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'oddt-telefon', description: `Zařazování odkazů do ${REPO}`, expires_in: 365, issues: 'write' })}`;

navigator.serviceWorker?.register('sw.js', { type: 'module', updateViaCache: 'none' });
addEventListener('online', obnov);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && obnov());
setInterval(() => document.visibilityState === 'visible' && $('seznamy').childElementCount && obnov(), OBNOVA);
obnov();
