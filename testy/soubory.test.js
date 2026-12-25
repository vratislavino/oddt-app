import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { spravny, zapsany } from '../nastroje/verze.js';

const cti = (s) => readFileSync(new URL(`../${s}`, import.meta.url), 'utf8');

test('verze v sw.js odpovídá souborům, jinak spusť `npm run verze`', () => assert.ok(zapsany === spravny));

test('sw.js drží všechny soubory stránky a zná jejich otisky', () => {
  const nacitane = [...(cti('index.html') + cti('aplikace.js') + cti('github.js') + cti('prehled.js')).matchAll(/(?:src|href)="([\w./]+)"|from '\.\/([\w.]+)'/g)].map((m) => m[1] ?? m[2]);
  for (const s of new Set(nacitane)) assert.match(cti('sw.js'), new RegExp(`'${s.replace('.', '\\.')}': '[0-9a-f]{64}'`), s);
});

test('stránka nenačítá nic cizího a smí mluvit jen s GitHubem', () => {
  const html = cti('index.html');
  assert.match(html, /default-src 'none'/);
  assert.deepEqual([...(html + cti('styl.css')).matchAll(/https?:\/\/[^\s"';)]+/g)].map((m) => m[0]), ['https://api.github.com']);
  assert.doesNotMatch(cti('aplikace.js'), /innerHTML|insertAdjacentHTML|document\.write/);
});

test('sdílení nepošle odkaz v adrese a ikony existují', () => {
  const m = JSON.parse(cti('manifest.webmanifest'));
  assert.deepEqual([m.share_target.method, m.share_target.enctype], ['POST', 'multipart/form-data']);
  for (const i of m.icons) assert.ok(existsSync(new URL(`../${i.src}`, import.meta.url)), i.src);
});
