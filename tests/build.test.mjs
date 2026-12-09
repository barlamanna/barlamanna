import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildOutputs } from '../scripts/lib/build.mjs';
import { fixtureDataset, toDataset } from './fixtures.mjs';

const options = { version: '2026.12.08-test', generatedAt: '2026-12-08T00:00:00.000Z', today: '2026-12-08' };
const read = (outputs, file) => JSON.parse(outputs.get(`v1/${file}`));

test('les fichiers attendus sont produits', () => {
  const outputs = buildOutputs(toDataset(fixtureDataset()), options);
  for (const file of [
    'meta.json',
    'all.json',
    'current/deputies.json',
    'terms.json',
    'terms/term_12/deputies.json',
    'terms/term_12/deputies.csv',
    'insights/party-switches.json',
    'insights/tenure.json',
    'insights/constituencies.json',
    'changes.json',
    'changes.xml',
    'areas.json',
    'all.csv',
    'persons/per_0001.json',
  ]) {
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

test('les endpoints par législature exposent les mandats historiques et clos (JSON et CSV)', () => {
  const data = fixtureDataset();
  data.terms.unshift({
    id: 'term_11',
    number: 11,
    organization_id: 'org_chamber',
    name: { ar: 'الولاية 11', fr: '11e législature' },
    election_date: '2021-09-08',
    start_date: '2021-10-08',
    end_date: '2026-09-22',
    sources: [{ url: 'https://example.org/term11', accessed: '2026-12-08' }],
  });
  data.memberships.per_0001.unshift(
    {
      person_id: 'per_0001',
      organization_id: 'org_chamber',
      role: 'member',
      area_id: 'area_circ_a',
      term_id: 'term_11',
      start_date: '2021-09-08',
      end_date: '2026-09-22',
      end_reason: 'term_end',
      sources: [{ url: 'https://example.org/term11', accessed: '2026-12-08' }],
    },
    {
      person_id: 'per_0001',
      organization_id: 'org_party_a',
      role: 'member',
      start_date: '2021-09-08',
      end_date: '2026-09-22',
      end_reason: 'term_end',
      sources: [{ url: 'https://example.org/term11', accessed: '2026-12-08' }],
    },
  );
  Object.assign(data.memberships.per_0002[0], { end_date: '2026-11-30', end_reason: 'resignation' });

  const outputs = buildOutputs(toDataset(data), options);
  const termsIndex = read(outputs, 'terms.json');
  assert.deepEqual(
    termsIndex.terms.map((t) => [t.id, t.deputies_count, t.active_deputies_count]),
    [
      ['term_11', 1, 0],
      ['term_12', 3, 2],
    ],
  );

  const term11 = read(outputs, 'terms/term_11/deputies.json');
  assert.equal(term11.term.id, 'term_11');
  assert.equal(term11.deputies.length, 1);
  assert.equal(term11.deputies[0].id, 'per_0001');
  assert.equal(term11.deputies[0].seat_end_date, '2026-09-22');
  assert.equal(term11.deputies[0].seat_end_reason, 'term_end');
  assert.equal(term11.deputies[0].party.id, 'org_party_a');

  const term12 = read(outputs, 'terms/term_12/deputies.json');
  assert.equal(term12.deputies.length, 3);
  assert.equal(term12.deputies.find((d) => d.id === 'per_0002').seat_end_reason, 'resignation');

  const csv11 = outputs.get('v1/terms/term_11/deputies.csv');
  assert.ok(csv11.startsWith('﻿id,name_ar,name_fr'));
  assert.equal(csv11.trim().split('\n').length, 2);
});
