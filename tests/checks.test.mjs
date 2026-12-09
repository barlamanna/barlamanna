import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkConsistency, checkSchemas } from '../scripts/lib/checks.mjs';
import { loadDataset } from '../scripts/lib/load.mjs';
import { loadValidators } from '../scripts/lib/schemas.mjs';
import { fixtureDataset, toDataset } from './fixtures.mjs';

const validators = await loadValidators();
const errorsOf = (problems) => problems.filter((p) => p.level === 'error');

test('le jeu fictif est valide', () => {
  const dataset = toDataset(fixtureDataset());
  assert.deepEqual(errorsOf(checkSchemas(dataset, validators)), []);
  assert.deepEqual(errorsOf(checkConsistency(dataset)), []);
});

test('les données réelles du dépôt sont valides', async () => {
  const dataset = await loadDataset();
  assert.deepEqual(errorsOf(checkSchemas(dataset, validators)), []);
  assert.deepEqual(errorsOf(checkConsistency(dataset)), []);
});

test('schéma : un fait sans source est refusé', () => {
  const data = fixtureDataset();
  delete data.persons[0].sources;
  const problems = errorsOf(checkSchemas(toDataset(data), validators));
  assert.ok(problems.some((p) => p.file === 'data/persons/per_0001.json' && /sources/.test(p.message)));
});

test('schéma : un mandat fermé doit dire pourquoi', () => {
  const data = fixtureDataset();
  data.memberships.per_0002[1].end_date = '2027-01-01';
  const problems = errorsOf(checkSchemas(toDataset(data), validators));
  assert.ok(problems.some((p) => /end_reason/.test(p.message)));
});

test('schéma : un champ inconnu est refusé (faute de frappe)', () => {
  const data = fixtureDataset();
  data.persons[0].gendre = 'female';
  assert.ok(errorsOf(checkSchemas(toDataset(data), validators)).length > 0);
});

test('le nom du fichier doit porter l’identifiant', () => {
  const dataset = toDataset(fixtureDataset());
  dataset.persons[0].file = 'data/persons/per_9999.json';
  assert.ok(errorsOf(checkConsistency(dataset)).some((p) => /doit s'appeler per_0001/.test(p.message)));
});

test('une référence inconnue est refusée', () => {
  const data = fixtureDataset();
  data.memberships.per_0002[1].organization_id = 'org_party_inexistant';
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /organisation inconnu/.test(p.message)));
});

test('jamais plus d’élus que de sièges dans une circonscription', () => {
  const data = fixtureDataset();
  data.memberships.per_0003[0].area_id = 'area_circ_a'; // 3 élus pour 2 sièges
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /3 élus le .* pour 2 sièges/.test(p.message)));
});

test('un remplacement après la fin du mandat précédent est accepté', () => {
  const data = fixtureDataset();
  Object.assign(data.memberships.per_0003[0], {
    area_id: 'area_circ_a',
    start_date: '2027-03-01',
  });
  Object.assign(data.memberships.per_0002[0], {
    end_date: '2027-02-15',
    end_reason: 'government_appointment',
    replaced_by: 'per_0003',
  });
  assert.deepEqual(errorsOf(checkConsistency(toDataset(data))), []);
});

test('jamais plus de sièges occupés que la Chambre n’en compte', () => {
  const data = fixtureDataset();
  data.organizations[0].seats = 2;
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /sièges occupés/.test(p.message)));
});

test('un rôle unique ne peut pas être tenu par deux personnes en même temps', () => {
  const data = fixtureDataset();
  data.memberships.per_0002.push({
    person_id: 'per_0002',
    organization_id: 'org_committee_x',
    role: 'chair',
    start_date: '2026-11-01',
    end_date: null,
    sources: [{ url: 'https://example.org/x', accessed: '2026-12-01' }],
  });
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /chair de org_committee_x déjà tenu/.test(p.message)));
});

test('un député n’a qu’un parti à la fois', () => {
  const data = fixtureDataset();
  data.memberships.per_0001.push({
    person_id: 'per_0001',
    organization_id: 'org_party_b',
    role: 'member',
    start_date: '2026-12-01',
    end_date: null,
    sources: [{ url: 'https://example.org/x', accessed: '2026-12-01' }],
  });
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /deux partis/.test(p.message)));
});

test('une province est couverte en entier par une seule circonscription locale', () => {
  const data = fixtureDataset();
  data.areas.push({ ...data.areas.find((a) => a.id === 'area_circ_a'), id: 'area_circ_a_bis' });
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /plusieurs circonscriptions/.test(p.message)));
});

test('une province ne peut pas être à la fois couverte en entier et découpée', () => {
  const data = fixtureDataset();
  data.areas.find((a) => a.id === 'area_circ_a').covers = ['area_prov_a', 'area_pref_city'];
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /et découpé par/.test(p.message)));
});

test('une province découpée a au moins deux parties', () => {
  const data = fixtureDataset();
  data.areas = data.areas.filter((a) => a.id !== 'area_circ_city_2');
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /n'a qu'une partie/.test(p.message)));
});

test('une province sans circonscription locale est une erreur', () => {
  const data = fixtureDataset();
  data.areas.push({ id: 'area_prov_b', type: 'province', name: { ar: 'إقليم ب', fr: 'Province B' }, parent_id: 'area_reg_test', sources: data.areas[0].sources });
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /aucune circonscription locale/.test(p.message)));
});

test('une circonscription régionale couvre une région', () => {
  const data = fixtureDataset();
  data.areas.find((a) => a.id === 'area_circreg_test').covers = ['area_prov_a'];
  assert.ok(errorsOf(checkConsistency(toDataset(data))).some((p) => /attendu region/.test(p.message)));
});

test('une source provisoire produit un avertissement, pas une erreur', () => {
  const data = fixtureDataset();
  data.persons[0].sources = [{ url: 'https://example.org/presse', accessed: '2026-12-01', provisional: true }];
  const problems = checkConsistency(toDataset(data));
  assert.deepEqual(errorsOf(problems), []);
  assert.ok(problems.some((p) => p.level === 'warning' && p.file === 'data/persons/per_0001.json'));
});

test('schéma : une circonscription locale a covers ou part_of + territory, pas les deux', () => {
  const data = fixtureDataset();
  const c = data.areas.find((a) => a.id === 'area_circ_city_1');
  c.covers = ['area_prov_a'];
  assert.ok(errorsOf(checkSchemas(toDataset(data), validators)).length > 0);
  delete c.covers;
  delete c.territory;
  assert.ok(errorsOf(checkSchemas(toDataset(data), validators)).length > 0);
});

test('replaced_by ne peut pas désigner la même personne ni un mandat ouvert', () => {
  const selfData = fixtureDataset();
  Object.assign(selfData.memberships.per_0002[0], {
    end_date: '2027-02-15',
    end_reason: 'resignation',
    replaced_by: 'per_0002',
  });
  assert.ok(errorsOf(checkConsistency(toDataset(selfData))).some((p) => /même personne/.test(p.message)));

  const openData = fixtureDataset();
  openData.memberships.per_0002[0].replaced_by = 'per_0003';
  assert.ok(errorsOf(checkConsistency(toDataset(openData))).some((p) => /end_date/.test(p.message)));
});

test('schéma : une circonscription nationale a seats sans parent_id ni covers', () => {
  const data = fixtureDataset();
  const nat = {
    id: 'area_circ_nationale',
    type: 'constituency_national',
    name: { ar: 'الدائرة الانتخابية الوطنية', fr: 'Circonscription électorale nationale' },
    seats: 90,
    sources: [{ url: 'https://example.org/lo', accessed: '2026-12-09' }],
  };
  data.areas.push(nat);
  assert.deepEqual(errorsOf(checkSchemas(toDataset(data), validators)), []);
  assert.deepEqual(errorsOf(checkConsistency(toDataset(data))), []);
  nat.parent_id = 'area_reg_a';
  assert.ok(errorsOf(checkSchemas(toDataset(data), validators)).length > 0);
});
