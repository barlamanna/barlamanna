const REASON_LABELS = {
  ministerial_appointment: { fr: 'nomination ministérielle', ar: 'تعيين حكومي' },
  incompatibility: { fr: 'incompatibilité', ar: 'حالة تنافي' },
  resignation: { fr: 'démission', ar: 'استقالة' },
  annulment: { fr: 'annulation', ar: 'إلغاء الانتخاب' },
  death: { fr: 'décès', ar: 'وفاة' },
  expulsion: { fr: 'déchéance', ar: 'تجريد من العضوية' },
  other: { fr: 'autre motif', ar: 'سبب آخر' },
};

const ROLE_LABELS = {
  president: { fr: 'président', ar: 'رئيس' },
  vice_president: { fr: 'vice-président', ar: 'نائب الرئيس' },
  quaestor: { fr: 'questeur', ar: 'أمين المجلس' },
  secretary: { fr: 'secrétaire', ar: 'محاسب / مقرر' },
  chair: { fr: 'président de commission', ar: 'رئيس لجنة' },
  member: { fr: 'député', ar: 'نائب' },
};

/**
 * Construit le fil chronologique inverse des changements institutionnels :
 *  - vacances de sièges en cours de mandat (seat_ended, hors term_end)
 *  - entrées en cours de mandat / remplacements (seat_started après election_date)
 *  - nominations et fins anticipées de rôles de direction (role_started, role_ended)
 */
export function buildChanges({ persons, memberships, organizations, terms, orgSummary, areaSummary }) {
  const personIndex = new Map(persons.map((p) => [p.id, p]));
  const orgIndex = new Map(organizations.map((o) => [o.id, o]));
  const termIndex = new Map(terms.map((t) => [t.id, t]));
  const chamberIds = new Set(organizations.filter((o) => o.classification === 'chamber').map((o) => o.id));

  const personSummary = (id) => {
    const p = personIndex.get(id);
    return p
      ? {
          id: p.id,
          name: p.name,
          ...(p.gender && { gender: p.gender }),
          ...(p.image && { image: p.image }),
        }
      : null;
  };

  const events = [];

  for (const m of memberships) {
    const person = personSummary(m.person_id);
    const org = orgIndex.get(m.organization_id);
    if (!person || !org) continue;

    const pFr = person.name.fr || person.name.ar;
    const pAr = person.name.ar;
    const isChamberSeat = chamberIds.has(m.organization_id) && m.role === 'member';

    if (isChamberSeat) {
      // Vacance de siège en cours de législature
      if (m.end_date !== null && m.end_reason && m.end_reason !== 'term_end') {
        const area = m.area_id ? areaSummary(m.area_id) : null;
        const reasonLabel = REASON_LABELS[m.end_reason] ?? REASON_LABELS.other;
        events.push({
          id: `${m.end_date}:seat_ended:${m.person_id}:${m.organization_id}`,
          date: m.end_date,
          type: 'seat_ended',
          ...(m.term_id && { term_id: m.term_id }),
          person,
          organization: orgSummary(m.organization_id),
          role: m.role,
          ...(area && { area }),
          reason: m.end_reason,
          ...(m.replaced_by && { replaced_by: personSummary(m.replaced_by) }),
          summary: {
            fr: `Vacance de siège — ${pFr}${area ? ` (${area.name.fr})` : ''} : ${reasonLabel.fr}`,
            ar: `شغور مقعد — ${pAr}${area ? ` (${area.name.ar})` : ''} : ${reasonLabel.ar}`,
          },
          sources: m.sources,
        });
      }

      // Entrée / remplacement en cours de législature (après l'ouverture de la législature)
      const term = m.term_id ? termIndex.get(m.term_id) : null;
      const termStart = term ? (term.start_date ?? term.election_date) : null;
      if (termStart && m.start_date > termStart) {
        const area = m.area_id ? areaSummary(m.area_id) : null;
        events.push({
          id: `${m.start_date}:seat_started:${m.person_id}:${m.organization_id}`,
          date: m.start_date,
          type: 'seat_started',
          term_id: m.term_id,
          person,
          organization: orgSummary(m.organization_id),
          role: m.role,
          ...(area && { area }),
          summary: {
            fr: `Entrée en fonction — ${pFr}${area ? ` (${area.name.fr})` : ''}`,
            ar: `تولي مقعد — ${pAr}${area ? ` (${area.name.ar})` : ''}`,
          },
          sources: m.sources,
        });
      }
    } else if (m.role !== 'member') {
      const roleLabel = ROLE_LABELS[m.role] ?? { fr: m.role, ar: m.role };

      events.push({
        id: `${m.start_date}:role_started:${m.person_id}:${m.organization_id}:${m.role}`,
        date: m.start_date,
        type: 'role_started',
        ...(m.term_id && { term_id: m.term_id }),
        person,
        organization: orgSummary(m.organization_id),
        role: m.role,
        summary: {
          fr: `${pFr} — ${roleLabel.fr} (${org.name.fr})`,
          ar: `${pAr} — ${roleLabel.ar} (${org.name.ar})`,
        },
        sources: m.sources,
      });

      if (m.end_date !== null && m.end_reason && m.end_reason !== 'term_end') {
        const reasonLabel = REASON_LABELS[m.end_reason] ?? REASON_LABELS.other;
        events.push({
          id: `${m.end_date}:role_ended:${m.person_id}:${m.organization_id}:${m.role}`,
          date: m.end_date,
          type: 'role_ended',
          ...(m.term_id && { term_id: m.term_id }),
          person,
          organization: orgSummary(m.organization_id),
          role: m.role,
          reason: m.end_reason,
          ...(m.replaced_by && { replaced_by: personSummary(m.replaced_by) }),
          summary: {
            fr: `Fin de fonction — ${pFr}, ${roleLabel.fr} (${org.name.fr}) : ${reasonLabel.fr}`,
            ar: `انتهاء مهمة — ${pAr}، ${roleLabel.ar} (${org.name.ar}) : ${reasonLabel.ar}`,
          },
          sources: m.sources,
        });
      }
    }
  }

  events.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.type.localeCompare(b.type) ||
      a.person.id.localeCompare(b.person.id) ||
      a.organization.id.localeCompare(b.organization.id) ||
      a.role.localeCompare(b.role),
  );

  return { count: events.length, events };
}

function escapeXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toRfc2822(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
}

/**
 * Génère un flux RSS 2.0 déterministe à partir des événements institutionnels.
 */
export function toChangesRss({ events, meta }) {
  const siteLink = meta.repository;
  const lastBuild = new Date(meta.generated_at).toUTCString();

  const items = events.map((ev) => {
    const primaryUrl = ev.sources?.[0]?.url ?? siteLink;
    const title = `${ev.summary.fr} · ${ev.summary.ar}`;
    const descParts = [ev.summary.fr, ev.summary.ar];
    for (const s of ev.sources ?? []) {
      descParts.push(`Source: ${s.title ? `${s.title} (${s.url})` : s.url}`);
    }
    return [
      '    <item>',
      `      <title>${escapeXml(title)}</title>`,
      `      <link>${escapeXml(primaryUrl)}</link>`,
      `      <guid isPermaLink="false">${escapeXml(ev.id)}</guid>`,
      `      <pubDate>${escapeXml(toRfc2822(ev.date))}</pubDate>`,
      `      <category>${escapeXml(ev.type)}</category>`,
      `      <description>${escapeXml(descParts.join('\n'))}</description>`,
      '    </item>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    '    <title>Barlamanna · برلماننا — Changements institutionnels</title>',
    `    <link>${escapeXml(siteLink)}</link>`,
    '    <description>Fil officiel des vacances de sièges, remplacements et nominations à la Chambre des représentants du Maroc (ODbL-1.0).</description>',
    '    <language>fr</language>',
    `    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
