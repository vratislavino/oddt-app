import { VLASTNIK } from './nastaveni.js';
import { precti } from './odkaz.js';

const HODINA = 3600e3;
const HOTOVYCH = 20;
const STAVY = { fronta: 'ceka', 'zpracovává se': 'pracuje', chyba: 'chyba', hotovo: 'hotovo', duplicita: 'hotovo' };

/**
 * GitHub ukazuje změny v seznamu až po několika sekundách. Do té doby platí odpověď, kterou stránka dostala při změně.
 * Časy jsou na celé sekundy, při shodě proto platí ta pozdější odpověď.
 */
export function spoj(seznam, mistni) {
  const podleCisla = new Map(seznam.map((u) => [u.number, u]));
  for (const u of mistni) {
    const ze = podleCisla.get(u.number);
    if (!ze || ze.updated_at <= u.updated_at) podleCisla.set(u.number, u);
  }
  return [...podleCisla.values()].sort((a, b) => b.number - a.number);
}

/** Večer počítač vyrábí videa a frontu nechává stát, čekání tedy nic neznamená. */
const vyrabiVidea = (ted) => {
  const minut = ted.getHours() * 60 + ted.getMinutes();
  return minut >= 18 * 60 + 30 && minut < 21 * 60 + 10;
};

export function prehled(ukoly, komentare, ted) {
  const zpravy = new Map();
  let pocitacZije = false;
  for (const k of komentare) {
    const cislo = Number(k.issue_url.split('/').pop());
    // Robot zprávu programu jen opakuje, aby přišlo upozornění.
    if (k.user.type === 'Bot') continue;
    if (!zpravy.has(cislo)) zpravy.set(cislo, k.body);
    if (ted - new Date(k.created_at) < HODINA) pocitacZije = true;
  }
  const ven = { pozor: [], ceka: [], pracuje: [], chyba: [], hotovo: [], dlouho: false };
  for (const u of ukoly) {
    if (u.user.login !== VLASTNIK || u.pull_request) continue;
    const stitky = u.labels.map((s) => s.name);
    if (stitky.includes('pozor') && u.state === 'open') ven.pozor.push(u.body ?? '');
    const stitek = stitky.find((s) => s in STAVY);
    const stav = STAVY[stitek];
    if (!stav || (stav !== 'hotovo' && u.state !== 'open')) continue;
    const { kod } = precti(u.body ?? '');
    ven[stav].push({
      cislo: u.number, kod: kod ?? null, kdy: new Date(u.created_at), duplicita: stitek === 'duplicita',
      poznamka: (u.body ?? '').split('\n').slice(1).join('\n').trim(),
      zprava: ['chyba', 'hotovo'].includes(stav) ? zpravy.get(u.number) ?? '' : '',
    });
    // Při limitu Clauda program štítek každou půlhodinu přehodí tam a zpátky. Čekání se proto počítá od zařazení,
    // u opakovaného odkazu (už má zprávu) od poslední změny.
    const odKdy = stav === 'ceka' && !zpravy.has(u.number) ? u.created_at : u.updated_at;
    if (['ceka', 'pracuje'].includes(stav) && ted - new Date(odKdy) > HODINA && !pocitacZije && !vyrabiVidea(ted)) ven.dlouho = true;
  }
  ven.hotovo = ven.hotovo.slice(0, HOTOVYCH);
  return ven;
}

/** Jedna věta, ze které je vidět, jestli se něco děje. */
export function shrnuti({ ceka, pracuje }) {
  const pocet = (n) => (n === 1 ? 'Čeká 1\u00a0odkaz' : n < 5 ? `Čekají ${n}\u00a0odkazy` : `Čeká ${n}\u00a0odkazů`);
  if (pracuje.length) return ceka.length ? `Zpracovává se 1\u00a0reel.\n${pocet(ceka.length)}.` : 'Zpracovává se 1\u00a0reel.';
  return ceka.length ? `${pocet(ceka.length)}.` : 'Fronta je prázdná.';
}
