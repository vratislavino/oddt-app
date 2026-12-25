// Stejná pravidla jako worker/oddt/odkazy.py v repozitáři oddt. Sledovací část adresy (igsh) se zahazuje.
const ODKAZ = /https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:(?!share\/)[A-Za-z0-9_.]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]{5,40})(?=[/?#\s]|$)/;
const ZKRACENY = /https?:\/\/(?:www\.)?instagram\.com\/share\//;

export const adresa = (kod) => `https://www.instagram.com/p/${kod}/`;

/** Vrátí { kod }, nebo { chyba } s vysvětlením pro uživatele. */
export function precti(text) {
  const nalez = ODKAZ.exec(text);
  if (nalez) return { kod: nalez[1] };
  if (ZKRACENY.test(text)) return { chyba: 'Instagram poslal zkrácený odkaz a z něj se reel poznat nedá. Otevři ho v prohlížeči a vlož sem adresu, na které skončí.' };
  return { chyba: text.trim() ? 'Tohle není odkaz na reel ani příspěvek na Instagramu.' : 'Nepřišel žádný odkaz.' };
}
