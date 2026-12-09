import path from 'node:path';

import { CONSTITUENCY_TYPES, OPEN_END, PROVINCE_TYPES, UNIQUE_ROLES } from './constants.mjs';

/**
 * Contrôles du dataset. Chaque fonction renvoie une liste de problèmes
 * `{ level: 'error' | 'warning', file, message }`. Une erreur bloque la
 * fusion ; un avertissement est affiché au relecteur.
 */

const error = (file, message) => ({ level: 'error', file, message });
const warning = (file, message) => ({ level: 'warning', file, message });

const where = (entry) => (entry.index === undefined ? entry.file : `${entry.file} [${entry.index}]`);

/** 1. Fichiers lisibles et conformes à leur schéma. */
export function checkSchemas(dataset, validators) {
  const problems = [];
  for (const f of dataset.files) {
    if (f.error) {
      problems.push(error(f.file, f.error));
      continue;
    }
    const validate = validators[f.kind];
    if (!validate(f.json)) {
      for (const e of validate.errors) {
        problems.push(error(f.file, `${e.instancePath || '/'} ${e.message}`));
      }
    }
  }
  return problems;
}

/** 2. Cohérence entre fichiers : noms, identifiants, références, dates, sièges, rôles. */
export function checkConsistency(dataset) {
  const problems = [];
  const persons = indexById(dataset.persons, 'personne', problems);
  const organizations = indexById(dataset.organizations, 'organisation', problems);
  const areas = indexById(dataset.areas, 'zone', problems);
  const terms = indexById(dataset.terms, 'législature', problems);

  // Le nom de fichier porte l'identifiant.
  for (const entry of [...dataset.persons, ...dataset.organizations]) {
    const base = path.basename(entry.file, '.json');
    if (base !== entry.value.id) {
      problems.push(error(entry.file, `le fichier doit s'appeler ${entry.value.id}.json`));
    }
  }
  for (const entry of dataset.memberships) {
    const base = path.basename(entry.file, '.json');
    if (entry.value.person_id !== base) {
      problems.push(error(where(entry), `person_id ${entry.value.person_id} dans le fichier de ${base}`));
    }
  }

  // Références.
  const ref = (entry, field, index, label) => {
    const id = entry.value[field];
    if (id !== undefined && !index.has(id)) {
      problems.push(error(where(entry), `${field} : ${label} inconnu(e) « ${id} »`));
    }
  };
  for (const entry of dataset.memberships) {
    ref(entry, 'person_id', persons, 'personne');
    ref(entry, 'organization_id', organizations, 'organisation');
    ref(entry, 'area_id', areas, 'zone');
    ref(entry, 'term_id', terms, 'législature');
    ref(entry, 'replaced_by', persons, 'personne');
    if (entry.value.replaced_by !== undefined) {
      if (entry.value.replaced_by === entry.value.person_id) {
        problems.push(error(where(entry), 'replaced_by ne peut pas désigner la même personne'));
      }
      if (entry.value.end_date === null) {
        problems.push(error(where(entry), 'replaced_by nécessite une date de fin (end_date)'));
      }
    }
  }
  for (const entry of dataset.organizations) ref(entry, 'parent_id', organizations, 'organisation');
  for (const entry of dataset.terms) ref(entry, 'organization_id', organizations, 'organisation');
  for (const entry of dataset.areas) {
    ref(entry, 'parent_id', areas, 'zone');
    ref(entry, 'part_of', areas, 'zone');
    const expected = entry.value.type === 'constituency_regional' ? 'region' : 'province ou préfecture';
    for (const covered of entry.value.covers ?? []) {
      const target = areas.get(covered);
      if (!target) {
        problems.push(error(where(entry), `covers : zone inconnue « ${covered} »`));
      } else if (
        entry.value.type === 'constituency_regional'
          ? target.value.type !== 'region'
          : !PROVINCE_TYPES.has(target.value.type)
      ) {
        problems.push(error(where(entry), `covers : « ${covered} » est de type ${target.value.type}, attendu ${expected}`));
      }
    }
    const whole = areas.get(entry.value.part_of);
    if (whole && !PROVINCE_TYPES.has(whole.value.type)) {
      problems.push(error(where(entry), `part_of : « ${whole.value.id} » est de type ${whole.value.type}, attendu province ou préfecture`));
    }
  }
  problems.push(...checkCoverage(dataset.areas, areas));

  // Dates.
  for (const entry of [...dataset.memberships, ...dataset.terms]) {
    const { start_date: start, end_date: end } = entry.value;
    if (start && end && end < start) {
      problems.push(error(where(entry), `end_date ${end} avant start_date ${start}`));
    }
  }

  // Sièges à la Chambre.
  const seats = dataset.memberships.filter((m) => {
    const org = organizations.get(m.value.organization_id);
    return org?.value.classification === 'chamber' && m.value.role === 'member';
  });
  for (const entry of seats) {
    const area = areas.get(entry.value.area_id);
    if (!entry.value.area_id || !entry.value.term_id) {
      problems.push(error(where(entry), 'un siège à la Chambre a besoin de area_id et term_id'));
    } else if (area && !CONSTITUENCY_TYPES.has(area.value.type)) {
      problems.push(error(where(entry), `area_id « ${area.value.id} » n'est pas une circonscription`));
    }
  }
  problems.push(...checkSeatCapacity(seats, areas, organizations));

  // Doublons et rôles uniques.
  problems.push(...checkOverlaps(dataset.memberships, organizations));

  // Sources provisoires.
  for (const f of dataset.files.filter((f) => f.json)) {
    if (hasProvisionalSource(f.json)) {
      problems.push(warning(f.file, 'contient une source provisoire (presse) à confirmer'));
    }
  }

  return problems;
}

function hasProvisionalSource(node) {
  if (Array.isArray(node)) return node.some(hasProvisionalSource);
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node.sources) && node.sources.some((s) => s && s.provisional === true)) {
    return true;
  }
  return Object.entries(node).some(([key, value]) => key !== 'sources' && hasProvisionalSource(value));
}

/**
 * Chaque province ou préfecture a exactement une circonscription locale qui la
 * couvre en entier, ou au moins deux circonscriptions qui la découpent
 * (part_of) ; jamais les deux. Chaque région a une seule circonscription régionale.
 */
function checkCoverage(entries, areas) {
  const problems = [];
  const locals = entries.filter((a) => a.value.type === 'constituency_local');
  const regionals = entries.filter((a) => a.value.type === 'constituency_regional');
  const label = (list) => list.map((e) => e.value.id).join(', ');

  for (const entry of entries.filter((a) => PROVINCE_TYPES.has(a.value.type))) {
    const id = entry.value.id;
    const whole = locals.filter((c) => c.value.covers?.includes(id));
    const parts = locals.filter((c) => c.value.part_of === id);
    if (whole.length > 1) {
      problems.push(error(where(entry), `« ${id} » est couvert en entier par plusieurs circonscriptions : ${label(whole)}`));
    } else if (whole.length === 1 && parts.length > 0) {
      problems.push(error(where(entry), `« ${id} » est couvert en entier par ${label(whole)} et découpé par ${label(parts)}`));
    } else if (whole.length === 0 && parts.length === 1) {
      problems.push(error(where(entry), `« ${id} » n'a qu'une partie (${label(parts)}) : utiliser covers, ou ajouter les autres parties`));
    } else if (whole.length === 0 && parts.length === 0) {
      problems.push(error(where(entry), `« ${id} » n'est couvert par aucune circonscription locale`));
    }
  }

  for (const entry of entries.filter((a) => a.value.type === 'region')) {
    const id = entry.value.id;
    const found = regionals.filter((c) => c.value.covers?.includes(id));
    if (found.length > 1) {
      problems.push(error(where(entry), `« ${id} » a plusieurs circonscriptions régionales : ${label(found)}`));
    }
  }

  // Une circonscription est rattachée à la région de ce qu'elle couvre.
  const regionOf = (areaId) => {
    let area = areas.get(areaId)?.value;
    while (area && area.type !== 'region') area = areas.get(area.parent_id)?.value;
    return area?.id;
  };
  for (const c of [...locals, ...regionals]) {
    for (const target of [...(c.value.covers ?? []), ...(c.value.part_of ? [c.value.part_of] : [])]) {
      const region = regionOf(target);
      if (region && c.value.parent_id !== region) {
        problems.push(error(where(c), `parent_id ${c.value.parent_id} alors que « ${target} » est dans ${region}`));
      }
    }
  }
  return problems;
}

function indexById(entries, label, problems) {
  const index = new Map();
  for (const entry of entries) {
    const id = entry.value?.id;
    if (typeof id !== 'string') continue;
    if (index.has(id)) {
      problems.push(error(where(entry), `${label} « ${id} » déjà définie dans ${where(index.get(id))}`));
    } else {
      index.set(id, entry);
    }
  }
  return index;
}

const isOpenOn = (m, date) => m.start_date <= date && (m.end_date ?? OPEN_END) >= date;

const overlap = (a, b) =>
  a.start_date <= (b.end_date ?? OPEN_END) && b.start_date <= (a.end_date ?? OPEN_END);

/**
 * À chaque date où un siège commence, le nombre de sièges occupés ne doit
 * dépasser ni le nombre de sièges de la circonscription, ni celui de la Chambre.
 * (Le maximum d'intervalles qui se chevauchent est atteint à un début d'intervalle.)
 */
function checkSeatCapacity(seats, areas, organizations) {
  const problems = [];
  const groups = new Map();
  for (const entry of seats) {
    const key = `${entry.value.term_id}|${entry.value.area_id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  for (const [key, group] of groups) {
    const area = areas.get(group[0].value.area_id);
    if (!area?.value.seats) continue;
    for (const date of new Set(group.map((e) => e.value.start_date))) {
      const open = group.filter((e) => isOpenOn(e.value, date)).length;
      if (open > area.value.seats) {
        problems.push(
          error(
            area.file,
            `${area.value.id} (${key.split('|')[0]}) : ${open} élus le ${date} pour ${area.value.seats} sièges`,
          ),
        );
      }
    }
  }

  const byChamberTerm = new Map();
  for (const entry of seats) {
    const key = `${entry.value.organization_id}|${entry.value.term_id}`;
    if (!byChamberTerm.has(key)) byChamberTerm.set(key, []);
    byChamberTerm.get(key).push(entry);
  }
  for (const [key, group] of byChamberTerm) {
    const chamber = organizations.get(group[0].value.organization_id);
    if (!chamber?.value.seats) continue;
    for (const date of new Set(group.map((e) => e.value.start_date))) {
      const open = group.filter((e) => isOpenOn(e.value, date)).length;
      if (open > chamber.value.seats) {
        problems.push(
          error(chamber.file, `${key} : ${open} sièges occupés le ${date} pour ${chamber.value.seats}`),
        );
      }
    }
  }
  return problems;
}

function checkOverlaps(memberships, organizations) {
  const problems = [];

  // Une personne : pas deux mandats identiques qui se chevauchent,
  // et un seul parti / un seul groupe à la fois.
  const byPerson = new Map();
  for (const entry of memberships) {
    if (!byPerson.has(entry.value.person_id)) byPerson.set(entry.value.person_id, []);
    byPerson.get(entry.value.person_id).push(entry);
  }
  for (const list of byPerson.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i].value;
        const b = list[j].value;
        if (!overlap(a, b)) continue;
        const sameMandate = a.organization_id === b.organization_id && a.role === b.role;
        const classA = organizations.get(a.organization_id)?.value.classification;
        const classB = organizations.get(b.organization_id)?.value.classification;
        const exclusive =
          classA === classB && (classA === 'party' || classA === 'parliamentary_group') && a.role === 'member' && b.role === 'member';
        if (sameMandate) {
          problems.push(error(where(list[j]), `chevauche ${where(list[i])} (même organisation, même rôle)`));
        } else if (exclusive) {
          problems.push(error(where(list[j]), `deux ${classA === 'party' ? 'partis' : 'groupes'} en même temps (voir ${where(list[i])})`));
        }
      }
    }
  }

  // Un rôle unique (président, président de commission) : une seule personne à la fois.
  const unique = memberships.filter((m) => UNIQUE_ROLES.has(m.value.role));
  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      const a = unique[i].value;
      const b = unique[j].value;
      if (
        a.organization_id === b.organization_id &&
        a.role === b.role &&
        a.person_id !== b.person_id &&
        overlap(a, b)
      ) {
        problems.push(
          error(where(unique[j]), `${a.role} de ${a.organization_id} déjà tenu par ${a.person_id} sur la même période`),
        );
      }
    }
  }
  return problems;
}
