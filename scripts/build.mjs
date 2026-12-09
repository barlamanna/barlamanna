#!/usr/bin/env node
// Génère dist/ à partir de data/. Refuse de construire si la validation échoue.
// Usage : npm run build
// Variables : BARLAMANNA_VERSION (défaut : date du jour + "-local"),
//             BARLAMANNA_TODAY (date de référence pour « en fonction », défaut : aujourd'hui UTC).
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { buildOutputs } from './lib/build.mjs';
import { checkConsistency, checkSchemas } from './lib/checks.mjs';
import { loadDataset, ROOT } from './lib/load.mjs';
import { loadValidators } from './lib/schemas.mjs';

const now = new Date();
const today = process.env.BARLAMANNA_TODAY ?? now.toISOString().slice(0, 10);
const version = process.env.BARLAMANNA_VERSION ?? `${today.replaceAll('-', '.')}-local`;

const dataset = await loadDataset();
const validators = await loadValidators();
const schemaProblems = checkSchemas(dataset, validators);
const problems = schemaProblems.some((p) => p.level === 'error')
  ? schemaProblems
  : [...schemaProblems, ...checkConsistency(dataset)];
const errors = problems.filter((p) => p.level === 'error');
if (errors.length > 0) {
  for (const p of errors) console.error(`✗ ${p.file} : ${p.message}`);
  console.error('Build annulé : corriger les erreurs (npm run validate).');
  process.exit(1);
}

const outputs = buildOutputs(dataset, { version, generatedAt: now.toISOString(), today });

const distDir = path.join(ROOT, 'dist');
await rm(distDir, { recursive: true, force: true });
for (const [file, content] of outputs) {
  const target = path.join(distDir, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content);
}
// GitHub Pages : servir les fichiers tels quels, sans Jekyll.
await writeFile(path.join(distDir, '.nojekyll'), '');

console.log(`dist/ : ${outputs.size} fichiers, version ${version}`);
