#!/usr/bin/env node
// Vérifie que les liens de sources des fichiers modifiés répondent.
// Certains sites officiels refusent les requêtes automatiques : un échec est
// signalé au relecteur, il ne bloque pas (sauf avec --strict).
// Usage : node scripts/check-sources.mjs <révision de base> [--strict]
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const base = process.argv[2];
const strict = process.argv.includes('--strict');
if (!base) {
  console.error('Usage : node scripts/check-sources.mjs <révision de base> [--strict]');
  process.exit(2);
}

const changed = execFileSync(
  'git',
  ['diff', '--name-only', '--diff-filter=AM', `${base}...HEAD`, '--', 'data/'],
  { encoding: 'utf8' },
)
  .split('\n')
  .filter((f) => f.endsWith('.json'));

const urls = new Set();
const walk = (node, key) => {
  if (Array.isArray(node)) node.forEach((child) => walk(child, key));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walk(v, k);
  } else if (typeof node === 'string' && ['url', 'source', 'archive_url'].includes(key) && /^https?:\/\//.test(node)) {
    urls.add(node);
  }
};
for (const file of changed) walk(JSON.parse(await readFile(file, 'utf8')));

const failures = [];
for (const url of [...urls].sort()) {
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': 'barlamanna-source-check (+https://github.com/barlamanna/barlamanna)' },
    });
    if (!response.ok) failures.push(`${response.status} ${url}`);
    await response.body?.cancel();
  } catch (error) {
    failures.push(`${error.name} ${url}`);
  }
}

for (const failure of failures) console.warn(`⚠ source injoignable : ${failure}`);
console.log(`${urls.size} lien(s) vérifié(s) dans ${changed.length} fichier(s), ${failures.length} échec(s).`);
process.exitCode = strict && failures.length > 0 ? 1 : 0;
