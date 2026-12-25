// Zapíše do sw.js otisk souborů stránky. Bez nového otisku by telefon novou verzi nestáhl.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const koren = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', koren), 'utf8');
const soubory = JSON.parse(/const SOUBORY = (\[.*\]);/.exec(sw)[1].replaceAll("'", '"'));
const bezVerze = sw.replace(/const VERZE = '.*';/, '');
const otisk = createHash('sha256').update(bezVerze);
for (const s of soubory) otisk.update(readFileSync(new URL(s, koren)));
export const verze = otisk.digest('hex').slice(0, 12);
export const zapsana = /const VERZE = '(.*)';/.exec(sw)[1];

if (process.argv[1] === new URL(import.meta.url).pathname) writeFileSync(new URL('sw.js', koren), sw.replace(/const VERZE = '.*';/, `const VERZE = '${verze}';`));
