/**
 * Two years of outbreak notices, played back. What the notices said on any one day: which countries the
 * notices of the 120 days before had named, and which outbreaks those notices were about.
 *
 * No data in here. Tested in tests/replay.test.mjs.
 */
import type { OutbreakEvent } from './events.ts';
import { fmtDate, inWords, listed, theName } from './format.ts';

/** For how many days a notice counts as recent. The same everywhere on the site. */
export const RECENT = 120;

/** One notice: its day, the countries it is about, and, for a notice about the whole region, those its text names. */
export interface Dot { d: string; to: string[]; text: string[]; url: string; /** Countries where, by this notice, it was declared over. */ over?: string[] }
/** One outbreak, with its notices, oldest first. */
export interface Lane { key: string; disease: string; dots: Dot[] }

const DAY = 86_400_000;
export const dayNo = (d: string): number => Math.round(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / DAY);
export const dayOf = (n: number): string => new Date(n * DAY).toISOString().slice(0, 10);

/** One lane for each outbreak, the one that began last on top. */
export const lanesOf = (events: OutbreakEvent[]): Lane[] =>
  events
    .map((e) => ({ key: e.key, disease: e.disease, dots: e.notices.map((n) => ({ d: n.date, to: n.countries, text: n.named ?? [], url: n.url, ...(n.over?.length && { over: n.over }) })).sort((a, b) => a.d.localeCompare(b.d)) }))
    .sort((a, b) => b.dots[0].d.localeCompare(a.dots[0].d) || a.disease.localeCompare(b.disease));

export type Shown = 'own' | 'text' | 'over';
export interface Moment {
  day: string;
  /** Countries with a notice of their own in the 120 days up to this day. */
  own: string[];
  /** Countries that only the text of a regional notice named in that time. */
  text: string[];
  /**
   * How a map shows each of them: `own`, an outbreak with a notice of its own that is not over; `text`, one that only a
   * regional notice names; `over`, when every outbreak it was named for had been declared over by this day.
   */
  shown: Record<string, Shown>;
  /** The outbreaks those notices were about. */
  lanes: Lane[];
  /** The newest notices up to this day: one, or several of the same day. `no` is 1 for the first notice about an outbreak. */
  last: { lane: Lane; dot: Dot; no: number }[];
}
/** Of several outbreaks in one country, the first of these is shown. */
const RANK: Shown[] = ['own', 'text', 'over'];
export function momentAt(lanes: Lane[], day: string): Moment {
  const to = dayNo(day);
  const own = new Set<string>(), text = new Set<string>();
  const out: Moment = { day, own: [], text: [], shown: {}, lanes: [], last: [] };
  for (const lane of lanes) {
    let live = false;
    /** Each country this outbreak was reported from, with the newest day of that. */
    const newestIn = new Map<string, number>(), ofOwn = new Set<string>();
    lane.dots.forEach((dot, i) => {
      const n = dayNo(dot.d);
      if (n > to || to - n > RECENT) return;
      live = true;
      dot.to.forEach((c) => { own.add(c); ofOwn.add(c); });
      dot.text.forEach((c) => text.add(c));
      [...dot.to, ...dot.text].forEach((c) => newestIn.set(c, Math.max(n, newestIn.get(c) ?? n)));
      const newest = out.last[0]?.dot.d ?? '';
      if (dot.d > newest) out.last = [];
      if (dot.d >= newest) out.last.push({ lane, dot, no: i + 1 });
    });
    for (const [c, n] of newestIn) {
      const over = lane.dots.some((x) => dayNo(x.d) >= n && dayNo(x.d) <= to && x.over?.includes(c));
      const now: Shown = over ? 'over' : ofOwn.has(c) ? 'own' : 'text', was = out.shown[c];
      if (!was || RANK.indexOf(now) < RANK.indexOf(was)) out.shown[c] = now;
    }
    if (live) out.lanes.push(lane);
  }
  out.own = [...own];
  out.text = [...text].filter((c) => !own.has(c));
  return out;
}

/** Every day that has a notice, in order. */
export const noticeDays = (lanes: Lane[]): string[] => [...new Set(lanes.flatMap((l) => l.dots.map((d) => d.d)))].sort();

/** The last day, up to this one, on which a country was named, if that was in the 120 days before, and for which disease. */
export interface Last { d: string; disease: string; /** Only in the text of a regional notice. */ text: boolean; /** The day of the notice that says it is over there. */ over?: string }
export function lastNamed(lanes: Lane[], iso: string, day: string): Last | undefined {
  const to = dayNo(day);
  let best: Last | undefined;
  for (const own of [true, false]) {
    for (const l of lanes) for (const x of l.dots) {
      const n = dayNo(x.d);
      if (n > to || to - n > RECENT || !(own ? x.to : x.text).includes(iso)) continue;
      if (best && x.d <= best.d) continue;
      const over = l.dots.find((y) => y.d >= x.d && y.d <= day && y.over?.includes(iso))?.d;
      best = { d: x.d, disease: l.disease, text: !own, ...(over && { over }) };
    }
    if (best) return best;
  }
  return undefined;
}

type Name = (iso: string) => string;
/**
 * "First notice: Cholera, in Angola." WHO may have written about an outbreak before our record starts. So one that
 * begins in the first 120 days of the record is counted "in our record".
 */
export function sayNotice({ lane, dot, no }: Moment['last'][number], name: Name, start: string): string {
  const where = dot.to.length ? `in ${listed(dot.to.map((c) => theName(name(c))))}` : 'in the WHO African Region';
  const text = dot.text.length ? ` Its text names ${inWords(dot.text.length)} African ${dot.text.length === 1 ? 'country' : 'countries'}. A name does not always mean cases.` : '';
  const ours = dayNo(lane.dots[0].d) - dayNo(start) < RECENT ? ' in our record' : '';
  const over = !dot.over ? '' : dot.to.length && dot.to.every((c) => dot.over!.includes(c)) ? ' The outbreak was declared over.' : ` In ${listed(dot.over.map((c) => theName(name(c))))}, it was declared over.`;
  return `${no === 1 ? 'First notice' : `Notice ${no}`}${ours}: ${lane.disease}, ${where}.${over}${text}`;
}
/** What the notices of the 120 days before had said. `start` is the first day of our record. */
export function sayMoment(m: Moment, start: string): string {
  const n = m.lanes.length, c = m.own.length + m.text.length;
  const short = dayNo(m.day) - dayNo(start) < RECENT ? ` Our record starts on ${fmtDate(start)}, so earlier notices are missing here.` : '';
  if (!n) return `In the 120 days up to ${fmtDate(m.day)}, WHO wrote no notice about Africa alone. That is not the same as no outbreaks.${short}`;
  return `In the 120 days up to ${fmtDate(m.day)}, WHO’s notices about Africa were about ${inWords(n)} ${n === 1 ? 'outbreak' : 'outbreaks'} and named ${inWords(c)} ${c === 1 ? 'country' : 'countries'}.${short}`;
}
/** "3 notices, 14 Jan 2025 to 13 Mar 2025" */
export function saySpan(l: Lane): string {
  const n = l.dots.length, a = l.dots[0].d, b = l.dots[n - 1].d;
  const from = a.slice(0, 4) === b.slice(0, 4) ? fmtDate(a).replace(/ \d{4}$/, '') : fmtDate(a);
  return n === 1 ? `1 notice, ${fmtDate(a)}` : `${n} notices, ${from} to ${fmtDate(b)}`;
}
/** The countries of an outbreak, for its line on the timeline. */
export const placesOfLane = (l: Lane, name: Name): string => {
  const own = [...new Set(l.dots.flatMap((d) => d.to))], text = new Set(l.dots.flatMap((d) => d.text));
  return own.length ? listed(own.map(name)) : text.size ? `WHO African Region, naming ${inWords(text.size)} countries` : 'WHO African Region';
};
