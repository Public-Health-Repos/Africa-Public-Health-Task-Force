/**
 * Saves the 2030 projections on the day they are first shown.
 *
 *   node scripts/save-forecasts.mjs
 *
 * For each goal the projections are worked out from today's figures. If they differ from the last copy (WHO has
 * published something new, or the method has changed), a new file is written:
 *
 *   src/data/generated/forecasts/<measure>.<YYYY-MM-DD>.json
 *
 * A saved file is never opened for writing again. The site marks each copy when WHO publishes figures for later
 * years: /methods/#on-record. Runs after every refresh (.github/workflows/deploy.yml). Takes a few seconds.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { outlookMeasures } from '../src/lib/aims.ts';
import { forPages } from '../src/lib/figures.ts';
import { toSave, sameAs } from '../src/lib/record.ts';

const dir = new URL('../src/data/generated/forecasts/', import.meta.url);
const { indicators } = JSON.parse(readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url), 'utf8'));
const today = new Date().toISOString().slice(0, 10);
mkdirSync(dir, { recursive: true });
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

let written = 0;
for (const m of outlookMeasures) {
  const ind = indicators[m.key];
  if (!ind) { console.log(`${m.key}: no figures, nothing saved`); continue; }
  const last = files.filter((f) => f.startsWith(`${m.key}.`)).at(-1);
  const next = toSave(m, forPages(ind).series, today, ind.sourceUpdated ?? null);
  if (last && sameAs(JSON.parse(readFileSync(new URL(last, dir), 'utf8')), next)) continue;
  const file = new URL(`${m.key}.${today}.json`, dir);
  // 'wx' refuses to write over a file that is there. A second change on one day waits for the next.
  try { writeFileSync(file, `${JSON.stringify(next)}\n`, { flag: 'wx' }); written++; console.log(`${m.key}: ${Object.keys(next.rows).length} projections saved`); }
  catch (e) { if (e.code !== 'EEXIST') throw e; console.log(`${m.key}: changed again today, saved tomorrow`); }
}
console.log(written ? `${written} new ${written === 1 ? 'file' : 'files'} on the record` : 'Nothing new to save');
