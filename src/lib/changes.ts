/**
 * The record of changes in the figures, in words that say who made each change.
 *
 * Every refresh is compared with the copy before it, and each difference becomes one line. The refresh cannot
 * tell a figure that its publisher changed from one that changed because of us: a measure we only began to read
 * that day, or one we read wrongly for a while. A person adds those days to OURS, with what really happened.
 *
 * No data in here. Tested in tests/changes.test.mjs. Used by news.ts, /watch/ and /sources/.
 */
export interface Run { at: string; changes: string[] }
export interface Change {
  /** YYYY-MM-DD */
  day: string;
  text: string;
  /** Whose doing it was, when it was ours. */
  note?: string;
  href?: string;
}

interface Ours { day: string; starts: string; say?: (line: string) => string; note?: string; href?: string }
const WATER = { starts: 'Deaths from unsafe water', href: '/corrections/#unsafe-water' };
/** A survey or a measure that existed long before the day we began to read it. */
const older = (line: string) => line.replace(/^New survey for (.+?): /, 'Older survey added for $1: ');
/** Figures that WHO had published long before, and that we only began to show that day. */
const begun = (line: string) => `New on this site: ${line.replace(/: ([\d,]+) new figures/, ', $1 figures')}`;
export const OURS: Ours[] = [
  { ...WATER, day: '2026-12-09', note: 'Our mistake: this was one age group, not everyone' },
  { ...WATER, day: '2026-12-11', note: 'Part of the same mistake' },
  { ...WATER, day: '2026-12-15', note: 'Part of the same mistake' },
  { ...WATER, day: '2026-12-16', note: 'Everyone again: the end of our mistake' },
  { day: '2026-12-09', starts: 'New survey for Burkina Faso', say: older },
  { day: '2026-12-23', starts: 'Measles vaccine coverage (second dose)', say: begun },
  // WHO last changed its tobacco figures in January 2026. Until that day we had shown them only up to 2022.
  { day: '2026-12-24', starts: 'Tobacco use', say: begun, href: '/corrections/#tobacco-projections' },
];

/**
 * The last day a source changed a figure, as far as we know: the newest date that a publisher gives, or the day we
 * saw a difference ourselves. Publishers do not always move their date. Our own doings and new outbreak notices do not count.
 */
export function lastFigureChange(runs: Run[], published: (string | undefined)[]): string {
  const seen = changesOf(runs).filter((c) => !c.note && !c.text.startsWith('New on this site') && /\b(revised|withdrawn|new figures?)\b/.test(c.text)).map((c) => c.day);
  return [...published.filter((d): d is string => Boolean(d)), ...seen].map((d) => d.slice(0, 10)).sort().at(-1) ?? '';
}

/** Every change on record, newest first, each line once a day. `say` prints a date that stands inside a line. */
export function changesOf(runs: Run[], say: (iso: string) => string = (d) => d): Change[] {
  const seen = new Set<string>(), out: Change[] = [];
  for (const r of runs) for (const line of r.changes) {
    const day = r.at.slice(0, 10), o = OURS.find((x) => x.day === day && line.startsWith(x.starts));
    // The record still has our old name for the World Bank's GDP per person (conditions.ts).
    const text = (o?.say?.(line) ?? line).replace(/^Income per person \(World Bank\)/, 'GDP per person (World Bank)').replace(/\d{4}-\d{2}-\d{2}/g, say);
    if (seen.has(`${day}|${text}`)) continue;
    seen.add(`${day}|${text}`);
    out.push({ day, text, ...(o?.note ? { note: o.note } : {}), ...(o?.href ? { href: o.href } : {}) });
  }
  return out;
}
