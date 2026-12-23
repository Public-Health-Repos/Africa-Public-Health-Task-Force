/**
 * Runs nine versions of the 2030 projection on past years and writes how each one did, for the table on
 * /methods/#track-record. The rule for choosing was written down before the results were seen:
 *
 *   1. A version whose futures lie further from what happened than the simplest version's is not used
 *      (CRPS as a share of the miss when assuming no change, averaged over all goals).
 *   2. It has to repair two faults an independent reviewer had found in the simplest version: one blend was
 *      used although others did about as well, and high chances at the vaccine goals came true too rarely.
 *   3. Of those, the one whose 80% ranges come closest to holding 80 in 100, and between equals the simpler one.
 *
 * Run it again when the method or the list of goals changes: node scripts/compare-projections.mjs
 * It takes about half a minute. The site does not run it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fit, DEFAULTS } from '../src/lib/forecast.ts';
import { outlookMeasures, exactOnly, lineAt, isLow, LIKELY } from '../src/lib/aims.ts';

const data = JSON.parse(readFileSync(new URL('../src/data/generated/indicators.json', import.meta.url)));
const mean = (a) => a.reduce((t, v) => t + v, 0) / a.length;
const versions = [];
for (const near of [0, 1, 2]) {
  for (const part of [1, 1 / 2, 1 / 3]) {
    const runs = outlookMeasures.map((m) => fit(exactOnly(m, data.indicators[m.key].series), m.scale, { near, part, line: lineAt(m), low: isLow(m) }).track);
    const vaccines = runs.filter((_, i) => ['mcv1', 'dtp3'].includes(outlookMeasures[i].key));
    const high = vaccines.flatMap((t) => t.goalStated.map((p, i) => [p, t.goalHappened[i]])).filter(([p]) => p >= LIKELY);
    versions.push({
      near, part: Number(part.toFixed(2)),
      distance: Number(mean(runs.map((t) => t.crps)).toFixed(3)),
      held: Number(mean(runs.map((t) => t.caught)).toFixed(3)),
      vaccines: { n: high.length, said: Number(mean(high.map((x) => x[0])).toFixed(3)), happened: Number(mean(high.map((x) => x[1])).toFixed(3)) },
      brier: Number(mean(runs.map((t) => mean(t.goalStated.map((p, i) => (p - t.goalHappened[i]) ** 2)))).toFixed(4)),
    });
    console.log(versions.at(-1));
  }
}
writeFileSync(new URL('../src/data/projection-versions.json', import.meta.url), JSON.stringify({ tested: new Date().toISOString().slice(0, 10), goals: outlookMeasures.length, inUse: DEFAULTS, versions }, null, 1) + '\n');
