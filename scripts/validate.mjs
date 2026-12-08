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

const errors = problems.filter((p) => p.level === 'error');
const warnings = problems.filter((p) => p.level === 'warning');

for (const p of warnings) console.warn(`⚠ ${p.file} : ${p.message}`);
for (const p of errors) console.error(`✗ ${p.file} : ${p.message}`);

console.log(
  `${dataset.files.length} fichiers · ${dataset.persons.length} personnes · ` +
    `${dataset.memberships.length} mandats · ${dataset.areas.length} zones · ` +
    `${errors.length} erreur(s), ${warnings.length} avertissement(s)`,
);
process.exitCode = errors.length > 0 ? 1 : 0;
