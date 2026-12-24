/**
 * Everything one disease page shows, worked out from the data when the site is built.
 *
 * A measure has one view, or two when it is a count: per 100,000 people, which comes first, and the number itself.
 * The figures, the map, the lists, the line and the sentences of a view all come from the same few numbers here,
 * so they cannot disagree. How a figure is put into words is in diseasewords.ts.
 */
import {
  anyYears, atYear, byIso, comparable, continental, countries, demographics, fullYear, fullYears, indicators, isCount, median, newMethod, notRated, outbreakEvents, rangeOf, regions, signals,
  type Indicator, type OutbreakEvent,
} from './data';
import type { ChartSpec, Series } from './linechart';
import { topics, type Topic } from './topics';
import { verdict } from './judge';
import { exact, outwards, rangeText } from './chartwords';
import { conditionOf, modelled, NOT_RATED, rampOf, type Ramp } from './conditions';
import { ageUnit, isAdjusted } from './adjusted';
import { bare, limitOf, limitText, sayLimit, type Limit } from './atmost';
import { per100k, rateDecimals, rateText, sayRate, together, NUMBER, PER_PEOPLE, type Points } from './percapita';
import { bigSay, change, counted, countName, ends, hiding, figure, isPercent, list, moved, named, printed, sayEnds, sayLeftOut, sayMiddle, sayMissing, sayNewer, saySwing, sayTotal, yearRuns, type Move, type Place, type Unit } from './diseasewords';
import { apartShort } from './projected';
import { capital, fmtCompact, inSentence, inWords, theName } from './format';

export type As = '' | 'rate' | 'number';
export interface Tile { label: string; value: string; note: string; tone?: 'good' | 'bad' }
export interface View {
  as: As;
  /** The name of the measure as this view shows it: "Malaria deaths per 100,000 people". */
  title: string;
  /** What the figures are in, in a few words, for read-outs and tiles. "%" stands alone; what it is a percentage of is in the unit of the measure. */
  unit: string;
  values: Record<string, { year: number; value: number; range?: [number, number]; /** WHO's range in words, where one of its ends is only a limit: "under 500 to 780". */ span?: string; under?: boolean; atMost?: boolean }>;
  say: (v: number) => string;
  /** Whole numbers of cases, for the classes of the map. */
  whole: boolean;
  tiles: Tile[];
  /** The sentences beside the figures. */
  detail: string[];
  top: { name: string; value: number; href: string; note?: string; aside?: string }[];
  topTitle: string;
  regions: { name: string; value: number; note: string }[];
  regionTitle: string;
  /** One line under the map, where the map needs it. */
  mapNote?: string;
  spec: ChartSpec;
  /** The widest years the line covers. */
  first: number;
  /** Years in which some countries have a figure, but too few for the line for Africa. */
  left: number[];
}
export interface Measure {
  key: string;
  ind: Indicator;
  year: number;
  count: boolean;
  estimate: boolean;
  /** A model stands behind the figures (conditions.ts). */
  modelled: boolean;
  neutral: boolean;
  worse: boolean;
  ramp: Ramp;
  /** The sentence at the top of the page: one for each measure, with what its name leaves out (conditions.ts). */
  lead: string;
  views: View[];
  /** The first and the last figure for the middle country, where they may be compared. */
  move: Move | null;
  missing: string[];
  method: { from: number; note: string } | null;
  /** WHO publishes a range for this measure. */
  ranged: boolean;
  /** Countries for which WHO gives only an upper limit, and the sum of those limits. */
  limits: { n: number; sum: number } | null;
}

const people = demographics.measures.population.series;
const peopleBy = new Map(Object.entries(people).map(([iso, s]) => [iso, new Map(s)]));
const peopleIn = (iso: string, year: number) => peopleBy.get(iso)?.get(year);
/**
 * The years a page can show. A count is shown for every 100,000 people as well, so it needs the population of the same year.
 * WHO can be a year ahead of the World Bank for days or weeks. Until the World Bank follows, the page keeps the last year with both.
 */
const shownYears = (key: string): number[] => (isCount(key) ? fullYears(key).filter((y) => countries.filter((c) => peopleIn(c.iso3, y)).length > countries.length / 2) : fullYears(key));
/** The short form of a unit: "%", "cases per 1,000 people at risk". */
export const shortUnit = (unit: string) => (unit.startsWith('%') ? '%' : unit === 'index, 0 to 100' ? 'out of 100' : unit.replace(/, .*$/, '').replace('1,000 population at risk', '1,000 people at risk').replace(/0 population$/, '0 people').replace('uninfected population', 'uninfected people'));
const place = (iso: string) => byIso.get(iso)!;
const href = (iso: string) => `/watch/countries/${place(iso).slug}/`;

/** Every year from the first to the last, so that a missing year shows as a gap. */
const yearsOf = (s: Points) => (s.length ? Array.from({ length: s.at(-1)![0] - s[0][0] + 1 }, (_, i) => s[0][0] + i) : []);
const onto = (x: number[], s: Points) => {
  const of = new Map(s);
  return x.map((y) => of.get(y) ?? null);
};
const tone = (was: number, now: number, ind: Indicator, neutral: boolean): Tile['tone'] => {
  const is = verdict({ value: now }, was, neutral ? 'neutral' : ind.dir === 'worse' ? 'low' : 'high').is;
  return is === 'better' ? 'good' : is === 'worse' ? 'bad' : undefined;
};
/** Who holds an end, for a tile: up to two names, or how many share it. */
const who = (xs: Place[]) => [xs.length <= 2 ? list(xs.map((x) => x.name)) : `${xs.length} countries`, ...new Set(xs.flatMap((x) => (x.apart ? [x.apart] : [])))].join('. ');

function endTiles(items: Place[], say: (v: number) => string, short: (v: number) => string): Tile[] {
  const { high, low } = ends(items, say);
  const lowest = printed(low[0], short);
  return [
    { label: 'Highest', value: printed(high[0], short), note: who(high) },
    // Who is lowest is not known when another country has only an upper limit.
    hiding(items, say).length
      ? { label: 'Lowest', value: low[0].under || low[0].said ? lowest : `${lowest} or less`, note: 'WHO gives only a limit' }
      : { label: 'Lowest', value: lowest, note: who(low) },
  ];
}
function moveTiles(cont: Points, year: number, u: Unit, of: string, say: (v: number) => string, ind: Indicator, key: string, neutral: boolean): Tile[] {
  const now = cont.find(([y]) => y === year)?.[1];
  if (now == null) return [];
  const tile = (from: [number, number] | undefined, label: string): Tile[] =>
    from && from[0] < year && comparable(key, from[0], year) ? [{ label, value: change(from[1], now, u), note: `${of} was ${say(from[1])} in ${from[0]}`, tone: tone(from[1], now, ind, neutral) }] : [];
  const start = cont.find(([y]) => comparable(key, y, year));
  const ten = cont.find(([y]) => y === year - 10);
  return [...tile(start, `Change since ${start?.[0]}`), ...(start && ten && ten[0] > start[0] ? tile(ten, 'Last ten years') : [])];
}

/** A measure that is a rate, a percentage or an index: the middle African country stands for Africa. */
function plainView(key: string, ind: Indicator, year: number, neutral: boolean): { view: View; lead: string; move: Move | null } {
  const u: Unit = { decimals: ind.decimals, unit: ind.unit };
  const pc = isPercent(u) ? '%' : '';
  const short = `${shortUnit(ind.unit)}${isAdjusted(key) && !pc ? ' (adjusted for age)' : ''}`;
  // A limit is written with WHO's own digits: "under 0.1", without a zero behind it.
  const say = (v: number) => (limitOf(v) ? limitText(v) : exact(v, ind.decimals, true));
  const saying = (v: number) => sayLimit(v, figure(v, u));
  const values = Object.fromEntries(Object.entries(atYear(key, year)).map(([iso, v]) => {
    const r = rangeOf(key, iso, year);
    return [iso, { ...v, range: r ? ([r.lo, r.hi] as [number, number]) : undefined }];
  }));
  const items = Object.entries(values).map(([iso, v]) => ({ iso, name: place(iso).name, value: v.value, said: limitOf(v.value) === 'under', apart: apartShort(ind, iso) }));
  const full = new Set(fullYears(key));
  const cont = continental(key, 'median', 20).filter(([y]) => ind.kind === 'estimate' || full.has(y));
  const now = cont.find(([y]) => y === year)?.[1] ?? median(items.map((x) => x.value));
  const left = anyYears(key).filter((y) => !cont.some(([q]) => q === y));
  const method = newMethod(key);
  const start = cont.find(([y]) => comparable(key, y, year));
  // Reported figures come from a different set of countries each year, so their first and last years are not set side by side.
  const move: Move | null = ind.kind === 'estimate' && start && start[0] < year ? { from: start[0], was: start[1], now } : null;
  const x = yearsOf(cont);
  const line = onto(x, cont);
  const series: Series[] = method && x[0] < method.from
    ? [
        { name: 'African median, earlier method', values: line.map((v, i) => (x[i] < method.from ? v : null)), slot: 'muted', says: '' },
        { name: `African median, method used since ${method.from}`, values: line.map((v, i) => (x[i] >= method.from ? v : null)), slot: 4, says: 'With the new method, the African median' },
      ]
    : [{ name: 'African median', values: line, slot: 'muted', part: left.length > 0 || undefined }];
  const worse = ind.dir === 'worse';
  // The end with most to gain, or the highest where neither end is better.
  const highest = neutral || worse;
  const top = items.slice().sort((a, b) => (highest ? b.value - a.value : a.value - b.value) || a.name.localeCompare(b.name)).slice(0, 10);
  const byRegion = regions.flatMap((r) => {
    const v = items.filter((x) => place(x.iso).region === r).map((x) => x.value);
    return v.length ? [{ name: `${r} Africa`, value: median(v), note: `${v.length} ${v.length === 1 ? 'country' : 'countries'}` }] : [];
  });
  return {
    move,
    lead: sayMiddle(key, ind.label, u, year, now, move),
    view: {
      as: '', title: ind.label, unit: short, values, say, whole: false,
      tiles: [
        { label: 'African median', value: saying(now), note: `${pc ? 'The middle country' : short} · ${year}` },
        ...endTiles(items, say, saying),
        ...(ind.kind === 'estimate' ? moveTiles(cont, year, u, 'Median', (v) => figure(v, u), ind, key, neutral) : []),
        { label: 'Countries with a figure', value: String(items.length), note: `of ${countries.length}, for ${year}` },
      ],
      detail: [sayEnds(items, saying, pc ? '' : short)], left,
      top: top.map((x) => ({ name: x.name, value: x.value, href: href(x.iso), note: String(year), aside: x.apart })),
      topTitle: `${highest ? 'Highest' : 'Lowest'} ten countries, ${year}`,
      regions: byRegion, regionTitle: `Median of each region, ${year}`,
      spec: { x, xFmt: 'year', yLabel: `${ind.label}, ${ageUnit(key, ind.unit)}`, decimals: ind.decimals, height: 300, breakAt: method?.from, jumps: ind.kind === 'reported' || undefined, series },
      first: x[0] ?? year,
    },
  };
}

/** WHO's own description of the measure: https://www.who.int/data/gho/indicator-metadata-registry/imr-details/4671 */
const SAME_PERSON = 'WHO counts each person once and takes these numbers from the countries’ own district reports. So the two sources disagree about how many people live there.';

/** A count: Africa is taken together, first for every 100,000 people and then as a number. */
function countViews(key: string, ind: Indicator, year: number): { views: View[]; lead: string; limits: Measure['limits'] } {
  const of = counted(key);
  const estimate = ind.kind === 'estimate';
  const full = shownYears(key);
  // The newest year can wait for the World Bank's count of people, which has a note of its own.
  const whole = new Set(fullYears(key)), left = anyYears(key).filter((y) => !whole.has(y));
  const totals = full.map((y) => ({ y, ...together(Object.entries(atYear(key, y)).map(([iso, v]) => ({ n: bare(v.value), people: peopleIn(iso, y) }))) }));
  const now = totals.find((x) => x.y === year)!;
  const was = estimate ? totals[0] : null;
  const before = (y: number) => y < year && y >= year - 10;
  const recent = totals.filter((x) => before(x.y)), gaps = left.filter(before);
  const pick = (f: (x: (typeof totals)[number]) => number, low: boolean) => recent.reduce((a, b) => ((low ? f(b) < f(a) : f(b) > f(a)) ? b : a));
  const items = Object.entries(atYear(key, year)).map(([iso, v]) => {
    const r = rangeOf(key, iso, year);
    const pop = peopleIn(iso, year);
    const known = r && !limitOf(r.lo) && !limitOf(r.hi), n = bare(v.value);
    return { iso, name: place(iso).name, n, open: r && !known ? r : undefined, lo: known ? r.lo : undefined, hi: known ? r.hi : undefined, pop, rate: per100k(n, pop), under: limitOf(v.value) === 'under' };
  });
  const limited = items.filter((x) => x.under);
  const none = items.filter((x) => x.n === 0).length;
  const zeros = none > 1 ? `${none} countries reported none.` : none ? `${theName(items.find((x) => x.n === 0)!.name)} reported none.` : '';
  // More people counted than live there: at least one of the two figures cannot be right.
  const over = items.filter((x) => x.pop && x.n > x.pop);

  const build = (as: 'rate' | 'number'): View => {
    const rate = as === 'rate';
    // "Under 500 deaths" is under 42.227 for every 100,000 people in Djibouti, so it is told as "under 42.3".
    const out = (v: number, is?: Limit | null) => (rate ? outwards(v, rateDecimals(v), is) : v);
    const val = (x: (typeof items)[number]) => (rate ? x.rate && out(x.rate, x.under ? 'under' : null) : x.n);
    const scale = (v: number, pop?: number) => (rate ? per100k(v, pop)! : v);
    const say = rate ? sayRate : (v: number) => exact(v, 0);
    const short = rate ? sayRate : (v: number) => (v >= 1e6 ? fmtCompact(v) : exact(v, 0));
    const here = items.filter((x) => val(x) != null);
    const spanOf = (c: (typeof items)[number]) => {
      if (!c.open) return undefined;
      const text = rangeText({ lo: [scale(c.open.lo, c.pop)], hi: [scale(c.open.hi, c.pop)], limits: { lo: [limitOf(c.open.lo) ?? null], hi: [limitOf(c.open.hi) ?? null] } }, 0, (v, is) => say(out(v, is)));
      return / to /.test(text) ? text : undefined;
    };
    const places: Place[] = here.map((x) => ({ name: x.name, value: val(x)!, under: x.under }));
    const cont: Points = totals.flatMap((x) => { const v = rate ? x.rate : x.n; return v == null ? [] : [[x.y, v] as [number, number]]; });
    const x = yearsOf(cont);
    const top = here.filter((c) => val(c)! > 0 && !c.under).sort((a, b) => val(b)! - val(a)! || a.name.localeCompare(b.name)).slice(0, 10);
    const lo = recent.length > 2 && !estimate ? pick((r) => (rate ? r.rate! : r.n), true) : null;
    const hi = lo ? pick((r) => (rate ? r.rate! : r.n), false) : null;
    const v = (r: (typeof totals)[number]) => (rate ? r.rate! : r.n);
    // Our own sum of WHO's estimates is not known to the last person.
    const totalText = (n: number) => (estimate && n < 1e6 ? bigSay(n, true) : short(n));
    const unit = rate ? `${of} per 100,000 people` : ind.unit === 'people' ? of : ind.unit;
    const tilesOfEnds = endTiles(places, say, short);
    if (rate && over.some((c) => ends(places, say).high.some((x) => x.name === c.name))) tilesOfEnds[0].note += ', more than its population';
    return {
      as, unit, say, whole: !rate,
      title: rate ? `${ind.label} per 100,000 people` : `${ind.label}, number`,
      values: Object.fromEntries(here.map((c) => [c.iso, { year, value: val(c)!, under: c.under || undefined, span: spanOf(c), range: c.lo != null && c.hi != null ? ([scale(c.lo, c.pop), scale(c.hi, c.pop)] as [number, number]) : undefined }])),
      tiles: [
        { label: rate ? 'Africa together' : 'African total', value: rate ? short(v(now)) : totalText(now.n), note: `${unit} · ${year}` },
        ...tilesOfEnds,
        // A number of people grows with the population, so only the rate is called better or worse.
        ...(estimate ? moveTiles(cont, year, { decimals: 0, unit: '' }, rate ? 'Africa' : 'Total', rate ? sayRate : (n) => bigSay(n, true), ind, key, !rate) : []),
        ...(lo && hi ? [{ label: 'Ten years before', value: `${short(v(lo))} to ${short(v(hi))}`, note: `Lowest in ${lo.y}, highest in ${hi.y}${gaps.length ? `, leaving out ${yearRuns(gaps)}` : ''}` }] : []),
        { label: 'Countries with a figure', value: String(items.length), note: `of ${countries.length}, for ${year}` },
      ],
      detail: [
        sayEnds(places, rate ? rateText : (n) => bigSay(n), rate ? `${of} per 100,000 people` : of, limited.length ? { such: `fewer than ${exact(Math.max(...limited.map((x) => x.n)))} ${of}`, what: rate ? 'rate' : 'number' } : undefined),
        ...(lo && hi && !rate ? [saySwing([lo.y, lo.n], [hi.y, hi.n], of, gaps)] : []),
        ...(!rate && zeros && ends(places, say).low.length !== none ? [zeros] : []),
        ...(over.length ? [`In ${list(over.map((c) => theName(c.name)))} the number is larger than the population (${over.map((c) => `${bigSay(c.n)} against ${bigSay(c.pop!)}`).join('; ')}). ${key === 'ntd_interventions' ? SAME_PERSON : 'At least one of the two figures is off, or some people were counted twice.'}`] : []),
      ],
      top: top.map((c) => ({ name: c.name, value: val(c)!, href: href(c.iso), note: rate && over.includes(c) ? 'more than the population' : undefined })),
      left,
      topTitle: top.length < 10 ? `The ${top.length} ${top.length === 1 ? 'country' : 'countries'} above zero, ${year}` : `Highest ten countries, ${year}`,
      regions: regions.flatMap((r) => {
        const them = items.filter((c) => place(c.iso).region === r);
        const t = together(them.map((c) => ({ n: c.n, people: c.pop })));
        const k = them.length;
        const l = them.filter((c) => c.under).length;
        return k ? [{ name: `${r} Africa`, value: rate ? t.rate! : estimate && t.n >= 1000 ? Number(t.n.toPrecision(3)) : t.n, note: `${k} ${k === 1 ? 'country' : 'countries'}${l ? `, ${l} counted at WHO’s upper limit` : ''}` }] : [];
      }),
      regionTitle: rate ? `Each region taken together, ${year}` : `Total of each region, ${year}`,
      mapNote: rate ? undefined : `Large countries have more ${of} because more people live there. Switch to “${PER_PEOPLE}” to compare countries.`,
      spec: {
        x, xFmt: 'year', yLabel: rate ? `${ind.label} per 100,000 people` : countName(ind.label, ind.unit), decimals: rate ? Math.max(rateDecimals(Math.max(...cont.map(([, n]) => n))), rateDecimals(cont.at(-1)![1])) : 0, height: 300, jumps: !estimate || undefined, rounded: estimate || undefined,
        series: [{ name: rate ? 'Africa together' : 'African total', values: onto(x, cont), slot: 'muted', says: rate ? 'The rate for Africa as a whole' : 'The African total', part: left.length > 0 || undefined }],
      },
      first: x[0] ?? year,
    };
  };
  return {
    lead: sayTotal(key, ind.label, estimate, { year, n: now.n, rate: now.rate, countries: items.length, was: was && was.y < year ? { year: was.y, n: was.n, rate: was.rate } : null }),
    views: [build('rate'), build('number')],
    limits: limited.length ? { n: limited.length, sum: limited.reduce((t, x) => t + x.n, 0) } : null,
  };
}

export function measuresOf(t: Topic): Measure[] {
  return t.indicators.map((key, i) => {
    const ind = indicators[key];
    const year = shownYears(key).at(-1)!, newest = fullYear(key);
    const count = isCount(key);
    const neutral = notRated.has(key);
    const has = atYear(key, year);
    const missing = countries.filter((c) => !has[c.iso3]).map((c) => c.name);
    const made = count ? countViews(key, ind, year) : null;
    const plain = made ? null : plainView(key, ind, year, neutral);
    const method = newMethod(key);
    const views = made?.views ?? [plain!.view];
    for (const v of views) {
      v.detail.push(sayMissing(missing, countries.length, year));
      if (newest > year) v.detail.push(`WHO’s figures for ${newest} are out. This page moves on when the population for that year is known, because a rate needs both.`);
      const newer = Object.values(ind.series).filter((s) => s.at(-1)![0] > newest).length;
      v.detail.push(...[sayNewer(newer, newest), sayLeftOut(v.left)].filter(Boolean));
      if (method) v.detail.push(method.note);
      if (neutral) v.detail.push(NOT_RATED[key]);
    }
    // Doctors and nurses have the same note, so it stands once, after the second.
    const told = conditionOf(key) === conditionOf(t.indicators[i + 1] ?? '') ? '' : conditionOf(key);
    return { key, ind, year, count, estimate: ind.kind === 'estimate', modelled: modelled(ind), neutral, worse: ind.dir === 'worse', ramp: rampOf(ind), lead: [made?.lead ?? plain!.lead, told].filter(Boolean).join(' '), views, move: plain?.move ?? null, missing, method, ranged: !!ind.range && Object.keys(ind.range).length > 0, limits: made?.limits ?? null };
  });
}

/** The card of one topic on /watch/diseases/: its first measure in one figure, one thin line and a few words. */
export interface Headline {
  topic: Topic;
  value: string;
  what: string;
  line: Points;
  /** What happened since the first year, in the words the topic's own page uses. '' where years may not be compared. */
  moved: string;
  tone: 'good' | 'bad' | '';
  /** The first year the figure is compared with. */
  since: number | null;
}
export function headline(topic: Topic): Headline {
  const [m] = measuresOf({ ...topic, indicators: topic.indicators.slice(0, 1) });
  const { key, ind, year, move } = m;
  const view = m.views.at(-1)!;
  const line = (m.count ? view : m.views[0]).spec;
  // Only the years of one method, so the line on the card never crosses a change of method.
  const pts: Points = line.x.flatMap((y, i) => {
    const v = line.series.map((s) => s.values[i]).find((n) => n != null);
    return v == null || !comparable(key, y, year) ? [] : [[y, v] as [number, number]];
  });
  const u: Unit = { decimals: ind.decimals, unit: ind.unit };
  // The colour and the words follow one margin (judge.ts), so a card without a colour never reads like a rise or a fall.
  const way = move ? tone(move.was, move.now, ind, m.neutral) ?? '' : '';
  return {
    topic, line: pts,
    value: m.count ? bigSay(pts.at(-1)![1], m.estimate) : view.tiles[0].value,
    what: `${m.count || isPercent(u) ? `${ind.label}${isAdjusted(key) ? ', adjusted for age' : ''}` : named(ind.label, view.unit)}. ${m.count ? 'African total' : 'African median'}, ${year}.`,
    moved: move ? capital(moved(move, u)) : m.count || ind.kind === 'reported' ? `Reported, ${pts[0][0]} to ${year}` : m.method ? `New method since ${m.method.from}` : '',
    tone: way,
    since: move?.from ?? null,
  };
}
/** "For 14 of these topics the main figure can be compared with 2000. In the middle African country it is better now for 11 of them, and worse for one: diabetes prevalence." */
export function sayHeadlines(hs: Headline[]): string {
  const old = hs.filter((h) => h.since === 2000 && !notRated.has(h.topic.indicators[0]));
  const better = old.filter((h) => h.tone === 'good');
  const worse = old.filter((h) => h.tone === 'bad');
  const same = old.filter((h) => !h.tone);
  const name = (l: Headline[]) => list(l.map((h) => inSentence(indicators[h.topic.indicators[0]].label)));
  return [
    `For ${old.length} of these topics the main figure can be compared with 2000. In the middle African country it is better now for ${better.length} of them`,
    worse.length ? `, and worse for ${worse.length === 1 ? 'one' : worse.length}: ${name(worse)}` : '',
    '.',
    same.length ? ` ${same.length === 1 ? 'One has' : `${capital(inWords(same.length))} have`} hardly moved: ${name(same)}.` : '',
  ].join('');
}

/** How to read the page, true for the measures it has. */
export function howTo(ms: Measure[]): string {
  const counts = ms.some((m) => m.count);
  const high = ms.every((m) => m.worse);
  const low = ms.every((m) => !m.worse && !m.neutral);
  const firsts = [...new Set(ms.flatMap((m) => m.views.map((v) => v.first)))].sort();
  return [
    ms.length > 1 ? 'Choose a measure first.' : '',
    'The key under the map says what each colour means. Stripes mean no figure.',
    high ? 'The list shows the ten highest countries.' : low ? 'The list shows the ten lowest countries, where there is most to gain.' : `The list shows the ten countries with most to gain: the highest where less is better, the lowest where more is better.${ms.some((m) => m.neutral) ? ' Where neither is better, it shows the ten highest.' : ''}`,
    `The line starts in ${firsts.length === 1 ? firsts[0] : 'the first year with figures from most countries'}.`,
    counts ? `Cases and deaths come first for every 100,000 people, so that a large country does not look worst because it is large. “${NUMBER}” shows how many there were.` : '',
  ].filter(Boolean).join(' ');
}

/** WHO outbreak notices about the diseases of a page. The names are the ones the notices use. */
const NOTICES: Record<string, RegExp> = {
  malaria: /malaria/i,
  'water-sanitation-and-diarrhoeal-disease': /^cholera/i,
  measles: /^(measles|rubella)/i,
  'diphtheria-and-tetanus': /^(diphtheria|tetanus)/i,
  'yellow-fever': /^yellow fever/i,
};
/** The other way round: the page with the figures on the disease of a notice. */
export function pageOf(disease: string): { slug: string; name: string } | undefined {
  const slug = Object.keys(NOTICES).find((s) => NOTICES[s].test(disease));
  return topics.find((t) => t.slug === slug);
}
/** `wider`: the day of a newer notice on the same disease that names no African country in its title, and only mentions some. */
export function noticesFor(slug: string): { disease: string; events: OutbreakEvent[]; named: string; recent: boolean; wider?: string } | null {
  const re = NOTICES[slug];
  const events = re ? outbreakEvents().filter((e) => re.test(e.disease)) : [];
  if (!events.length) return null;
  const e = events[0];
  const at = [...new Set([...e.countries, ...(e.latest.named ?? [])])];
  const named = at.length > 3 ? `${at.length} African countries` : list(at.map((iso) => theName(place(iso).name)));
  const wider = signals.wider.find((w) => re!.test(w.disease) && w.date > e.latest.date)?.date;
  return { disease: e.disease, events, named, ...(wider && { wider }), recent: (new Date(signals.fetchedAt).getTime() - new Date(e.latest.date).getTime()) / 86_400_000 <= 120 };
}
