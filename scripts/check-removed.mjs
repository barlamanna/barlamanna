#!/usr/bin/env node
// Un identifiant publié ne disparaît jamais : compare data/ à une révision de base.
// Usage : node scripts/check-removed.mjs origin/main
import { execFileSync } from 'node:child_process';

import { loadDataset } from './lib/load.mjs';

const base = process.argv[2];
if (!base) {
  console.error('Usage : node scripts/check-removed.mjs <révision de base>');
  process.exit(2);
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

/** Tous les identifiants présents dans data/ à la révision donnée. */
function idsAt(revision) {
  const ids = new Set();
  const files = git('ls-tree', '-r', '--name-only', revision, '--', 'data/')
    .split('\n')
    .filter((f) => f.endsWith('.json'));
  for (const file of files) {
    let json;
    try {
      json = JSON.parse(git('show', `${revision}:${file}`));
    } catch {
      continue;
    }
    collect(file, json, ids);
  }
  return ids;
}

function collect(file, json, ids) {
  if (file.startsWith('data/memberships/')) return; // les mandats n'ont pas d'identifiant propre
  for (const item of Array.isArray(json) ? json : [json]) {
    if (item && typeof item.id === 'string') ids.add(item.id);
  }
}

const before = idsAt(base);
const dataset = await loadDataset();
const now = new Set(
  [...dataset.persons, ...dataset.organizations, ...dataset.areas, ...dataset.terms].map((e) => e.value.id),
);

const removed = [...before].filter((id) => !now.has(id)).sort();
if (removed.length > 0) {
  for (const id of removed) {
    console.error(`✗ identifiant publié supprimé ou renommé : ${id}`);
  }
  console.error('Un identifiant publié ne change jamais. Fermez un mandat plutôt que de supprimer une entité.');
  process.exit(1);
}
console.log(`Aucun identifiant supprimé depuis ${base} (${before.size} vérifiés).`);
