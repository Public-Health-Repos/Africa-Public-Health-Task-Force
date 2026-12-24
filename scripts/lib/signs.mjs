/**
 * WHO's signs, row by row: "<100" where a number is too small to give, and ">98" where it is too high.
 *
 * The number that we are sent beside such a text has lost its sign. The reader (parse.mjs) keeps the sign of every figure
 * and of both ends of its range, as [year, of the figure, of the low end, of the high end]. Without them the pages would
 * print "100" where WHO says "under 100". Until 24 December 2026 we kept only a list of the numbers that had a sign.
 *
 * Pure functions, tested in tests/signs.test.mjs.
 */

/** Were the signs of this copy kept row by row? */
export const hasSigns = (ind) => Boolean(ind?.signs) && !Array.isArray(ind.signs);

const PEOPLE = [['', (m) => [m.series, m.range, m.signs]], ...[['F'], ['M']].map(([s]) => [s, (m) => [m.bySex?.[s], m.rangeBySex?.[s], m.signsBySex?.[s]]])];
/** Every number of a copy that has a sign, or every number there is: [place, number, sign]. A place is "ISO3|year|sex|0, 1 or 2". */
function numbers(ind, all) {
  const out = new Map();
  for (const [who, of] of PEOPLE) {
    const [series, range, signs] = of(ind);
    for (const [iso, rows] of Object.entries((all ? series : signs) ?? {})) {
      const ends = new Map((range?.[iso] ?? []).map(([y, ...l]) => [y, l])), sign = new Map((signs?.[iso] ?? []).map(([y, ...l]) => [y, l])), value = all ? null : new Map(series?.[iso]);
      for (const [y, v] of rows) [all ? v : value.get(y), ...(ends.get(y) ?? [])].forEach((x, i) => { if (all || sign.get(y)?.[i]) out.set(`${iso}|${y}|${who}|${i}`, [x, sign.get(y)?.[i] ?? '']); });
    }
  }
  return out;
}
/** Every number with a sign in front of it. */
export const marked = (ind) => (hasSigns(ind) ? numbers(ind, false) : new Map());
/**
 * The numbers that are the same in both copies and have another sign now: `gone` had one and stand there plain, `come` were
 * plain and have one. Null when one of the copies was read before the signs were kept row by row.
 */
export function turnedSigns(old, next) {
  if (!hasSigns(old) || !hasSigns(next)) return null;
  const had = marked(old), has = marked(next);
  if (!had.size && !has.size) return { had: 0, gone: [], come: [] };
  const now = numbers(next, true), before = numbers(old, true);
  const plain = (all, with_) => (k, x) => all.get(k)?.[0] === x && !with_.has(k);
  return {
    had: had.size,
    gone: [...had].filter(([k, [x]]) => plain(now, has)(k, x)).map(([k]) => k),
    come: [...has].filter(([k, [x]]) => plain(before, had)(k, x)).map(([k]) => k),
  };
}
