import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildOutputs } from '../scripts/lib/build.mjs';
import { fixtureDataset, toDataset } from './fixtures.mjs';

const options = { version: '2026.12.08-test', generatedAt: '2026-12-08T00:00:00.000Z', today: '2026-12-08' };
const read = (outputs, file) => JSON.parse(outputs.get(`v1/${file}`));

test('les fichiers attendus sont produits', () => {
  const outputs = buildOutputs(toDataset(fixtureDataset()), options);
  for (const file of ['meta.json', 'all.json', 'current/deputies.json', 'areas.json', 'all.csv', 'persons/per_0001.json']) {
    assert.ok(outputs.has(`v1/${file}`), file);
  }
  const meta = read(outputs, 'meta.json');
  assert.equal(meta.version, '2026.12.08-test');
  assert.equal(meta.current_term.id, 'term_12');
  assert.equal(meta.counts.current_deputies, 3);
});

test('un député en fonction a sa circonscription, sa région, son parti, son groupe et ses rôles', () => {
  const { deputies } = read(buildOutputs(toDataset(fixtureDataset()), options), 'current/deputies.json');
  const d = deputies.find((x) => x.id === 'per_0001');
  assert.equal(d.constituency.id, 'area_circ_a');
  assert.equal(d.region.id, 'area_reg_test');
  assert.equal(d.party.id, 'org_party_a');
  assert.equal(d.group.id, 'org_group_a');
  assert.deepEqual(
    d.positions.map((p) => [p.organization.id, p.role]),
    [['org_committee_x', 'chair']],
  );
});

test('un député dont le siège est fermé n’est plus en fonction', () => {
  const data = fixtureDataset();
  Object.assign(data.memberships.per_0002[0], { end_date: '2026-11-30', end_reason: 'resignation' });
  const { deputies } = read(buildOutputs(toDataset(data), options), 'current/deputies.json');
  assert.deepEqual(deputies.map((d) => d.id), ['per_0001', 'per_0003']);
});

test('un rôle qui commence plus tard n’apparaît pas encore', () => {
  const data = fixtureDataset();
  data.memberships.per_0001[3].start_date = '2027-01-01';
  const { deputies } = read(buildOutputs(toDataset(data), options), 'current/deputies.json');
  assert.deepEqual(deputies.find((d) => d.id === 'per_0001').positions, []);
});

test('la correspondance province → circonscription propose un choix pour les provinces découpées', () => {
  const areas = read(buildOutputs(toDataset(fixtureDataset()), options), 'areas.json');
  assert.deepEqual(areas.province_to_constituency, {
    area_pref_city: { choose: ['area_circ_city_1', 'area_circ_city_2'] },
    area_prov_a: 'area_circ_a',
  });
  assert.deepEqual(areas.province_to_regional_constituency, {
    area_pref_city: 'area_circreg_test',
    area_prov_a: 'area_circreg_test',
  });
});

test('le CSV a un en-tête, une ligne par député et lit l’arabe dans Excel', () => {
  const csv = buildOutputs(toDataset(fixtureDataset()), options).get('v1/all.csv');
  assert.ok(csv.startsWith('﻿id,name_ar,name_fr'));
  assert.equal(csv.trim().split('\n').length, 4);
});

test('le build est déterministe', () => {
  const a = buildOutputs(toDataset(fixtureDataset()), options);
  const b = buildOutputs(toDataset(fixtureDataset()), options);
  assert.deepEqual([...a.entries()], [...b.entries()]);
});

test('le logo d’un parti est exposé dans current/deputies.json', () => {
  const data = fixtureDataset();
  const logo = { url: 'https://example.org/logo.png', source: 'https://example.org/wiki', license: 'CC-BY-SA-4.0' };
  data.organizations.find((o) => o.id === 'org_party_a').image = logo;
  const { deputies } = read(buildOutputs(toDataset(data), options), 'current/deputies.json');
  assert.deepEqual(deputies.find((d) => d.id === 'per_0001').party.image, logo);
});
