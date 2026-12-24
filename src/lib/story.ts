/**
 * Plain-language readings of the data: sentences a reader can repeat, and
 * "out of every 100" pictures. Every statement is computed from the same
 * snapshots as the charts, so the words can never drift from the numbers.
 */
import { byIso, indicators, isCount, latest, latestMap, median, demo, notRated, noticesOf, rangeOf } from './data';
import { fmtDate, theName, capital, inSentence } from './format';
import { titleNamed } from './yours';
import { limitOf } from './atmost.ts';
import { verdict } from './judge';
import { nameInText } from './measures';

const n0 = (v: number, d = 0) => new Intl.NumberFormat('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
export const bigNumber = (v: number) => (v >= 1e9 ? `${n0(v / 1e9, 2)} billion` : v >= 1e6 ? `${n0(v / 1e6, 1)} million` : n0(v));
export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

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
export interface Hundred { key: string; n: number; exact: number; of: string; text: string; tone: string; year: number }
export function hundreds(iso: string): Hundred[] {
  return HUNDRED.flatMap((h) => {
    const v = h.src === 'demo' ? demo(h.key, iso) : latest(h.key, iso);
    if (!v || v.value < 0 || v.value > 100) return [];
    return [{ key: h.key, n: Math.round(v.value), exact: v.value, of: h.of, text: h.text, tone: h.tone, year: v.year }];
  });
}

/**
 * One country's newest figure beside the African median, by the rule of judge.ts. The table of the atlas and the sentences
 * below both ask here, so they never say two different things about one figure.
 */
export function against(key: string, iso: string) {
  const ind = indicators[key];
  const v = latest(key, iso);
  if (!ind || !v) return null;
  const { values } = latestMap(key);
  // Where WHO writes only a limit, such as "0.1 or less", the ends of the range are limits too.
  const published = rangeOf(key, iso, v.year);
  const range = published && !limitOf(key, published.lo) && !limitOf(key, published.hi) ? published : null;
  const middle = median(Object.values(values).map((x) => x.value));
  // A figure more than three years older than the newest is shown, but not compared.
  const is = !values[iso] || isCount(key) ? null : verdict({ value: v.value, lo: range?.lo, hi: range?.hi }, middle, notRated.has(key) ? 'neutral' : ind.dir === 'better' ? 'high' : 'low');
  return { ind, v, values, range, middle, is };
}
/**
 * Where a country stands in Africa on one measure. Place 1 is the best, and countries with the same figure share a place, as in the
 * explorer. No place where WHO gives only a limit, and none where the table says that the country is too close to the middle to call.
 */
function standing(key: string, iso: string) {
  const a = against(key, iso);
  if (!a || limitOf(key, a.v.value) || (a.is?.is !== 'better' && a.is?.is !== 'worse')) return null;
  const all = Object.values(a.values).map((x) => x.value);
  const ahead = all.filter((x) => (a.ind.dir === 'better' ? x > a.v.value : x < a.v.value)).length;
  const same = all.filter((x) => x === a.v.value).length;
  // With several countries on one figure, all of them have to fit into the quarter.
  return { key, label: nameInText(a.ind).replace(/ \(.*?\)/g, ''), rank: ahead + 1, of: all.length, place: `${same > 1 ? 'joint ' : ''}${ordinal(ahead + 1)} of ${all.length}`, best: a.is.is === 'better' && ahead + same <= all.length / 4, worst: a.is.is === 'worse' && ahead + 1 >= all.length * 0.75 };
}
const RANKED = ['malaria_incidence', 'tb_incidence', 'hiv_incidence', 'art_coverage', 'mcv1', 'dtp3', 'ncd_premature', 'diabetes', 'hypertension', 'hypertension_controlled', 'obesity', 'tobacco', 'maternal_mortality', 'under5_mortality', 'neonatal_mortality', 'stunting', 'uhc_index', 'doctors', 'water_basic', 'sanitation_basic'];
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** A short reading of one country, as sentences. */
export function countryStory(iso: string): string[] {
  const c = byIso.get(iso)!;
  const out: string[] = [];
  const pop = demo('population', iso);
  const u15 = demo('under15', iso);
  const o65 = demo('over65', iso);
  if (pop) {
    let s = `${c.name} is home to ${bigNumber(pop.value)} people.`;
    if (u15 && o65) s += ` ${Math.round(u15.value)} in every 100 are under 15, and ${o65.value < 1.5 ? 'about 1' : Math.round(o65.value)} in 100 ${o65.value < 1.5 ? 'is' : 'are'} 65 or older.`;
    out.push(s);
  }
  const le = latest('life_expectancy', iso);
  if (le) {
    const med = median(Object.values(latestMap('life_expectancy').values).map((v) => v.value));
    const gap = le.value - med;
    out.push(`A baby born today can expect to live about ${Math.round(le.value)} years, ${Math.abs(gap) < 1 ? 'close to' : `${n0(Math.abs(gap), 0)} ${Math.round(Math.abs(gap)) === 1 ? 'year' : 'years'} ${gap > 0 ? 'more than' : 'less than'}`} the African median.`);
  }
  const u5 = latest('under5_mortality', iso);
  const ncd = latest('ncd_premature', iso);
  if (u5) {
    const p = u5.value / 1000;
    out.push(p >= 0.095 ? `About ${Math.round(p * 10)} in 10 children die before turning five.` : `About 1 child in ${Math.round(1 / p)} dies before turning five.`);
  }
  if (ncd) out.push(`Of every 100 adults aged 30, about ${Math.round(ncd.value)} will die before 70 from heart disease, cancer, diabetes or lung disease if today’s death rates continue.`);
  const ranks = RANKED.map((k) => standing(k, iso)).filter(Boolean) as NonNullable<ReturnType<typeof standing>>[];
  const strong = ranks.filter((r) => r.best).sort((a, b) => a.rank / a.of - b.rank / b.of).slice(0, 3);
  const weak = ranks.filter((r) => r.worst).sort((a, b) => b.rank / b.of - a.rank / a.of).slice(0, 3);
  if (strong.length) out.push(`It is among the best-placed quarter of African countries on ${list(strong.map((r) => `${r.label} (${r.place})`))}.`);
  // A country without a first sentence still has to hear a quarter of what.
  if (weak.length) out.push(`It is among the worst-placed quarter${strong.length ? '' : ' of African countries'} on ${list(weak.map((r) => `${r.label} (${r.place})`))}.`);
  // One entry for each disease, with the last day a notice named this country for it.
  const { own, regional } = noticesOf(iso);
  const ev = own.filter((e, i, all) => all.findIndex((x) => x.disease === e.disease) === i).slice(0, 3);
  if (ev.length) out.push(`In the last two years, WHO has published outbreak notices about ${theName(c.name)}: ${list(ev.map(titleNamed))}.`);
  // Regional notices name countries in the text, not the title. Say so, unless a newer notice of its own covers the same disease.
  const reg = regional.filter((r) => !ev.some((e) => e.disease === r.disease && e.latest.date >= r.latest.date)).slice(0, 2);
  if (reg.length) out.push(`${ev.length ? 'It is also' : `${capital(theName(c.name))} is`} named in WHO’s ${reg.length === 1 ? 'notice' : 'notices'} about the African Region on ${list(reg.map((r) => `${inSentence(r.disease)} (${fmtDate(r.latest.date)})`))}.`);
  return out;
}
