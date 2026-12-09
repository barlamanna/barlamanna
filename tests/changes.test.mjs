import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildOutputs } from '../scripts/lib/build.mjs';
import { fixtureDataset, toDataset } from './fixtures.mjs';

const options = { version: '2026.12.09-test', generatedAt: '2026-12-09T00:00:00.000Z', today: '2026-12-09' };
const read = (outputs, file) => JSON.parse(outputs.get(`v1/${file}`));

test('changes.json recense les vacances, remplacements et rôles de direction dans l’ordre chronologique inverse', () => {
  const data = fixtureDataset();
  data.terms[0].start_date = '2026-10-09';
  // Vacance de siège pour per_0002 + entrée d'un remplaçant après l'ouverture de la législature
  Object.assign(data.memberships.per_0002[0], {
    end_date: '2026-11-15',
    end_reason: 'ministerial_appointment',
  });
  data.persons.push({
    id: 'per_0004',
    name: { ar: 'بديل', fr: 'Remplaçant' },
    sources: [{ url: 'https://example.org/rep', accessed: '2026-12-09' }],
  });
  data.memberships.per_0004 = [
    {
      person_id: 'per_0004',
      organization_id: 'org_chamber',
      role: 'member',
      area_id: 'area_circ_a',
      term_id: 'term_12',
      start_date: '2026-11-20',
      end_date: null,
      sources: [{ url: 'https://example.org/rep', accessed: '2026-12-09' }],
    },
  ];

  const outputs = buildOutputs(toDataset(data), options);
  const changes = read(outputs, 'changes.json');
  assert.equal(changes.count, 3);
  assert.deepEqual(
    changes.events.map((e) => [e.date, e.type, e.person.id]),
    [
      ['2026-11-20', 'seat_started', 'per_0004'],
      ['2026-11-15', 'seat_ended', 'per_0002'],
      ['2026-10-20', 'role_started', 'per_0001'],
    ],
  );
  assert.equal(changes.events[1].reason, 'ministerial_appointment');
  assert.ok(changes.events[1].summary.fr.includes('nomination ministérielle'));
  assert.ok(changes.events[1].summary.ar.includes('تعيين حكومي'));
});

test('changes.xml produit un flux RSS 2.0 valide et échappé', () => {
  const data = fixtureDataset();
  data.persons[0].name.fr = 'Alice & Co';
  const outputs = buildOutputs(toDataset(data), options);
  const xml = outputs.get('v1/changes.xml');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<rss version="2.0">'));
  assert.ok(xml.includes('<guid isPermaLink="false">2026-10-20:role_started:per_0001:org_committee_x:chair</guid>'));
  assert.ok(xml.includes('Alice &amp; Co'));
  assert.ok(!xml.includes('Alice & Co'));
});
