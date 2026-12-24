/**
 * Where every country stands on every measure: its figure, WHO's range, the African median,
 * the verdict and the place. Worked out once for each build and shared by the profiles, the
 * printed briefs, the plain sentences and the neighbours' strip, so that they cannot disagree.
 * The rules are in judge.ts and places.ts; this file puts the figures in.
 */
import { gaps, indicators, indicatorList, latestMap, isCount, notRated, comparable, seriesOf, median, countries, byIso, type Indicator } from './data';
import { figureOf } from './targets';
import { verdict, type Good, type Verdict } from './judge.ts';
import { sharedPlaces, shareOf, byRank, changeOver, figureText, ordering, verdictWord, verdictTone, type Change, type Place, type Tone } from './places.ts';
import { limitOf } from './atmost.ts';
import { NOT_COMPARED } from './conditions.ts';
import { levelOf } from './levels.ts';
import { apartShort, cautionFor, projectedFrom, smokingOnly, standsApart } from './projected.ts';
import { seedOf } from './stats.ts';
import { gapOf, type Gap } from './secondview.ts';

/** Which end of a measure is the healthy one. HIV prevalence and health spending have none. */
export const goodOf = (ind: Indicator): Good => (notRated.has(ind.key) ? 'neutral' : ind.dir === 'better' ? 'high' : 'low');
/**
 * Counts of cases, deaths and people are never compared with the median or ranked: large countries have more of everything.
 * Nor are suicide and hepatitis B in children, for the reasons in conditions.ts.
 */
export const isRated = (key: string): boolean => !isCount(key) && !notRated.has(key) && !NOT_COMPARED[key];

interface Measure { median: number; n: number; newest: number; places: Map<string, Place> }
const measures = new Map<string, Measure>();
/** The median and everyone's place for one measure, on each country's latest figure that is at most three years older than the newest. */
export function measureOf(key: string): Measure {
  let m = measures.get(key);
  if (!m) {
    const { year, values } = latestMap(key);
    const list = Object.entries(values);
    m = { median: median(list.map(([, v]) => v.value)), n: list.length, newest: year, places: new Map() };
    if (isRated(key)) {
      const by = ordering(list.map(([, v]) => v.value));
      const end = (v?: number) => (v == null ? undefined : by(v));
      const items = list.map(([id, v]) => { const f = figureOf(key, id, v.year)!; return { id, value: by(f.value), lo: end(f.lo), hi: end(f.hi) }; });
      m.places = sharedPlaces(items, goodOf(indicators[key]) === 'high' ? 'high' : 'low', levelOf(key), seedOf(key));
      // "Under 0.1" shares its place with every other figure that low. A range of places beside it would claim to know more.
      for (const [id, v] of list) if (limitOf(v.value)) { const p = m.places.get(id)!; delete p.lo; delete p.hi; }
    }
    measures.set(key, m);
  }
  return m;
}

export interface Standing {
  key: string;
  ind: Indicator;
  mine: { value: number; year: number; lo?: number; hi?: number } | null;
  /** The figure as it is printed: "44", "under 0.1". */
  text: string;
  /** The African median, and as it is printed. Empty for a count. */
  median: number;
  medianText: string;
  /** How many countries are in the median and the ranking. */
  n: number;
  count: boolean;
  /** More than three years older than the newest figure for this measure: shown in grey, never compared. */
  old: boolean;
  /** The year of the country's last survey, when WHO calls this figure a projection from it. */
  survey: number | null;
  /**
   * Why this figure is not put in an order, in the words of the small print, or ''. "Smoking only": WHO counts no other
   * tobacco here, so the full figure could be higher, and it is not called better. "WHO asks for caution": WHO says so
   * beside the figure itself, and it is compared with nothing. "Not adjusted for age": true of the whole measure.
   */
  apart: string;
  /** The World Bank's figure for the same year, where it is far from WHO's. */
  other: Gap | null;
  verdict: Verdict | null;
  /** "Better", "Worse", "Too close to call", "About the same", or '' when it is not compared. */
  word: string;
  tone: Tone | null;
  place: Place | null;
}
const standings = new Map<string, Standing>();
export function standingOf(key: string, iso: string): Standing {
  const id = `${key}|${iso}`;
  let s = standings.get(id);
  if (!s) {
    const ind = indicators[key];
    const m = measureOf(key);
    const mine = figureOf(key, iso) ?? null;
    const count = isCount(key);
    const old = mine != null && !latestMap(key).values[iso];
    const all = mine && !count && !old && !NOT_COMPARED[key] && !cautionFor(ind, iso) ? verdict(mine, m.median, goodOf(ind)) : null;
    const v = smokingOnly(ind, iso) && all?.is !== 'worse' ? null : all;
    s = {
      key, ind, mine, count, old, apart: mine ? apartShort(ind, iso) || (old ? '' : NOT_COMPARED[key] ?? '') : '', other: gapOf(gaps, key, iso, mine), survey: mine && projectedFrom(ind, iso, mine.year), n: m.n, median: m.median, verdict: v?.is === 'unrated' ? null : v,
      text: figureText(mine?.value, ind.decimals), medianText: count ? '' : figureText(m.median, ind.decimals),
      word: verdictWord(v), tone: verdictTone(v), place: (!standsApart(ind, iso) && m.places.get(iso)) || null,
    };
    standings.set(id, s);
  }
  return s;
}
/** One country on all measures, in the order of the catalogue. */
export const allStandings = (iso: string): Standing[] => indicatorList.map((i) => standingOf(i.key, iso));

/** How many measures fall on each side of the African median, for the line at the top of a profile. */
export interface Tally { better: number; worse: number; close: number; same: number; compared: number; all: number }
export function tallyOf(iso: string): Tally {
  const all = allStandings(iso);
  const n = (word: string) => all.filter((s) => s.word === word).length;
  const [better, worse, close, same] = ['Better', 'Worse', 'Too close to call', 'About the same'].map(n);
  return { better, worse, close, same, compared: better + worse + close + same, all: all.length };
}

export interface TenYears { change: Change; from: number; to: number }
/**
 * The latest figure against the newest one that is at least ten years older, when both were made
 * the same way. Null when no figure is that old, when the older one is more than 13 years back,
 * or for a measure that is never called better or worse. Null also where WHO asks for caution with the figures.
 */
export function tenYears(key: string, iso: string): TenYears | null {
  if (!isRated(key) || cautionFor(indicators[key], iso)) return null;
  const s = seriesOf(key, iso);
  const end = s.at(-1);
  const start = end && s.findLast(([y]) => y <= end[0] - 10);
  if (!end || !start || end[0] - start[0] > 13 || !comparable(key, start[0], end[0]) || standingOf(key, iso).old) return null;
  const good = goodOf(indicators[key]) as 'low' | 'high';
  return { change: changeOver(figureOf(key, iso, start[0])!, figureOf(key, iso, end[0])!, good, levelOf(key), seedOf(`${key}|${iso}`)), from: start[0], to: end[0] };
}

/**
 * The measures that sum a country up: the ones on the printed brief. `alike` groups measures that
 * say nearly the same thing, so that three vaccines cannot fill all three lines of a short list.
 */
export const HEADLINE: { key: string; alike?: string }[] = [
  { key: 'life_expectancy' }, { key: 'under5_mortality', alike: 'young' }, { key: 'maternal_mortality' }, { key: 'uhc_index' },
  { key: 'malaria_incidence' }, { key: 'tb_incidence' }, { key: 'hiv_incidence' }, { key: 'art_coverage' },
  { key: 'mcv1', alike: 'vaccine' }, { key: 'mcv2', alike: 'vaccine' }, { key: 'dtp3', alike: 'vaccine' },
  { key: 'ncd_premature' }, { key: 'hypertension' }, { key: 'diabetes' }, { key: 'obesity' }, { key: 'tobacco' }, { key: 'road_deaths' },
  { key: 'neonatal_mortality', alike: 'young' }, { key: 'stunting' }, { key: 'anaemia_women' },
  { key: 'water_basic' }, { key: 'sanitation_basic' }, { key: 'doctors', alike: 'staff' }, { key: 'nurses', alike: 'staff' }, { key: 'out_of_pocket' },
];
/**
 * The headline measures on which a country ranks best and lowest. Only measures where it is clearly
 * better, or clearly worse, than the middle African country, so a place that is mostly chance is
 * never listed. Chosen by the share of countries ahead of it, which lets a measure with 44 countries
 * stand beside one with 54. Told with the best, or the lowest, number first.
 */
export function extremesOf(iso: string, n = 3): { best: Standing[]; lowest: Standing[] } {
  const all = HEADLINE.map((h) => ({ ...h, s: standingOf(h.key, iso) })).filter((h) => h.s.place);
  const pick = (tone: Tone, way: 1 | -1) => {
    const used = new Set<string>();
    return all.filter((h) => h.s.tone === tone).sort((a, b) => way * (shareOf(a.s.place!) - shareOf(b.s.place!)))
      .filter((h) => !h.alike || (!used.has(h.alike) && used.add(h.alike))).slice(0, n).map((h) => h.s)
      .sort((a, b) => way * byRank(a.place!, b.place!));
  };
  return { best: pick('good', 1), lowest: pick('bad', -1) };
}

/** The second measles dose does not seem to be offered yet: WHO gives 0% in every year. Its last place then says nothing about how well the vaccine reaches children. */
export const noSecondDose = (key: string, iso: string): boolean => key === 'mcv2' && seriesOf(key, iso).length > 0 && seriesOf(key, iso).every(([, v]) => v === 0);

export const isoList = countries.map((c) => c.iso3);
export const nameOf = (iso: string): string => byIso.get(iso)?.name ?? iso;
