import { API_PREFIX, DATA_LICENSE, OPEN_END, REPOSITORY_URL, SCHEMA_VERSION } from './constants.mjs';
import { buildChanges, toChangesRss } from './changes.mjs';
import { buildInsights } from './insights.mjs';

/**
 * Construit les fichiers publiés à partir du dataset.
 * Fonction pure : renvoie une Map chemin → contenu (texte), triée et
 * déterministe pour des entrées identiques.
 *
 * @param {object} dataset  sortie de loadDataset()
 * @param {{ version: string, generatedAt: string, today: string }} options
 */
export function buildOutputs(dataset, { version, generatedAt, today }) {
  const byId = (entries) => new Map(entries.map((e) => [e.value.id, e.value]));
  const sortById = (list) => [...list].sort((a, b) => a.id.localeCompare(b.id));

  const persons = sortById(dataset.persons.map((e) => e.value));
  const organizations = sortById(dataset.organizations.map((e) => e.value));
  const areas = sortById(dataset.areas.map((e) => e.value));
  const terms = sortById(dataset.terms.map((e) => e.value));
  const memberships = dataset.memberships
    .map((e) => e.value)
    .sort(
      (a, b) =>
        a.person_id.localeCompare(b.person_id) ||
        a.start_date.localeCompare(b.start_date) ||
        a.organization_id.localeCompare(b.organization_id),
    );

  const orgIndex = byId(dataset.organizations);
  const areaIndex = byId(dataset.areas);
  const isCurrent = (m) => m.start_date <= today && (m.end_date === null || m.end_date >= today);
  const overlaps = (a, b) =>
    a.start_date <= (b.end_date ?? OPEN_END) && b.start_date <= (a.end_date ?? OPEN_END);
  const orgSummary = (id) => {
    const org = orgIndex.get(id);
    return org
      ? {
          id: org.id,
          classification: org.classification,
          name: org.name,
          ...(org.abbreviation && { abbreviation: org.abbreviation }),
          ...(org.image && { image: org.image }),
        }
      : null;
  };
  const areaSummary = (id) => {
    const area = areaIndex.get(id);
    return area ? { id: area.id, type: area.type, name: area.name } : null;
  };
  const regionOf = (areaId) => {
    let area = areaIndex.get(areaId);
    while (area && area.type !== 'region') area = areaIndex.get(area.parent_id);
    return area ? areaSummary(area.id) : null;
  };

  // Législature en cours de la Chambre : ouverte, la plus récemment élue.
  const chamberIds = new Set(organizations.filter((o) => o.classification === 'chamber').map((o) => o.id));
  const currentTerm =
    terms
      .filter((t) => chamberIds.has(t.organization_id) && (t.end_date === null || t.end_date >= today))
      .sort((a, b) => b.election_date.localeCompare(a.election_date))[0] ?? null;

  const membershipsOf = new Map();
  for (const m of memberships) {
    if (!membershipsOf.has(m.person_id)) membershipsOf.set(m.person_id, []);
    membershipsOf.get(m.person_id).push(m);
  }

  // Députés en fonction aujourd'hui.
  const deputies = [];
  for (const person of persons) {
    const own = membershipsOf.get(person.id) ?? [];
    const seat = own.find(
      (m) => chamberIds.has(m.organization_id) && m.role === 'member' && m.term_id === currentTerm?.id && isCurrent(m),
    );
    if (!seat) continue;
    const current = own.filter((m) => m !== seat && isCurrent(m));
    const firstOf = (classification) => {
      const m = current.find((c) => orgIndex.get(c.organization_id)?.classification === classification && c.role === 'member');
      return m ? orgSummary(m.organization_id) : null;
    };
    deputies.push({
      id: person.id,
      name: person.name,
      ...(person.other_names && { other_names: person.other_names }),
      ...(person.gender && { gender: person.gender }),
      ...(person.image && { image: person.image }),
      ...(person.identifiers && { identifiers: person.identifiers }),
      ...(person.profession && { profession: { ar: person.profession.ar, fr: person.profession.fr } }),
      constituency: areaSummary(seat.area_id),
      region: regionOf(seat.area_id),
      seat_start_date: seat.start_date,
      party: firstOf('party'),
      group: firstOf('parliamentary_group'),
      positions: current
        .filter((m) => !['party', 'parliamentary_group'].includes(orgIndex.get(m.organization_id)?.classification) || m.role !== 'member')
        .map((m) => ({ organization: orgSummary(m.organization_id), role: m.role, start_date: m.start_date })),
      sources: person.sources,
    });
  }

  // Députés par législature (y compris les mandats clos en cours ou en fin de législature).
  const termsSorted = [...terms].sort((a, b) => a.number - b.number || a.id.localeCompare(b.id));
  const deputiesByTerm = new Map();
  for (const term of termsSorted) {
    const termDeputies = [];
    for (const person of persons) {
      const own = membershipsOf.get(person.id) ?? [];
      const seats = own.filter(
        (m) => chamberIds.has(m.organization_id) && m.role === 'member' && m.term_id === term.id,
      );
      for (const seat of seats) {
        const related = own.filter(
          (m) => m !== seat && (m.term_id === term.id || (m.term_id === undefined && overlaps(m, seat))),
        );
        const firstOf = (classification) => {
          const m = related.find(
            (c) => orgIndex.get(c.organization_id)?.classification === classification && c.role === 'member',
          );
          return m ? orgSummary(m.organization_id) : null;
        };
        termDeputies.push({
          id: person.id,
          name: person.name,
          ...(person.other_names && { other_names: person.other_names }),
          ...(person.gender && { gender: person.gender }),
          ...(person.image && { image: person.image }),
          ...(person.identifiers && { identifiers: person.identifiers }),
          ...(person.profession && { profession: { ar: person.profession.ar, fr: person.profession.fr } }),
          constituency: areaSummary(seat.area_id),
          region: regionOf(seat.area_id),
          seat_start_date: seat.start_date,
          seat_end_date: seat.end_date,
          ...(seat.end_reason && { seat_end_reason: seat.end_reason }),
          party: firstOf('party'),
          group: firstOf('parliamentary_group'),
          positions: related
            .filter(
              (m) =>
                !['party', 'parliamentary_group'].includes(orgIndex.get(m.organization_id)?.classification) ||
                m.role !== 'member',
            )
            .map((m) => ({
              organization: orgSummary(m.organization_id),
              role: m.role,
              start_date: m.start_date,
              ...(m.end_date !== null && { end_date: m.end_date }),
            })),
          sources: person.sources,
        });
      }
    }
    deputiesByTerm.set(term.id, termDeputies);
  }

  // Correspondance province / préfecture → circonscription locale :
  // un identifiant, ou { choose: [...] } quand la province est découpée et que
  // l'utilisateur choisit sa circonscription (nom officiel + territoire).
  const provinceToConstituency = {};
  for (const c of areas.filter((a) => a.type === 'constituency_local')) {
    for (const coveredId of c.covers ?? []) provinceToConstituency[coveredId] = c.id;
    if (c.part_of) {
      const entry = provinceToConstituency[c.part_of];
      const choose = typeof entry === 'object' && entry !== null ? entry.choose : [];
      provinceToConstituency[c.part_of] = { choose: [...choose, c.id] };
    }
  }
  // Province / préfecture → circonscription régionale (celle de sa région).
  const regionalOfRegion = {};
  for (const c of areas.filter((a) => a.type === 'constituency_regional')) {
    for (const regionId of c.covers ?? []) regionalOfRegion[regionId] = c.id;
  }
  const regionalConstituencyOf = {};
  for (const a of areas.filter((x) => x.type === 'province' || x.type === 'prefecture')) {
    const region = regionOf(a.id);
    if (region && regionalOfRegion[region.id]) regionalConstituencyOf[a.id] = regionalOfRegion[region.id];
  }

  const meta = {
    version,
    schema_version: SCHEMA_VERSION,
    generated_at: generatedAt,
    license: DATA_LICENSE,
    repository: REPOSITORY_URL,
    current_term: currentTerm ? { id: currentTerm.id, name: currentTerm.name } : null,
    counts: {
      persons: persons.length,
      current_deputies: deputies.length,
      organizations: organizations.length,
      areas: areas.length,
      memberships: memberships.length,
    },
  };

  const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
  const out = new Map();
  const p = (file) => `${API_PREFIX}/${file}`;

  out.set(p('meta.json'), json(meta));
  out.set(p('all.json'), json({ meta, persons, organizations, areas, terms, memberships }));
  out.set(p('current/deputies.json'), json({ meta, deputies }));
  out.set(
    p('terms.json'),
    json({
      meta,
      terms: termsSorted.map((term) => {
        const list = deputiesByTerm.get(term.id) ?? [];
        return {
          ...term,
          deputies_count: list.length,
          active_deputies_count: list.filter((d) => d.seat_end_date === null || d.seat_end_date >= today).length,
        };
      }),
    }),
  );
  for (const term of termsSorted) {
    const list = deputiesByTerm.get(term.id) ?? [];
    out.set(p(`terms/${term.id}/deputies.json`), json({ meta, term, deputies: list }));
    out.set(p(`terms/${term.id}/deputies.csv`), toCsv(list));
  }
  const insights = buildInsights({ persons, areas, termsSorted, deputiesByTerm, orgSummary, regionOf, today });
  out.set(p('insights/party-switches.json'), json({ meta, ...insights.partySwitches }));
  out.set(p('insights/tenure.json'), json({ meta, ...insights.tenure }));
  out.set(p('insights/constituencies.json'), json({ meta, ...insights.constituencies }));
  const changes = buildChanges({ persons, memberships, organizations, terms, orgSummary, areaSummary });
  out.set(p('changes.json'), json({ meta, ...changes }));
  out.set(p('changes.xml'), toChangesRss({ events: changes.events, meta }));
  out.set(
    p('areas.json'),
    json({
      meta,
      areas,
      province_to_constituency: sortKeys(provinceToConstituency),
      province_to_regional_constituency: sortKeys(regionalConstituencyOf),
    }),
  );
  for (const person of persons) {
    out.set(
      p(`persons/${person.id}.json`),
      json({
        meta: { version, schema_version: SCHEMA_VERSION, license: DATA_LICENSE },
        person,
        memberships: (membershipsOf.get(person.id) ?? []).map((m) => ({
          ...m,
          organization: orgSummary(m.organization_id),
          ...(m.area_id && { area: areaSummary(m.area_id) }),
        })),
      }),
    );
  }
  out.set(p('all.csv'), toCsv(deputies));
  return out;
}

function sortKeys(object) {
  return Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));
}

const CSV_COLUMNS = [
  ['id', (d) => d.id],
  ['name_ar', (d) => d.name.ar],
  ['name_fr', (d) => d.name.fr],
  ['gender', (d) => d.gender],
  ['constituency_id', (d) => d.constituency?.id],
  ['constituency_ar', (d) => d.constituency?.name.ar],
  ['constituency_fr', (d) => d.constituency?.name.fr],
  ['region_fr', (d) => d.region?.name.fr],
  ['party_fr', (d) => d.party?.name.fr],
  ['group_fr', (d) => d.group?.name.fr],
  ['seat_start_date', (d) => d.seat_start_date],
  ['wikidata', (d) => d.identifiers?.find((i) => i.scheme === 'wikidata')?.identifier],
];

function toCsv(deputies) {
  const escape = (value) => {
    const text = value === undefined || value === null ? '' : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [CSV_COLUMNS.map(([name]) => name).join(',')];
  for (const d of deputies) lines.push(CSV_COLUMNS.map(([, get]) => escape(get(d))).join(','));
  // BOM pour qu'Excel lise l'arabe correctement.
  return `﻿${lines.join('\n')}\n`;
}
