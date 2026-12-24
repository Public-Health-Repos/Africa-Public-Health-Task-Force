/**
 * Site search. It reads an ordinary question ("malaria zambia", "TB", "paludisme au Mali", "csv") and gives figures
 * first when it can, then the pages that fit best. It never answers with a figure for something else: a related
 * word leads to a page, not to a number.
 *
 * No data in here. The index is built by src/lib/findindex.ts; tests/find.test.mjs asks it about 150 questions.
 */
import { ageUnit } from './adjusted.ts';
import { limitOf, limitText } from './atmost.ts';
import { fmtDate, fmtNum, inSentence, listed, theName } from './format.ts';
import { mayslip, norm, slips } from './match.ts';
import { CAUTION_SHORT, projectedShort, SMOKING_SHORT } from './projected.ts';
import { enough } from './say.ts';
import type { FindIndex, FindMeasure } from './findindex.ts';

export interface Hit { title: string; kind: string; href: string; note?: string; /** A figure that answers the question. */ figure?: string }
export interface Found { hits: Hit[]; total: number; says: string }

/** A text as plain words: small letters, no accents, no "the" stuck to Arabic words. */
export const wordsOf = (s: string): string[] =>
  norm(s).replace(/[\u064b-\u065f\u0670]/g, '').replace(/\u0629/g, '\u0647').replace(/\u0649/g, '\u064a')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).map((w) => (/^\u0627\u0644.{3,}/.test(w) ? w.slice(2) : w));
const WHOLE = new Set(['aids', 'rabies', 'news', 'sars', 'mers']);
/** "vaccines" and "vaccine" are the same word here. */
const stem = (w: string): string => (w.length > 3 && !WHOLE.has(w) && /[a-z]s$/.test(w) ? w.replace(/ies$/, 'y').replace(/([^su])s$/, '$1') : w);

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const set = (s: string) => new Set(s.split(' '));
/** Words that say nothing about what is asked. */
const STOP = set('a an the of in on at for to and or by with from is are was were be been do does did has have had what which how why when where who whom many much can could should would will i me my we us our you your it its this that these those there near about please find show give tell get see look any some all than as into per vs versus between de la le les du des en au aux et da do dos das em no na e o os ya wa kwa katika africa african afrique du dus due par pour dans sur un une por para com nos nas ao aos um uma combien quel quelle quantos quantas qual');
/** Words that help to choose, but whose absence should not hide a result. */
const SOFT = set('rate rates level levels number numbers total totals percentage percent proportion share statistics statistic stats figure figures data trend trends history over time year years now today current currently country countries people person persons problem problems situation info information disease diseases illness case cases new death deaths dying die dead died killed kill mortality prevalence incidence coverage affected infected patients latest recent province region district county 2030 مرض deces mort morts mortalite morte mortes mortalidade obito obitos cas caso casos taux taxa nombre numero chiffres donnees dados pays paises');
const FILES = set('csv excel xlsx json download downloads dataset datasets file files spreadsheet');
const REGIONS: [RegExp, string][] = [[/\bwest(ern)? africa\b/, 'West'], [/\beast(ern)? africa\b/, 'East'], [/\bnorth(ern)? africa\b/, 'North'], [/\b(central|middle) africa\b/, 'Central'], [/\bsouthern africa\b/, 'Southern']];
/** Short names that are also common words: they count as a country only in capitals or on their own. */
const SHORT: Record<string, string> = { car: 'CAF', rsa: 'ZAF' };
const RANK: Record<string, number> = { Country: 5, Disease: 4, Page: 3, 'WHO notice': 3.5, Measure: 2.5, Model: 2, 'Word explained': 1.5, Software: 1.5, Method: 0.4, Member: 0.2, 'Open seat': 0 };

const ITS_PAGE = 'Its figures beside the middle African country';
interface Entry extends Hit { t: string[]; a: string[]; x: string[]; phrase: string; key?: string; topic?: string; /** An area: the country it is in. */ country?: number; /** A country itself. */ self?: number; /** Added to its place in the list. */ more?: number }
export interface Finder { index: FindIndex; entries: Entry[]; phrases: Map<string, number[]>; /** Only the names, without cities. */ names: Map<string, number[]>; vocabulary: Map<string, number>; order: Map<string, number>; topicOf: Map<string, { strong: string[]; name: string[] }> }

export function prepare(index: FindIndex): Finder {
  const entries: Entry[] = [];
  const add = (e: Hit & Partial<Entry>, also = '', text = '') => {
    const t = wordsOf(e.title).map(stem), a = wordsOf(also).map(stem);
    entries.push({ ...e, t, a, x: text ? [...new Set(wordsOf(text).map(stem))] : [], phrase: ` ${wordsOf(e.title).join(' ')} | ${e.kind === 'WHO notice' ? '' : wordsOf(also).join(' ')} ` });
  };
  const topicOf: Finder['topicOf'] = new Map(), order: Finder['order'] = new Map();
  for (const [slug, name, words, keys] of index.topics) {
    const [same] = words.split('|');
    add({ title: name, kind: 'Disease', href: `/watch/diseases/${slug}/`, topic: slug }, words.replace('|', ' '));
    keys.forEach((k, i) => { if (!topicOf.has(k)) { topicOf.set(k, { strong: wordsOf(same).map(stem), name: wordsOf(name).map(stem) }); order.set(k, i); } });
  }
  for (const [title, kind, href, also = '', text = ''] of index.rows) add({ title, kind, href, ...(kind === 'Word explained' && { note: (/^.*?[.:;](?=\s)/s.exec(text)?.[0] ?? text).replace(/[:;]$/, '.') }), ...(kind === 'Page' && { note: text }) }, also, text);
  for (const m of index.measures) if (!m.page) add({ title: m.label, kind: 'Measure', href: `/watch/explorer/?i=${m.key}`, note: unitOf(m), key: m.key }, m.words);
  const name = new Map(index.countries.map((c) => [c[0], c[2]]));
  // Outbreaks that WHO wrote about in the last four months stand above old ones.
  const newest = index.events.map((e) => e[1]).sort().at(-1) ?? '';
  for (const [disease, latest, isos, n, scope, id, total] of index.events) {
    const places = isos.map((i) => name.get(i)!).filter(Boolean);
    const who = scope === 'region' ? `The African Region${places.length ? `, naming ${places.length === 1 ? theName(places[0]) : `${places.length} countries`}` : ''}` : scope === 'world' ? 'Several parts of the world' : listed(places);
    add({ title: disease, kind: 'WHO notice', href: `/watch/signals/#${id}`, note: `${who}. ${total ? `${fmtNum(total[0])} confirmed cases and ${fmtNum(total[1])} deaths by ${fmtDate(total[2])}. ` : ''}${n === 1 ? 'One notice' : `${n} notices`}, latest ${fmtDate(latest)}`, more: Date.parse(newest) - Date.parse(latest) <= 120 * 86_400_000 ? 1 : -6 }, `outbreak outbreaks${total ? ' cases deaths count counted' : ''}`);
  }
  index.areas.forEach(([usual, list], i) => list.forEach(([title, alt = '', id, type]) => add({ title, kind: `${type || usual}, ${index.countries[i][2]}`, href: `/watch/countries/?c=${index.countries[i][1]}&a=${id || slug(title)}`, country: i }, alt)));

  const phrases = new Map<string, number[]>(), names = new Map<string, number[]>();
  const put = (p: string, i: number, to = phrases) => { const k = wordsOf(p).join(' '); if (k && !to.get(k)?.includes(i)) to.set(k, [...(to.get(k) ?? []), i]); };
  index.countries.forEach(([, slug, n, also, city], i) => {
    [n, ...also].forEach((p) => { put(p, i); put(p, i, names); });
    put(city, i);
    add({ title: n, kind: 'Country', href: `/watch/countries/${slug}/`, note: ITS_PAGE, self: i }, [...also, city].join(' '));
  });
  const congo = index.countries.findIndex((c) => c[0] === 'COD');
  if (congo >= 0) put('Congo', congo);

  // Every word that can be meant, for finding the right one behind a small typing mistake. Diseases and countries first.
  const vocabulary = new Map<string, number>();
  const learn = (w: string, r: number) => { if (w.length > 3 && !(vocabulary.get(w)! >= r)) vocabulary.set(w, r); };
  for (const p of phrases.keys()) p.split(' ').forEach((w) => learn(w, 3));
  for (const e of entries) { const r = e.topic || e.key ? 3 : e.country == null ? 2 : 1; [...wordsOf(e.title), ...e.a].forEach((w) => learn(w, r)); }
  return { index, entries, phrases, names, vocabulary, order, topicOf };
}

const unitOf = (m: FindMeasure): string => ageUnit(m.key, m.unit).replace('index, 0 to 100', 'on a scale from 0 to 100');
const num = (v: number, m: FindMeasure, d = enough(v, m.decimals)): string => (m.key === 'population' && v >= 1e6 ? `${fmtNum(v / 1e6, 1)} million` : v > 0 && v < 1 && !d ? (v < 0.005 ? '<0.01' : `${Number(v.toFixed(2))}`) : v > 0 && Number(v.toFixed(d)) === 0 ? `<${fmtNum(10 ** -d, d)}` : fmtNum(v, d));

/** One figure as a search result. */
function answer(f: Finder, m: FindMeasure, c: number, year?: number, yours = false): Hit {
  const [iso, slug, name] = f.index.countries[c];
  const x = m.v[c], title = `${m.label}, ${name}`, kind = yours ? 'Your country' : 'Figure';
  // The explorer opens at the newest year that most countries have. The figure shown here can be from a later one.
  const at = year ?? (x == null ? undefined : typeof x === 'number' ? m.year : x[1]);
  const href = m.page ? `/watch/countries/?c=${slug}` : `/watch/explorer/?i=${m.key}&c=${iso}${at ? `&y=${at}` : ''}`;
  if (year && year < m.year) return { title: `${title}, ${year}`, kind: 'Chart', href, note: `The figure for ${year}, on a map and a line since 2000` };
  if (x == null) return { title, kind, href, figure: 'No figure', note: `Our source gives no recent one for ${theName(name)}` };
  const v = typeof x === 'number' ? x : x[0], y = typeof x === 'number' ? m.year : x[1], pc = m.unit.startsWith('%');
  const r = m.r?.[c], unit = pc ? unitOf(m).slice(1).trim() : unitOf(m);
  // Some figures are only a limit: WHO writes "<100", and that is not 100.
  const said = limitOf(v) ? limitText(v, pc ? '%' : '') : `${num(v, m)}${pc ? '%' : ''}`;
  const edge = (b: number, sign = '') => (limitOf(b) ? limitText(b, sign) : `${num(b, m)}${sign}`);
  return {
    title, kind, href, figure: said,
    note: [`${unit}, ${y}${m.from?.[c] ? ` (${projectedShort(m.from[c])})` : ''}`, r && r[1] > r[0] ? `WHO’s range ${edge(r[0])} to ${edge(r[1], pc ? '%' : '')}` : '', m.bank?.[c] != null ? `World Bank: ${num(m.bank[c], m)}${pc ? '%' : ''}` : '', m.page ? '' : m.smoking?.includes(c) ? `${SMOKING_SHORT}, not compared` : m.caution?.includes(c) ? `${CAUTION_SHORT}, not compared` : `middle African country ${num(m.mid, m)}${pc ? '%' : ''}`].filter(Boolean).join(' · '),
  };
}

interface Token { w: string; s: string; soft: boolean }
const token = (w: string): Token => ({ w, s: stem(w), soft: SOFT.has(w) });
/** How well one typed word fits a list of words: the whole word, its beginning, or not at all. */
const fit = (k: Token, list: string[], whole: number, start: number): number => {
  let best = 0;
  for (const w of list) { if (w === k.s || w === k.w) return whole; if (!best && w.startsWith(k.w)) best = start; }
  return best;
};
const score = (e: Entry, k: Token): number => Math.max(fit(k, e.t, 10, 6), fit(k, e.a, 8, 4.5), e.x.length && k.w.length > 2 ? fit(k, e.x, 2, k.w.length > 3 ? 1 : 0) : 0);

/** Words that ask about deaths. Then only a measure that counts deaths may answer, and only for the cause that was asked. */
const DEATH = set('death dying die died dead kill killed mortality fatality deces mort morts mortalite morte mortes mortalidade obito obitos');
const countsDeaths = (m: FindMeasure): boolean => /\b(deaths?|dying|mortality)\b/i.test(`${m.label} ${m.unit}`);

/** Words in a measure's name that do not say what it is about: what stands in brackets, and "at birth". */
const ASIDE = /\(.*?\)|\bat birth\b/g;

/** Three or more typed words that stand in the same order among a measure's other words: "how many people live" asks for Population, not for "how long people live". */
const sameRun = (typed: string[], words: string): number => {
  const said = ` ${wordsOf(words).join(' ')} `;
  for (let n = Math.min(6, typed.length); n > 2; n--) for (let i = 0; i + n <= typed.length; i++) if (said.includes(` ${typed.slice(i, i + n).join(' ')} `)) return n;
  return 0;
};

/** The measures a few words can mean, best first. Only words for the measure itself or for its disease count. */
function measuresFor(f: Finder, tokens: Token[], typed: string[] = []): FindMeasure[] {
  const hard = tokens.some((k) => !k.soft), deaths = tokens.some((k) => DEATH.has(k.s) || DEATH.has(k.w));
  // "How many people die in Kenya?" No measure here counts every death, so the answer is a page and not a number.
  if (deaths && !hard) return [];
  const out: [number, FindMeasure][] = [];
  for (const m of f.index.measures) {
    if (deaths && !countsDeaths(m)) continue;
    // "Tuberculosis deaths (HIV-negative)" is not about HIV, and "births" does not ask for life expectancy at birth.
    const t = wordsOf(m.label.replace(ASIDE, ' ')).map(stem), aside = wordsOf((m.label.match(ASIDE) ?? []).join(' ')).map(stem);
    const a = wordsOf(m.words).map(stem), topic = f.topicOf.get(m.key);
    let sum = 0, ok = true;
    for (const k of tokens) {
      const s = Math.max(fit(k, t, 10, 6), deaths ? 0 : fit(k, aside, 5, 3), fit(k, a, 8, 4.5), topic && !deaths ? Math.max(fit(k, topic.name, 7, 4), fit(k, topic.strong, 6, 3)) : 0);
      if (!s && (!k.soft || !hard)) { ok = false; break; }
      sum += s;
    }
    // A measure whose whole name was typed goes first: "births" is Births, not Births per woman.
    if (ok && sum) out.push([sum + sameRun(typed, m.words) + (t.every((w) => tokens.some((k) => k.s === w)) ? 1 : 0) - (f.order.get(m.key) ?? 1.5) / 10, m]);
  }
  out.sort((p, q) => q[0] - p[0]);
  return out.filter(([s]) => s >= out[0][0] * (deaths ? 0.85 : 0.72)).map((x) => x[1]);
}

/** Pages about one country, with the words that lead to each. */
function aboutCountry(f: Finder, i: number): (Hit & { words: string })[] {
  const [, slug, name] = f.index.countries[i];
  const mine = f.index.notices.filter((n) => n[0] === i).sort((a, b) => b[2].localeCompare(a[2])), own = mine.filter((n) => !n[3]);
  const first = own[0] ?? mine[0];
  const says = !first ? `No WHO notice has been about it since ${fmtDate(f.index.since)}. Many outbreaks never get one`
    : own.length ? `${first[1]}, last in the title of a notice on ${fmtDate(first[2])}${first[5] ? ', declared over since' : ''}` : `Only in ${first[3] === 'region' ? 'a notice about the region' : 'the text of a wider notice'}: ${inSentence(first[1])}, ${fmtDate(first[2])}`;
  return [
    { title: name, kind: 'Country', href: `/watch/countries/${slug}/`, note: ITS_PAGE, words: 'profile country health overview capital' },
    { title: `Two-page brief on ${theName(name)}`, kind: 'To print', href: `/watch/countries/${slug}/brief/`, note: 'Ready to print or save as a PDF', words: 'brief print pdf report summary factsheet fact sheet' },
    { title: `${name} on the atlas`, kind: 'Map', href: `/watch/countries/?c=${slug}`, note: 'Survey results inside the country', words: 'map maps atlas province provinces region regions district districts county counties state states subnational' },
    { title: `${name} on the road to 2030`, kind: 'Projection', href: `/watch/outlook/?c=${slug}`, note: 'Will it reach its health goals?', words: 'forecast projection future goal goals target targets 2030 prediction sdg' },
    { title: `Outbreak notices naming ${theName(name)}`, kind: 'WHO notices', href: mine.some((n) => n[3] !== 'world') ? `/watch/signals/?country=${f.index.countries[i][0]}#all` : mine.length ? '/watch/signals/#wider' : '/watch/signals/#all', note: f.index.near[i] ? `${says}. ${f.index.near[i].replace(/\.$/, '')}` : says, words: 'outbreak outbreaks notice notices alert alerts epidemic epidemics emergency' },
  ];
}

/** The word that was probably meant, or nothing. One slip in a short word, two in a long one. */
function meant(f: Finder, w: string): string | null {
  if (w.length < 4 || /\d/.test(w)) return null;
  const max = mayslip(w);
  let best: string | null = null, low = max + 1, rank = 0;
  for (const [v, r] of f.vocabulary) {
    if (v[0] !== w[0] && v[0] !== w[1]) continue;
    const d = slips(w, v, max);
    if (d < low || (d === low && r > rank)) { best = v; low = d; rank = r; }
  }
  return low <= max ? best : null;
}

/** "CAR" is what many call the Central African Republic. In these it is a car. */
const NO_COUNTRY = /^car (accident|crash|injur|safety)/;

export interface Ask { /** iso3 of the country chosen in the menu, if any. */ home?: string; most?: number }
export function find(f: Finder, typed: string, ask: Ask = {}): Found {
  const first = look(f, typed, ask);
  if (first.whole) return first;
  // Nothing has every word. Is one of them a typing mistake?
  const words = wordsOf(typed);
  const fixed = words.map((w) => (known(f, w) ? w : meant(f, w) ?? w));
  const changed = words.map((w, i) => [w, fixed[i]]).filter(([a, b]) => a !== b);
  if (changed.length) {
    const again = look(f, fixed.join(' '), ask);
    if (again.hits.length && (again.whole || !first.hits.length)) return { ...again, says: `Nothing for “${changed.map((x) => x[0]).join(' ')}”. Showing “${changed.map((x) => x[1]).join(' ')}”.` };
  }
  if (first.hits.length) return first;
  return { hits: ELSEWHERE, total: 0, says: `Nothing here about “${typed.trim()}”. You can look through these, or ask us.` };
}
const ELSEWHERE: Hit[] = [
  { title: 'All diseases', kind: 'Page', href: '/watch/diseases/' }, { title: 'All 54 countries', kind: 'Page', href: '/watch/countries/#all' },
  { title: 'All 48 measures', kind: 'Page', href: '/watch/explorer/' }, { title: 'Ask us for it', kind: 'Page', href: '/contact/' },
];
const known = (f: Finder, w: string): boolean => {
  if (STOP.has(w) || SOFT.has(w) || FILES.has(w) || w.length < 4) return true;
  const s = stem(w);
  if (f.vocabulary.has(w) || f.vocabulary.has(s)) return true;
  for (const v of f.vocabulary.keys()) if (v.startsWith(w)) return true;
  return false;
};

function look(f: Finder, typed: string, { home, most = 10 }: Ask): Found & { whole: boolean } {
  const all = wordsOf(typed), spaced = all.join(' ');
  const meaning = /^(what (is|are|does)|whats|define|definition|meaning|explain)\b|\b(means?|meaning|definition)$/.test(norm(typed).replace(/['?.]/g, '').trim());
  if (!all.length) return { hits: [], total: 0, says: '', whole: true };

  // Which countries are named? The longest name first, so that "South Sudan" is not also Sudan.
  const isos: number[] = [], used = new Set<number>();
  const capitals = new Set(typed.split(/[^\p{L}\p{N}]+/u).filter((w) => /^[A-Z]{3}$/.test(w)).map((w) => w.toLowerCase()));
  const code = (w: string) => f.index.countries.findIndex((c) => c[0] === (SHORT[w] ?? w.toUpperCase()));
  for (let i = 0; i < all.length; i++) for (let n = Math.min(7, all.length - i); n > 0; n--) {
    const p = all.slice(i, i + n).join(' ');
    if (NO_COUNTRY.test(all.slice(i).join(' '))) break;
    let hit = f.phrases.get(p);
    if (!hit && n === 1 && p.length === 3 && (capitals.has(p) || all.length === 1)) { const c = code(p); if (c >= 0) hit = [c]; }
    if (!hit) continue;
    hit.forEach((c) => { if (!isos.includes(c)) isos.push(c); });
    for (let j = i; j < i + n; j++) used.add(j);
    i += n - 1;
    break;
  }
  const region = !isos.length ? REGIONS.find(([re]) => re.test(spaced))?.[1] : undefined;
  const newest = Math.max(...f.index.measures.map((m) => m.year));
  const year = all.map(Number).find((y, i) => !used.has(i) && y >= 2000 && y <= newest);
  let rest = all.filter((w, i) => !used.has(i) && Number(w) !== year);
  if (region) rest = rest.filter((w) => !/^(west|east|north|south|central|middle)(ern)?$/.test(w));
  // "Road to 2030 ghana" is the page of that name, not deaths on the road.
  if (isos.length && /\broad to 2030\b/.test(spaced)) rest = rest.filter((w) => w !== 'road');
  const file = rest.some((w) => FILES.has(w));
  if (meaning && rest.length > 1) rest = rest.filter((w) => !/^(means?|meaning|define|definition|explain|whats)$/.test(w));
  let tokens = rest.filter((w) => !STOP.has(w)).map(token);
  if (!tokens.length && !isos.length) tokens = all.map(token);

  // While a country is still being typed ("malaria zam"), offer the ones it can become.
  let guessed: number[] = [];
  if (!isos.length && tokens.length > 1) for (let n = Math.min(3, all.length - 1); n > 0 && !guessed.length; n--) {
    const p = all.slice(-n).join(' ');
    if (p.length < 3) continue;
    guessed = [...new Set([...f.names].filter(([k]) => k.startsWith(p)).flatMap(([, c]) => c))].sort((a, b) => a - b).slice(0, 3);
    if (guessed.length) {
      const before = tokens.slice(0, -n);
      if (!before.length || !measuresFor(f, before).length || known2(f, tokens.at(-1)!)) guessed = [];
      else tokens = before;
    }
  }

  const asked = file && tokens.length > 1 ? tokens.filter((k) => !FILES.has(k.w)) : tokens;
  const measures = asked.length ? measuresFor(f, asked, all) : [];
  const out: Hit[] = [];
  const push = (h: Hit) => { if (!out.some((o) => o.href === h.href)) out.push({ title: h.title, kind: h.kind, href: h.href, ...(h.note && { note: h.note }), ...(h.figure && { figure: h.figure }) }); };

  if (file && measures.length && !isos.length) for (const m of measures.slice(0, 2)) if (!m.page) push({ title: `${m.label}: every country and year`, kind: 'CSV file', href: `/data/${m.key}.csv`, note: 'Opens in Excel or any other spreadsheet' });
  const places = isos.length ? isos : guessed;
  // Pages about the country that the other words point to ("zambia brief"), or all of them when it stands alone.
  const about = isos.slice(0, 2).flatMap((i) => aboutCountry(f, i).map((h) => ({ h, i })));
  const wants = about.filter(({ h }) => tokens.length && tokens.every((k) => fit(k, wordsOf(h.words).map(stem), 1, k.w.length > 2 ? 1 : 0)));
  if (isos.length && !tokens.length) {
    if (isos.length > 1) isos.slice(0, 4).forEach((i) => push(aboutCountry(f, i)[0]));
    about.forEach(({ h }) => push(h));
  }
  wants.forEach(({ h }) => push(h));
  // Outbreaks of the disease asked about, in the country asked about.
  const counted = (i: number, id: string) => { const t = f.index.events.find((e) => e[5] === id)?.[6]; return t && t[3] === f.index.countries[i][0] ? `${fmtNum(t[0])} confirmed cases and ${fmtNum(t[1])} deaths by ${fmtDate(t[2])}. ` : ''; };
  if (isos.length && tokens.length) for (const [i, disease, last, scope, id, over] of f.index.notices) if (isos.includes(i) && tokens.filter((k) => !k.soft).length && tokens.every((k) => k.soft || fit(k, wordsOf(disease).map(stem), 1, k.w.length > 2 ? 1 : 0)))
    push({ title: disease, kind: 'WHO notices', href: id === 'wider' ? '/watch/signals/#wider' : id ? `/watch/signals/#${id}` : '/watch/signals/#all', note: `${counted(i, id)}${scope === 'region' ? 'A notice about the region names' : scope === 'world' ? 'A wider notice names' : 'Last notice with'} ${theName(f.index.countries[i][2])}${scope ? '' : ' in the title'}, ${fmtDate(last)}${over ? '. Declared over since' : ''}` });
  // The figures themselves.
  if (places.length && measures.length && !wants.length) {
    const m = measures[0];
    if (isos.length > 1 && !m.page) push({ title: `${m.label}: ${listed(isos.slice(0, 4).map((i) => f.index.countries[i][2]))}`, kind: 'Chart', href: `/watch/explorer/?i=${m.key}${isos.slice(0, 4).map((i) => `&c=${f.index.countries[i][0]}`).join('')}`, note: 'Side by side, year by year' });
    if (places.length > 1) places.slice(0, 4).forEach((i) => push(answer(f, m, i, year)));
    else measures.slice(0, 3).filter((x, k) => !k || x.v[places[0]] != null).forEach((x) => push(answer(f, x, places[0], year)));
  }
  if (isos.length && out.length && tokens.length) isos.slice(0, 2).forEach((i) => push(aboutCountry(f, i)[0]));
  if (region && measures.length) measures.slice(0, 2).forEach((m) => { if (!m.page) push({ title: `${m.label} in ${region} Africa`, kind: 'Chart', href: `/watch/explorer/?i=${m.key}&r=${region}`, note: 'Every country in the region, on a map and in order' }); });

  // Everything else on the site, by how well the words fit. A measure whose figure stands above is not listed again.
  const answeredFor = new Set(out.flatMap((h) => (h.figure || h.kind === 'Chart' ? [h.href.match(/[?]i=(\w+)/)?.[1] ?? ''] : [])));
  const scored: [number, Entry][] = [], some: [number, Entry][] = [];
  const hard = tokens.filter((k) => !k.soft).length;
  if (tokens.length) for (const e of f.entries) {
    if (e.country != null && ((isos.length && !isos.includes(e.country)) || spaced.length < 3)) continue;
    if (e.self != null && (isos.length || guessed.length)) continue;
    if (e.key && answeredFor.has(e.key)) continue;
    let sum = 0, missed = 0, found = 0;
    for (const k of tokens) { const s = score(e, k); if (s) { sum += s; if (s > 2) found++; } else if (!k.soft || !hard) missed++; }
    if (!sum) continue;
    const bonus = (e.phrase.startsWith(` ${spaced} |`) ? 9 : e.phrase.startsWith(` ${spaced} `) ? 4 : e.phrase.includes(` ${spaced} `) ? 5 : 0) + (RANK[e.kind] ?? (e.country != null ? 0.5 : 1)) + (meaning && e.kind === 'Word explained' ? 12 : 0) + (e.more ?? 0) - e.title.length / 100;
    if (!missed) scored.push([sum / tokens.length + bonus, e]);
    else if (found) some.push([(sum / tokens.length) + bonus / 3 - missed * 2, e]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const answered = out.length;
  const best = scored.slice(0, most * 3).map((x) => x[1]);
  best.forEach((e, k) => {
    push(e);
    // The country chosen in the menu: its figure comes right after the page the words point to.
    if (!k && !places.length && !region && !file && !meaning && home && measures.length && (e.topic || e.key)) {
      const h = f.index.countries.findIndex((c) => c[0] === home);
      if (h >= 0) measures.slice(0, 2).filter((m) => m.v[h] != null).forEach((m) => push(answer(f, m, h, year, true)));
    }
  });
  if (isos.length) isos.slice(0, 2).forEach((i) => push(aboutCountry(f, i)[0]));
  if (answered || scored.length) return { hits: out.slice(0, most), total: Math.max(out.length, scored.length + answered), says: '', whole: true };
  some.sort((a, b) => b[0] - a[0]);
  some.slice(0, 6).forEach(([, e]) => push(e));
  return { hits: out.slice(0, most), total: out.length, says: out.length ? 'Nothing has all of these words. The closest:' : '', whole: false };
}
/** Is this word already a whole word of a disease or a measure, and so not the beginning of a country? */
const known2 = (f: Finder, k: Token): boolean => f.entries.some((e) => (e.topic || e.key) && (e.t.includes(k.s) || e.a.includes(k.s)));
