import { adresa } from './odkaz.js';
import { API, REPO, VLASTNIK } from './nastaveni.js';
import { spoj } from './prehled.js';

export class NeplatnyKlic extends Error {}
export class BezSpojeni extends Error {}

/** Všechno, co stránka na GitHubu dělá. Klíč smí jen k úkolům v jednom repozitáři. */
export function github(klic, posli = (...a) => fetch(...a)) {
  async function volej(metoda, cesta, data) {
    let odpoved, text;
    try {
      odpoved = await posli(`${API}/repos/${REPO}/${cesta}`, {
        method: metoda,
        headers: { Authorization: `Bearer ${klic}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        body: data && JSON.stringify(data),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      text = await odpoved.text(); // spojení může spadnout i uprostřed odpovědi
    } catch {
      throw new BezSpojeni('GitHub neodpovídá.');
    }
    if (odpoved.ok) return JSON.parse(text);
    const pretizeno = odpoved.status === 429 || /rate limit/i.test(text) || odpoved.headers.get('retry-after') || odpoved.headers.get('x-ratelimit-remaining') === '0';
    if (odpoved.status >= 500 || pretizeno) throw new BezSpojeni('GitHub teď neodpovídá.');
    if (odpoved.status === 401) throw new NeplatnyKlic('Klíč přestal platit.');
    if ([403, 404].includes(odpoved.status)) throw new NeplatnyKlic('Klíč nemá práva k frontě.');
    throw new Error(`GitHub vrátil chybu ${odpoved.status}.`);
  }
  const uprav = (cislo, data) => volej('PATCH', `issues/${cislo}`, data);

  return {
    /** Otevřené zvlášť, jinak by starý nevyřízený odkaz zapadl za padesát novějších. */
    async ukoly() {
      const nacti = (stav, kolik) => volej('GET', `issues?state=${stav}&creator=${VLASTNIK}&sort=created&direction=desc&per_page=${kolik}`);
      return spoj(...await Promise.all([nacti('all', 50), nacti('open', 100)]));
    },
    komentare: () => volej('GET', 'issues/comments?sort=created&direction=desc&per_page=100'),
    async zarad(kod) {
      const ukol = await volej('POST', 'issues', { title: `Reel ${kod}`, body: adresa(kod), labels: ['fronta'] });
      // Bez práva zapisovat GitHub štítek mlčky zahodí a počítač by odkaz nikdy neviděl.
      if (!ukol.labels.some((s) => s.name === 'fronta')) throw new NeplatnyKlic('Klíč nemá práva k frontě.');
      return ukol;
    },
    /** Úkol, který GitHub založil, i když odpověď nedorazila. Vrácené odkazy štítek nemají. */
    async najdi(kod, odKdy) {
      return (await this.ukoly()).find((u) => u.title === `Reel ${kod}` && u.labels.length && new Date(u.created_at) >= odKdy);
    },
    popis: (cislo, kod, poznamka) => uprav(cislo, { body: `${adresa(kod)}\n\n${poznamka}`.trim() }),
    znovu: (cislo) => uprav(cislo, { labels: ['fronta'], state: 'open' }),
    zahod: (cislo) => uprav(cislo, { labels: [], state: 'closed', state_reason: 'not_planned' }),
    /** Když na odkazu počítač mezitím začal pracovat, jen vrátí jeho skutečný stav. */
    async vrat(cislo) {
      const ukol = await volej('GET', `issues/${cislo}`);
      return ukol.labels.some((s) => s.name === 'fronta') ? this.zahod(cislo) : ukol;
    },
  };
}
