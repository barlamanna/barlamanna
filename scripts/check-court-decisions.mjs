#!/usr/bin/env node
/**
 * Interroge l'API publique de la Cour constitutionnelle (cour-constitutionnelle.ma)
 * pour détecter les nouvelles décisions publiées depuis le début de la législature
 * en cours qui ne sont pas encore citées dans data/.
 *
 * Usage :
 *   node scripts/check-court-decisions.mjs [--since YYYY-MM-DD] [--year YYYY] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';

const API_URL = 'https://www.cour-constitutionnelle.ma/Decision/GetDecisions';
const DECISION_URL = (id) => `https://www.cour-constitutionnelle.ma/Decision?id=${id}&Page=Decision`;

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const flagValue = (name) => {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : null;
};

const year = flagValue('--year') ?? String(new Date().getUTCFullYear());
const since = flagValue('--since') ?? '2026-09-23';

function collectCitedDecisionIds(dir, out = new Set()) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectCitedDecisionIds(full, out);
    } else if (entry.name.endsWith('.json')) {
      const text = fs.readFileSync(full, 'utf8');
      for (const m of text.matchAll(/cour-constitutionnelle\.ma\/Decision\?id=(\d+)/g)) {
        out.add(Number(m[1]));
      }
    }
  }
  return out;
}

async function fetchDecisions({ targetYear, limit = 50 }) {
  const body = new URLSearchParams({
    draw: '1',
    start: '0',
    length: String(limit),
    Inst: '4',
    Annee: targetYear,
  });
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'BarlamannaWatchdog/1.0 (+https://github.com/barlamanna/barlamanna)',
    },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new Error(`cour-constitutionnelle.ma HTTP ${res.status}`);
  }
  const payload = await res.json();
  return payload.data ?? [];
}

function stripTags(html) {
  return String(html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const citedIds = collectCitedDecisionIds(path.resolve('data'));
const rows = await fetchDecisions({ targetYear: year });

const uncited = rows
  .map((row) => ({
    id: Number(row.iddecision),
    number: row.numerodecision ?? null,
    date: String(row.datedecision ?? '').slice(0, 10),
    dossiers: stripTags(row.dossiers),
    url: DECISION_URL(row.iddecision),
  }))
  .filter((d) => d.date >= since && !citedIds.has(d.id))
  .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

if (asJson) {
  process.stdout.write(`${JSON.stringify({ year, since, cited_count: citedIds.size, uncited }, null, 2)}\n`);
} else if (uncited.length === 0) {
  console.log(`Aucune nouvelle décision non citée depuis ${since} (${citedIds.size} déjà citées dans data/).`);
} else {
  console.log(`${uncited.length} décision(s) publiée(s) depuis ${since} non encore citée(s) dans data/ :`);
  for (const d of uncited) {
    console.log(`- [${d.date}] Décision ${d.number ?? d.id} (${d.dossiers}) — ${d.url}`);
  }
}
