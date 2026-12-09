import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildOutputs } from '../scripts/lib/build.mjs';
import { fixtureDataset, toDataset } from './fixtures.mjs';

const options = { version: '2026.12.09-test', generatedAt: '2026-12-09T00:00:00.000Z', today: '2026-12-09' };
const read = (outputs, file) => JSON.parse(outputs.get(`v1/${file}`));

function multiTermFixture() {
  const data = fixtureDataset();
  data.organizations.push({
    id: 'org_party_b',
    classification: 'party',
    name: { ar: 'حزب ب', fr: 'Parti B' },
    abbreviation: { fr: 'PB' },
    sources: [{ url: 'https://example.org/pb', accessed: '2026-12-09' }],
  });
  data.terms.unshift({
    id: 'term_11',
    number: 11,
    organization_id: 'org_chamber',
    name: { ar: 'الولاية 11', fr: '11e législature' },
    election_date: '2021-09-08',
    start_date: '2021-10-08',
    end_date: '2026-09-22',
    sources: [{ url: 'https://example.org/t11', accessed: '2026-12-09' }],
  });
  // per_0001 served in term_11 under org_party_b, then switched to org_party_a in term_12.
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
      sources: [{ url: 'https://example.org/t11', accessed: '2026-12-09' }],
    },
    {
      person_id: 'per_0001',
      organization_id: 'org_party_b',
      role: 'member',
      start_date: '2021-09-08',
      end_date: '2026-09-22',
      end_reason: 'term_end',
      sources: [{ url: 'https://example.org/t11', accessed: '2026-12-09' }],
    },
  );
  return data;
}

test('insights/party-switches détecte les changements de parti et agrège les flux Sankey', () => {
  const outputs = buildOutputs(toDataset(multiTermFixture()), options);
  const ps = read(outputs, 'insights/party-switches.json');
  assert.equal(ps.summary.total_switches, 1);
  assert.equal(ps.summary.unique_deputies_switched, 1);
  assert.equal(ps.flows.length, 1);
  assert.equal(ps.flows[0].from_party.id, 'org_party_b');
  assert.equal(ps.flows[0].to_party.id, 'org_party_a');
  assert.deepEqual(ps.flows[0].deputy_ids, ['per_0001']);
  assert.equal(ps.deputies[0].id, 'per_0001');
  assert.equal(ps.deputies[0].switches_count, 1);
});

test('insights/tenure calcule renouvellement, parité et répartition par parti', () => {
  const outputs = buildOutputs(toDataset(multiTermFixture()), options);
  const tn = read(outputs, 'insights/tenure.json');
  assert.equal(tn.terms.length, 2);
  // Premier mandat du registre : renouvellement inconnu (null)
  assert.deepEqual(tn.terms[0].renewal, { newcomers: null, returning: null, renewal_pct: null });
  // Second mandat : 1 réélu (per_0001), 2 nouveaux (per_0002, per_0003)
  assert.equal(tn.terms[1].renewal.returning, 1);
  assert.equal(tn.terms[1].renewal.newcomers, 2);
  assert.equal(tn.distribution.total_unique_deputies, 3);
  assert.deepEqual(tn.distribution.by_term_count, [
    { terms_served: 1, count: 2 },
    { terms_served: 2, count: 1 },
  ]);
});

test('insights/constituencies regroupe les mandats par circonscription et législature', () => {
  const outputs = buildOutputs(toDataset(multiTermFixture()), options);
  const cs = read(outputs, 'insights/constituencies.json');
  const circA = cs.constituencies.find((c) => c.id === 'area_circ_a');
  assert.ok(circA);
  assert.deepEqual(
    circA.terms.map((t) => [t.term_id, t.seats_filled]),
    [
      ['term_11', 1],
      ['term_12', 2],
    ],
  );
  assert.equal(circA.terms[0].deputies[0].party_id, 'org_party_b');
  assert.equal(circA.terms[1].deputies[0].party_id, 'org_party_a');
});
