/**
 * Plain-language readings of the data: sentences a reader can repeat, and
 * "out of every 100" pictures. Every statement is computed from the same
 * snapshots as the charts, so the words can never drift from the numbers.
 */
import { byIso, indicators, latest, demo, noticesOf } from './data';
import { fmtDate, theName, capital } from './format';
import { standingOf, extremesOf, HEADLINE } from './standing';
import { placeText } from './places.ts';
import { limitOf } from './atmost.ts';
import { PROJECTION, projectedAside, projectedFrom } from './projected.ts';
import { called, listed, sayNotices, spoken } from './spoken.ts';

export { ordinal } from './places.ts';
const n0 = (v: number, d = 0) => new Intl.NumberFormat('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
export const bigNumber = (v: number) => (v >= 1e9 ? `${n0(v / 1e9, 2)} billion` : v >= 1e6 ? `${n0(v / 1e6, 1)} million` : v >= 1e4 ? n0(Math.round(v / 1e3) * 1e3) : n0(v));

/** A share as people say it: "about 1 in 12", "about 4 in 10". `p` is a proportion from 0 to 1. */
export function oneIn(p: number): string {
  if (!(p > 0)) return 'almost none';
  if (p >= 0.95) return 'almost all';
  if (p >= 0.15) return `about ${Math.min(9, Math.max(2, Math.round(p * 10)))} in 10`;
  const n = Math.round(1 / p);
  return n > 10000 ? 'fewer than 1 in 10,000' : `about 1 in ${n0(n)}`;
}

/** Tiles for the "out of every 100" picture. Each names its own group of 100. */
const HUNDRED: { key: string; src?: 'demo'; of: string; text: string; tone: 'worse' | 'better' | 'neutral' }[] = [
  { key: 'under15', src: 'demo', of: 'people', text: 'are under 15', tone: 'neutral' },
  { key: 'urban', src: 'demo', of: 'people', text: 'live in towns and cities', tone: 'neutral' },
  { key: 'water_basic', of: 'people', text: 'have basic drinking water', tone: 'better' },
  { key: 'sanitation_basic', of: 'people', text: 'have basic sanitation', tone: 'better' },
  { key: 'mcv1', of: 'one-year-olds', text: 'have had a measles vaccine', tone: 'better' },
  { key: 'stunting', of: 'children under 5', text: 'are too short for their age', tone: 'worse' },
  { key: 'hiv_prevalence', of: 'adults aged 15 to 49', text: 'are living with HIV', tone: 'worse' },
  { key: 'art_coverage', of: 'people living with HIV', text: 'are on treatment', tone: 'better' },
  { key: 'hypertension', of: 'adults aged 30 to 79', text: 'have high blood pressure, adjusted for age', tone: 'worse' },
  { key: 'hypertension_controlled', of: 'adults with high blood pressure', text: 'have it under control, adjusted for age', tone: 'better' },
  { key: 'diabetes', of: 'adults', text: 'have diabetes, adjusted for age', tone: 'worse' },
  { key: 'tobacco', of: 'people aged 15 and over', text: 'use tobacco, adjusted for age', tone: 'worse' },
];
export interface Hundred { key: string; n: number; exact: number; of: string; text: string; tone: string; year: number; projected?: string }
export function hundreds(iso: string): Hundred[] {
  return HUNDRED.flatMap((h) => {
    const v = h.src === 'demo' ? demo(h.key, iso) : latest(h.key, iso);
    if (!v || v.value < 0 || v.value > 100) return [];
    // "Over 98%": the picture shows 98, and the words say that it may be more.
    return [{ key: h.key, n: Math.round(v.value), exact: v.value, of: h.of, text: limitOf(h.key, v.value) === 'over' ? `${h.text}, or more` : h.text, tone: h.tone, year: v.year, projected: !h.src && projectedFrom(indicators[h.key], iso, v.year) ? PROJECTION : undefined }];
  });
}

/** Who lives in a country and how long: its people, life expectancy, and the chances of dying young. */
export function peopleStory(iso: string): string[] {
  const c = byIso.get(iso)!;
  const who = capital(theName(c.name));
  const out: string[] = [];
  const pop = demo('population', iso);
  const u15 = demo('under15', iso);
  const o65 = demo('over65', iso);
  if (pop) {
    let s = `${who} is home to about ${bigNumber(pop.value)} people.`;
    if (u15 && o65) s += ` ${Math.round(u15.value)} in every 100 are under 15, and ${o65.value < 1.5 ? 'about 1 in 100 is' : `about ${Math.round(o65.value)} in 100 are`} 65 or older.`;
    out.push(s);
  }
  const le = standingOf('life_expectancy', iso);
  if (le.mine) {
    const [mine, mid] = [Math.round(le.mine.value), Math.round(le.median)];
    // Worked out from the figures as they are printed (67.6 and 65.3), not from the two whole numbers.
    const apart = Number(le.text) - Number(le.medianText), gap = Math.round(Math.abs(apart));
    const beside = le.tone === 'same' ? (mine === mid ? `The middle African country is also at ${mid}.` : `The middle African country is at ${mid}. ${le.word === 'Too close to call' ? 'WHO’s range is too wide to say which is higher.' : 'That is about the same.'}`)
      : `That is ${gap ? `about ${gap} ${gap === 1 ? 'year' : 'years'}` : 'slightly'} ${apart > 0 ? 'more' : 'less'} than in the middle African country.`;
    out.push(`A baby born in ${le.mine.year} could expect to live about ${mine} years at the death rates of that year. ${beside}`);
  }
  const u5 = latest('under5_mortality', iso);
  if (u5) out.push(`About 1 child in ${n0(Math.round(1000 / u5.value))} dies before the age of five.`);
  const ncd = latest('ncd_premature', iso);
  if (ncd) out.push(`At ${ncd.year} death rates, about ${Math.round(ncd.value)} of every 100 people aged 30 will die before 70 from heart disease, cancer, diabetes or lung disease.`);
  return out;
}

/** A short reading of one country, as sentences: its people, where it ranks best and lowest, and its outbreak notices. */
export function countryStory(iso: string): string[] {
  const c = byIso.get(iso)!;
  const who = capital(theName(c.name));
  const out = peopleStory(iso);
  const { best, lowest } = extremesOf(iso, 2);
  // One sentence for each measure, because a place can carry a range and the number of countries that share it.
  const named = (x: (typeof best)[number]) => `${spoken(x.key)}${projectedAside(x.survey)}`;
  const say = (xs: typeof best) => `${named(xs[0])}: ${placeText(xs[0].place!)}.${xs.slice(1).map((x) => ` On ${named(x)} it is ${placeText(x.place!)}.`).join('')}`;
  if (best.length + lowest.length) {
    // The table further down has every measure, and there a country can stand still higher or lower.
    const lines = [`Among our ${HEADLINE.length} main measures, ${theName(c.name)} ranks ${best.length ? 'best' : 'lowest'} on ${say(best.length ? best : lowest)}`];
    if (best.length && lowest.length) lines.push(`It ranks lowest on ${say(lowest)}`);
    lines.push('First place goes to the healthiest figure.');
    out.push(lines.join(' '));
  }
  // One entry for each disease, with the last day a notice named this country for it.
  const { own, regional } = noticesOf(iso);
  const ev = own.filter((e, i, all) => all.findIndex((x) => x.disease === e.disease) === i).slice(0, 3);
  if (ev.length) out.push(sayNotices(theName(c.name), ev));
  // Regional notices name countries in the text, not the title. Say so, unless a newer notice of its own covers the same disease.
  const reg = regional.filter((r) => !ev.some((e) => e.disease === r.disease && e.latest.date >= r.latest.date)).slice(0, 2);
  if (reg.length) out.push(`${who} is ${ev.length ? 'also ' : ''}named in ${reg.length === 1 ? 'a WHO notice' : 'WHO notices'} about the African Region on ${listed(reg.map((r) => `${called(r.disease)} (${fmtDate(r.latest.date)})`))}.`);
  return out;
}
