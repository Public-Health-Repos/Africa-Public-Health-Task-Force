/**
 * Figures that are only a limit.
 *
 * WHO writes "<100" where a number is too small to give, and the figure we are sent beside it has lost the
 * sign. The pages know these figures from a table, `limitOf` in src/lib/atmost.ts. This compares that table
 * with the signs in the newest copy, so that nobody reads "under 1,000" as exactly 1,000 because the table
 * is old. The reader (parse.mjs) keeps the signs of each measure as [figure, sign, with the sign, in all].
 */
const MEANS = { under: '<', 'or less': '<', over: '>' };

/**
 * `unknown`: WHO gives only a limit and the pages would print an exact figure.
 * `gone`:    the pages say "under" or "over" and WHO now gives an exact figure, at least in part.
 * Returns null for a copy that was read before signs were kept.
 */
export function compareSigns(key, ind, limitOf) {
  if (!ind.signs) return null;
  const figures = new Set([ind.series, ind.bySex?.F, ind.bySex?.M].filter(Boolean).flatMap((s) => Object.values(s).flat().map(([, v]) => v)));
  const says = (v) => MEANS[limitOf(key, v)];
  return {
    unknown: ind.signs.filter(([v, sign]) => says(v) !== sign).map(([v, sign]) => `${sign === '<' ? 'under' : 'over'} ${v.toLocaleString('en-GB')}`),
    gone: [...figures].filter((v) => says(v)).filter((v) => {
      const now = ind.signs.find(([x, sign]) => x === v && sign === says(v));
      return !now || (limitOf(key, v) !== 'or less' && now[2] < now[3]);
    }).sort((a, b) => a - b).map((v) => `${limitOf(key, v) === 'over' ? 'over' : 'under'} ${v.toLocaleString('en-GB')}`),
  };
}
