#!/usr/bin/env node
// Valide tout data/ : schémas puis cohérence entre fichiers.
// Usage : npm run validate
import { checkConsistency, checkSchemas } from './lib/checks.mjs';
import { loadDataset } from './lib/load.mjs';
import { loadValidators } from './lib/schemas.mjs';

const dataset = await loadDataset();
const validators = await loadValidators();

const schemaProblems = checkSchemas(dataset, validators);
// La cohérence n'a de sens que sur des fichiers conformes.
const problems = schemaProblems.some((p) => p.level === 'error')
  ? schemaProblems
  : [...schemaProblems, ...checkConsistency(dataset)];

const allWarnings = process.argv.includes('--all-warnings');
const errors = problems.filter((p) => p.level === 'error');
const warnings = problems.filter((p) => p.level === 'warning');
const provisionalMsg = 'contient une source provisoire (presse) à confirmer';
const provisionalWarnings = warnings.filter((p) => p.message === provisionalMsg);
const otherWarnings = warnings.filter((p) => p.message !== provisionalMsg);

for (const p of otherWarnings) console.warn(`⚠ ${p.file} : ${p.message}`);
if (allWarnings || provisionalWarnings.length <= 10) {
  for (const p of provisionalWarnings) console.warn(`⚠ ${p.file} : ${p.message}`);
} else {
  console.warn(
    `⚠ ${provisionalWarnings.length} fichier(s) contiennent une source provisoire (presse) à confirmer (--all-warnings pour tout lister)`,
  );
}
for (const p of errors) console.error(`✗ ${p.file} : ${p.message}`);

console.log(
  `${dataset.files.length} fichiers · ${dataset.persons.length} personnes · ` +
    `${dataset.memberships.length} mandats · ${dataset.areas.length} zones · ` +
    `${errors.length} erreur(s), ${warnings.length} avertissement(s)`,
);
process.exitCode = errors.length > 0 ? 1 : 0;
