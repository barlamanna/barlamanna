import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import Ajv2020Module from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';

import { ROOT } from './load.mjs';

const Ajv2020 = Ajv2020Module.default ?? Ajv2020Module;
const addFormats = addFormatsModule.default ?? addFormatsModule;

const SCHEMA_DIR = path.join(ROOT, 'schema');

/** Le schéma qui valide chaque type de fichier de data/. */
const SCHEMA_FOR_KIND = {
  person: 'person.schema.json',
  organization: 'organization.schema.json',
  memberships: 'memberships.schema.json',
  areas: 'areas.schema.json',
  terms: 'terms.schema.json',
};

export async function loadValidators(schemaDir = SCHEMA_DIR) {
  // strictRequired désactivé : les règles conditionnelles (if/then) exigent des
  // champs déclarés au niveau de l'objet, ce que le mode strict refuse.
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
  addFormats(ajv);
  const schemas = {};
  for (const name of (await readdir(schemaDir)).filter((n) => n.endsWith('.schema.json'))) {
    const schema = JSON.parse(await readFile(path.join(schemaDir, name), 'utf8'));
    ajv.addSchema(schema);
    schemas[name] = schema;
  }
  const validators = {};
  for (const [kind, name] of Object.entries(SCHEMA_FOR_KIND)) {
    validators[kind] = ajv.getSchema(schemas[name].$id);
  }
  return validators;
}
