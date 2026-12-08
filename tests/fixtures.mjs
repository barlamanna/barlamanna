// Un petit jeu de données FICTIF pour les tests. Rien ici ne décrit une personne réelle.

const source = [{ url: 'https://example.org/source', accessed: '2026-12-01' }];

export function fixtureDataset() {
  const persons = [
    { id: 'per_0001', name: { ar: 'اسم أول', fr: 'Premier Exemple' }, gender: 'female', sources: source },
    { id: 'per_0002', name: { ar: 'اسم ثان', fr: 'Deuxième Exemple' }, gender: 'male', sources: source },
    { id: 'per_0003', name: { ar: 'اسم ثالث', fr: 'Troisième Exemple' }, gender: 'male', sources: source },
  ];
  const organizations = [
    { id: 'org_chamber', classification: 'chamber', name: { ar: 'مجلس', fr: 'Chambre' }, seats: 3, sources: source },
    { id: 'org_party_a', classification: 'party', name: { ar: 'حزب أ', fr: 'Parti A' }, sources: source },
    { id: 'org_party_b', classification: 'party', name: { ar: 'حزب ب', fr: 'Parti B' }, sources: source },
    { id: 'org_group_a', classification: 'parliamentary_group', name: { ar: 'فريق أ', fr: 'Groupe A' }, sources: source },
    {
      id: 'org_committee_x',
      classification: 'committee',
      name: { ar: 'لجنة', fr: 'Commission X' },
      parent_id: 'org_chamber',
      sources: source,
    },
  ];
  const areas = [
    { id: 'area_reg_test', type: 'region', name: { ar: 'جهة', fr: 'Région Test' }, sources: source },
    { id: 'area_prov_a', type: 'province', name: { ar: 'إقليم أ', fr: 'Province A' }, parent_id: 'area_reg_test', sources: source },
    { id: 'area_pref_city', type: 'prefecture', name: { ar: 'عمالة', fr: 'Préfecture Ville' }, parent_id: 'area_reg_test', sources: source },
    {
      id: 'area_circ_a',
      type: 'constituency_local',
      name: { ar: 'دائرة أ', fr: 'Circonscription A' },
      parent_id: 'area_reg_test',
      seats: 2,
      covers: ['area_prov_a'],
      sources: source,
    },
    {
      id: 'area_circ_city_1',
      type: 'constituency_local',
      name: { ar: 'دائرة المدينة 1', fr: 'Circonscription Ville 1' },
      parent_id: 'area_reg_test',
      seats: 1,
      part_of: 'area_pref_city',
      territory: { ar: 'مقاطعة 1', fr: 'Arrondissement 1' },
      sources: source,
    },
    {
      id: 'area_circ_city_2',
      type: 'constituency_local',
      name: { ar: 'دائرة المدينة 2', fr: 'Circonscription Ville 2' },
      parent_id: 'area_reg_test',
      seats: 1,
      part_of: 'area_pref_city',
      territory: { ar: 'مقاطعة 2' },
      sources: source,
    },
    {
      id: 'area_circreg_test',
      type: 'constituency_regional',
      name: { ar: 'الدائرة الجهوية', fr: 'Circonscription régionale Test' },
      parent_id: 'area_reg_test',
      seats: 1,
      covers: ['area_reg_test'],
      sources: source,
    },
  ];
  const terms = [
    {
      id: 'term_12',
      number: 12,
      organization_id: 'org_chamber',
      name: { ar: 'الولاية', fr: '12e législature' },
      election_date: '2026-09-23',
      end_date: null,
      sources: source,
    },
  ];
  const seat = (person, area, start = '2026-09-24', extra = {}) => ({
    person_id: person,
    organization_id: 'org_chamber',
    role: 'member',
    area_id: area,
    term_id: 'term_12',
    start_date: start,
    end_date: null,
    sources: source,
    ...extra,
  });
  const member = (person, org, role = 'member', start = '2026-10-01', extra = {}) => ({
    person_id: person,
    organization_id: org,
    role,
    start_date: start,
    end_date: null,
    sources: source,
    ...extra,
  });
  const memberships = {
    per_0001: [seat('per_0001', 'area_circ_a'), member('per_0001', 'org_party_a'), member('per_0001', 'org_group_a'), member('per_0001', 'org_committee_x', 'chair', '2026-10-20')],
    per_0002: [seat('per_0002', 'area_circ_a'), member('per_0002', 'org_party_b')],
    per_0003: [seat('per_0003', 'area_circ_city_1')],
  };
  return { persons, organizations, areas, terms, memberships };
}

/** Convertit le jeu ci-dessus au format de loadDataset(). */
export function toDataset({ persons, organizations, areas, terms, memberships }) {
  const dataset = { files: [], persons: [], organizations: [], areas: [], memberships: [], terms: [] };
  for (const value of persons) {
    const file = `data/persons/${value.id}.json`;
    dataset.files.push({ file, kind: 'person', json: value });
    dataset.persons.push({ value, file });
  }
  for (const value of organizations) {
    const file = `data/organizations/${value.id}.json`;
    dataset.files.push({ file, kind: 'organization', json: value });
    dataset.organizations.push({ value, file });
  }
  dataset.files.push({ file: 'data/areas/reg_test.json', kind: 'areas', json: areas });
  areas.forEach((value, index) => dataset.areas.push({ value, file: 'data/areas/reg_test.json', index }));
  dataset.files.push({ file: 'data/terms.json', kind: 'terms', json: terms });
  terms.forEach((value, index) => dataset.terms.push({ value, file: 'data/terms.json', index }));
  for (const [personId, list] of Object.entries(memberships)) {
    const file = `data/memberships/${personId}.json`;
    dataset.files.push({ file, kind: 'memberships', json: list });
    list.forEach((value, index) => dataset.memberships.push({ value, file, index }));
  }
  return dataset;
}
