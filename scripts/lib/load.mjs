import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA_DIR = path.join(ROOT, 'data');

/**
 * Charge tout le dossier data/ en un « dataset » :
 *   { files, persons, organizations, areas, memberships, terms }
 * Chaque entrée garde le fichier d'où elle vient (`file`), pour des
 * messages d'erreur qui disent où corriger. Un fichier illisible est gardé
 * dans `files` avec son erreur ; il n'alimente pas les listes.
 */
export async function loadDataset(dataDir = DATA_DIR) {
  const dataset = {
    files: [],
    persons: [],
    organizations: [],
    areas: [],
    memberships: [],
    terms: [],
  };

  const add = async (kind, absPath) => {
    const file = path.relative(path.dirname(dataDir), absPath);
    let json;
    try {
      json = JSON.parse(await readFile(absPath, 'utf8'));
    } catch (error) {
      dataset.files.push({ file, kind, error: `JSON invalide : ${error.message}` });
      return;
    }
    dataset.files.push({ file, kind, json });
    if (kind === 'person') dataset.persons.push({ value: json, file });
    if (kind === 'organization') dataset.organizations.push({ value: json, file });
    if (kind === 'memberships' && Array.isArray(json)) {
      json.forEach((value, index) => dataset.memberships.push({ value, file, index }));
    }
    if (kind === 'areas' && Array.isArray(json)) {
      json.forEach((value, index) => dataset.areas.push({ value, file, index }));
    }
    if (kind === 'terms' && Array.isArray(json)) {
      json.forEach((value, index) => dataset.terms.push({ value, file, index }));
    }
  };

  const dirs = [
    ['persons', 'person'],
    ['organizations', 'organization'],
    ['memberships', 'memberships'],
    ['areas', 'areas'],
  ];
  for (const [dir, kind] of dirs) {
    for (const name of await jsonFilesIn(path.join(dataDir, dir))) {
      await add(kind, path.join(dataDir, dir, name));
    }
  }
  const termsPath = path.join(dataDir, 'terms.json');
  if ((await jsonFilesIn(dataDir)).includes('terms.json')) await add('terms', termsPath);

  return dataset;
}

async function jsonFilesIn(dir) {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && e.name.endsWith('.json'))
      .map((e) => e.name)
      .sort();
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}
