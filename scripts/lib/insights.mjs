import { CONSTITUENCY_TYPES } from './constants.mjs';

/**
 * Calcule les indicateurs dérivés (100 % factuels et déterministes)
 * à partir des mandats par législature :
 *  - party-switches : changements de parti entre législatures (Sankey + fiches)
 *  - tenure         : ancienneté, renouvellement, parité et répartition par parti
 *  - constituencies : historique multi-législatures par circonscription
 */
export function buildInsights({ persons, areas, termsSorted, deputiesByTerm, orgSummary, regionOf, today }) {
  const personIndex = new Map(persons.map((p) => [p.id, p]));
  const termNumberOf = new Map(termsSorted.map((t) => [t.id, t.number]));

  // Historique chronologique des sièges par personne (1 entrée par législature).
  const timelineByPerson = new Map();
  for (const term of termsSorted) {
    const seenInTerm = new Set();
    for (const d of deputiesByTerm.get(term.id) ?? []) {
      if (seenInTerm.has(d.id)) continue;
      seenInTerm.add(d.id);
      if (!timelineByPerson.has(d.id)) timelineByPerson.set(d.id, []);
      timelineByPerson.get(d.id).push({
        term_id: term.id,
        term_number: term.number,
        party: d.party,
        constituency: d.constituency,
      });
    }
  }

  return {
    partySwitches: buildPartySwitches({ persons, timelineByPerson, termsSorted }),
    tenure: buildTenure({ persons, termsSorted, deputiesByTerm, timelineByPerson, personIndex, today }),
    constituencies: buildConstituencies({ areas, termsSorted, deputiesByTerm, regionOf, termNumberOf }),
  };
}

function buildPartySwitches({ persons, timelineByPerson, termsSorted }) {
  const flowMap = new Map();
  const transitionCounts = new Map();
  const switchedDeputies = [];
  let totalSwitches = 0;

  for (const person of persons) {
    const timeline = timelineByPerson.get(person.id) ?? [];
    if (timeline.length < 2) continue;

    const switches = [];
    for (let i = 1; i < timeline.length; i += 1) {
      const prev = timeline[i - 1];
      const curr = timeline[i];
      if (!prev.party || !curr.party || prev.party.id === curr.party.id) continue;

      totalSwitches += 1;
      switches.push({
        from_term: prev.term_id,
        to_term: curr.term_id,
        from_party: prev.party,
        to_party: curr.party,
      });

      const tKey = `${prev.term_id}|${curr.term_id}`;
      transitionCounts.set(tKey, (transitionCounts.get(tKey) ?? 0) + 1);

      const fKey = `${prev.term_id}|${curr.term_id}|${prev.party.id}|${curr.party.id}`;
      if (!flowMap.has(fKey)) {
        flowMap.set(fKey, {
          from_term: prev.term_id,
          to_term: curr.term_id,
          from_party: prev.party,
          to_party: curr.party,
          count: 0,
          deputy_ids: [],
        });
      }
      const flow = flowMap.get(fKey);
      flow.count += 1;
      flow.deputy_ids.push(person.id);
    }

    if (switches.length > 0) {
      switchedDeputies.push({
        id: person.id,
        name: person.name,
        ...(person.gender && { gender: person.gender }),
        ...(person.image && { image: person.image }),
        total_terms: timeline.length,
        switches_count: switches.length,
        timeline: timeline.map((t) => ({
          term_id: t.term_id,
          party: t.party,
          constituency: t.constituency,
        })),
        switches,
      });
    }
  }

  const termOrder = new Map(termsSorted.map((t, idx) => [t.id, idx]));
  const flows = [...flowMap.values()].sort(
    (a, b) =>
      termOrder.get(a.from_term) - termOrder.get(b.from_term) ||
      termOrder.get(a.to_term) - termOrder.get(b.to_term) ||
      b.count - a.count ||
      a.from_party.id.localeCompare(b.from_party.id) ||
      a.to_party.id.localeCompare(b.to_party.id),
  );

  const byTransition = [...transitionCounts.entries()]
    .map(([key, count]) => {
      const [from_term, to_term] = key.split('|');
      return { from_term, to_term, count };
    })
    .sort(
      (a, b) =>
        termOrder.get(a.from_term) - termOrder.get(b.from_term) ||
        termOrder.get(a.to_term) - termOrder.get(b.to_term),
    );

  switchedDeputies.sort((a, b) => b.switches_count - a.switches_count || b.total_terms - a.total_terms || a.id.localeCompare(b.id));

  return {
    summary: {
      total_switches: totalSwitches,
      unique_deputies_switched: switchedDeputies.length,
      by_transition: byTransition,
    },
    flows,
    deputies: switchedDeputies,
  };
}

function buildTenure({ persons, termsSorted, deputiesByTerm, timelineByPerson, personIndex, today }) {
  const seenBefore = new Set();
  const terms = [];

  for (let idx = 0; idx < termsSorted.length; idx += 1) {
    const term = termsSorted[idx];
    const list = deputiesByTerm.get(term.id) ?? [];

    let male = 0;
    let female = 0;
    let unknown = 0;
    let femaleLocal = 0;
    let femaleList = 0;
    let activeCount = 0;
    let returning = 0;
    let newcomers = 0;

    const partyBuckets = new Map();

    for (const d of list) {
      const isActive = d.seat_end_date === null || d.seat_end_date >= today;
      if (isActive) activeCount += 1;

      if (d.gender === 'male') male += 1;
      else if (d.gender === 'female') {
        female += 1;
        if (d.constituency?.type === 'constituency_local') femaleLocal += 1;
        else if (d.constituency?.type === 'constituency_regional' || d.constituency?.type === 'constituency_national') {
          femaleList += 1;
        }
      } else unknown += 1;

      if (idx > 0) {
        if (seenBefore.has(d.id)) returning += 1;
        else newcomers += 1;
      }

      const pKey = d.party?.id ?? '_none';
      if (!partyBuckets.has(pKey)) {
        partyBuckets.set(pKey, { party: d.party ?? null, seats: 0, active_seats: 0, female_seats: 0 });
      }
      const bucket = partyBuckets.get(pKey);
      bucket.seats += 1;
      if (isActive) bucket.active_seats += 1;
      if (d.gender === 'female') bucket.female_seats += 1;
    }

    for (const d of list) seenBefore.add(d.id);

    const byParty = [...partyBuckets.values()].sort(
      (a, b) => b.seats - a.seats || (a.party?.id ?? 'zzz').localeCompare(b.party?.id ?? 'zzz'),
    );

    terms.push({
      id: term.id,
      number: term.number,
      name: term.name,
      election_date: term.election_date,
      start_date: term.start_date ?? null,
      end_date: term.end_date,
      deputies_count: list.length,
      active_deputies_count: activeCount,
      gender: {
        male,
        female,
        unknown,
        female_pct: list.length > 0 ? Math.round((female / list.length) * 1000) / 10 : 0,
        female_local: femaleLocal,
        female_list: femaleList,
      },
      renewal:
        idx === 0
          ? { newcomers: null, returning: null, renewal_pct: null }
          : {
              newcomers,
              returning,
              renewal_pct: list.length > 0 ? Math.round((newcomers / list.length) * 1000) / 10 : 0,
            },
      by_party: byParty,
    });
  }

  const termCountBuckets = new Map();
  const veterans = [];
  for (const person of persons) {
    const timeline = timelineByPerson.get(person.id) ?? [];
    if (timeline.length === 0) continue;
    termCountBuckets.set(timeline.length, (termCountBuckets.get(timeline.length) ?? 0) + 1);
    if (timeline.length >= 3) {
      const latest = timeline[timeline.length - 1];
      veterans.push({
        id: person.id,
        name: person.name,
        ...(person.gender && { gender: person.gender }),
        ...(person.image && { image: person.image }),
        terms_served: timeline.length,
        terms: timeline.map((t) => t.term_id),
        latest_party: latest.party,
        latest_constituency: latest.constituency,
      });
    }
  }

  const byTermCount = [...termCountBuckets.entries()]
    .map(([terms_served, count]) => ({ terms_served, count }))
    .sort((a, b) => a.terms_served - b.terms_served);

  veterans.sort((a, b) => b.terms_served - a.terms_served || a.id.localeCompare(b.id));

  return {
    terms,
    distribution: {
      total_unique_deputies: [...timelineByPerson.keys()].length,
      by_term_count: byTermCount,
    },
    veterans,
  };
}

function buildConstituencies({ areas, termsSorted, deputiesByTerm, regionOf }) {
  const constituencies = areas
    .filter((a) => CONSTITUENCY_TYPES.has(a.type))
    .sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));

  // Indexer les députés par (area_id, term_id)
  const index = new Map();
  for (const term of termsSorted) {
    for (const d of deputiesByTerm.get(term.id) ?? []) {
      if (!d.constituency?.id) continue;
      const key = `${d.constituency.id}|${term.id}`;
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(d);
    }
  }

  return {
    constituencies: constituencies.map((area) => {
      const termEntries = [];
      for (const term of termsSorted) {
        const list = index.get(`${area.id}|${term.id}`) ?? [];
        if (list.length === 0) continue;

        const partyMap = new Map();
        for (const d of list) {
          const pk = d.party?.id ?? '_none';
          if (!partyMap.has(pk)) partyMap.set(pk, { party: d.party ?? null, seats: 0 });
          partyMap.get(pk).seats += 1;
        }
        const byParty = [...partyMap.values()].sort(
          (a, b) => b.seats - a.seats || (a.party?.id ?? 'zzz').localeCompare(b.party?.id ?? 'zzz'),
        );

        termEntries.push({
          term_id: term.id,
          number: term.number,
          seats_filled: list.length,
          by_party: byParty,
          deputies: list.map((d) => ({
            id: d.id,
            name: d.name,
            ...(d.gender && { gender: d.gender }),
            ...(d.image && { image: { url: d.image.url } }),
            party_id: d.party?.id ?? null,
            seat_end_date: d.seat_end_date,
            ...(d.seat_end_reason && { seat_end_reason: d.seat_end_reason }),
          })),
        });
      }

      return {
        id: area.id,
        type: area.type,
        name: area.name,
        seats: area.seats,
        region: regionOf(area.id),
        terms: termEntries,
      };
    }),
  };
}
