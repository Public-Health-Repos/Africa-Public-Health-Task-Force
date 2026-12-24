/**
 * The fault drill on the figures that are in src/data/generated now, as the refresh left them.
 *
 *   node scripts/run-drill.mjs
 *
 * Prints what got through and what was stopped although it was honest. Exit 1 when there is any of either.
 * The page /sources/ runs the same drill while it is built and shows the count (scripts/lib/drill.mjs).
 */
import { readFileSync } from 'node:fs';
import { drill } from './lib/drill.mjs';
import { limitOf } from '../src/lib/atmost.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8'));
const copies = { countries: read('countries'), areas: read('areas'), limitOf, ...Object.fromEntries(['indicators', 'demographics', 'ihr', 'rainfall', 'signals', 'subnational'].map((f) => [f, read(`generated/${f}`)])) };
const { faults, caught, honest, passed } = drill(copies);
console.log(`${caught} of ${faults.length} made-up faults caught, ${passed} of ${honest.length} honest updates let through`);
for (const f of faults) if (f.how === 'missed') console.log(`  got through: ${f.name}. ${f.why}`);
for (const h of honest) if (!h.ok) console.log(`  stopped although it is honest: ${h.name}. ${h.why}`);
if (process.argv.includes('--all')) for (const f of faults) console.log(`  ${f.how.padEnd(10)} ${f.id.padEnd(18)} ${f.why.slice(0, 200)}`);
process.exitCode = caught === faults.length && passed === honest.length ? 0 : 1;
