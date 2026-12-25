// Zapíše do sw.js otisky souborů stránky. Bez nich by telefon novou verzi nestáhl.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const koren = new URL('../', import.meta.url);
const otisk = (data) => createHash('sha256').update(data).digest('hex');
export const zapsany = readFileSync(new URL('sw.js', koren), 'utf8');
const sOtisky = zapsany.replace(/^  '(.+)': '\w*',$/gm, (_, soubor) => `  '${soubor}': '${otisk(readFileSync(new URL(soubor, koren)))}',`);
const VERZE = /const VERZE = '\w*';/;
export const spravny = sOtisky.replace(VERZE, `const VERZE = '${otisk(sOtisky.replace(VERZE, '')).slice(0, 12)}';`);

if (process.argv[1] === new URL(import.meta.url).pathname) writeFileSync(new URL('sw.js', koren), spravny);
