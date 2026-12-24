/**
 * Reading what the sources send us. Everything here is a plain function with no
 * network access, so every rule can be tested (tests/parse.test.mjs).
 */
import { SLOW, outOfLine } from './doubts.mjs';

export const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const MARK = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327', ring: '\u030a' };
export const stripHtml = (html = '') =>
  String(html ?? '')
    .replace(/<\/(p|li|h\d|div|tr)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    // Accented letters written as codes, so "C&ocirc;te d'Ivoire" is still a country.
    .replace(/&([A-Za-z])(acute|grave|circ|tilde|uml|cedil|ring);/g, (_, l, m) => (l + MARK[m]).normalize('NFC'))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&ndash;|&mdash;/g, '-')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();

// ------------------------------------------------------------------ Outbreak notices

/**
 * Names that contain an African place but are not about it: diseases and viruses
 * named after a place, and countries elsewhere. "Sudan virus disease - Uganda" is
 * an outbreak in Uganda.
 */
const NOT_A_PLACE = new RegExp(
  [
    'Papua New Guinea',
    'Dominican Republic',
    'Crimean[-\\s]Congo',
    'Congo[-\\s]Crimean',
    'Sudan (?:ebola\\s?)?virus(?:es)?(?: disease)?',
    'Sudan ebolavirus',
    'Ebola[-\\s]Sudan',
    'Guinea[-\\s]worm',
    'Congo Basin(?: clade)?',
    'West African clade',
    'Central African clade',
    'West African trypanosomiasis',
    'East African trypanosomiasis',
    'South African tick[-\\s]bite fever',
  ].join('|'),
  'giu',
);

/** Finds African countries named in a text. Longest names first, so "Guinea-Bissau" never counts as "Guinea". */
export function countryFinder(countries) {
  const names = countries
    .flatMap((c) => [c.name, ...c.aliases].map((n) => [n, c.iso3]))
    .sort((a, b) => b[0].length - a[0].length)
    .map(([n, iso]) => [new RegExp(`(^|[^\\p{L}])${escape(n)}(?=[^\\p{L}]|$)`, 'giu'), iso]);
  return (text) => {
    let rest = ` ${String(text).normalize('NFC')} `.replace(NOT_A_PLACE, ' ');
    const found = new Set();
    for (const [re, iso] of names) {
      re.lastIndex = 0;
      if (!re.test(rest)) continue;
      found.add(iso);
      re.lastIndex = 0;
      rest = rest.replace(re, '$1 ');
    }
    return [...found];
  };
}

/** The spelling we show when WHO writes one disease several ways. */
const CANON = [
  'Marburg virus disease', 'Ebola virus disease', 'Sudan virus disease', 'Rift Valley fever', 'Lassa fever', 'Yellow fever',
  'Nipah virus infection', 'Chikungunya virus disease', 'Zika virus disease', 'Crimean-Congo haemorrhagic fever',
  'Circulating vaccine-derived poliovirus type 1', 'Circulating vaccine-derived poliovirus type 2', 'Circulating vaccine-derived poliovirus type 3',
];
const CANON_BY_KEY = new Map(CANON.map((d) => [d.toLowerCase(), d]));

/** One key per disease, whatever the capitals or the "Outbreak of suspected" in front. */
export const diseaseKey = (name) =>
  String(name)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(an? )?outbreaks? of (suspected |confirmed )?/, '')
    .replace(/^(broader |wider )?transmission of /, '')
    .replace(/ (outbreak|cluster) (?=linked to )/, ' ')
    .replace(/^suspected /, '')
    .replace(/marburg (haemorrhagic|hemorrhagic) fever/, 'marburg virus disease')
    .replace(/ebola (haemorrhagic|hemorrhagic) fever/, 'ebola virus disease')
    .replace(/hemorrhagic/g, 'haemorrhagic')
    .replace(/\s*\((cvdpv\d?|mers|mers-cov)\)$/, '')
    .trim();

export function diseaseName(raw) {
  const key = diseaseKey(raw);
  if (CANON_BY_KEY.has(key)) return CANON_BY_KEY.get(key);
  const plain = raw.replace(/^(an? )?outbreaks? of (suspected |confirmed )?/i, '').replace(/^(broader |wider )?transmission of /i, '').replace(/ (outbreak|cluster) (?=linked to )/i, ' ').trim();
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/** The event name: the headline up to the first place name ("Cholera - Sudan" becomes "Cholera"). */
export function diseaseReader(countries) {
  const places = countries
    .flatMap((c) => [c.name, ...c.aliases])
    .concat(['WHO African Region', 'African Region', 'Africa', 'Global', 'Multi-country', 'Multi-locations', 'Region of the Americas']);
  return (title) => {
    // Hide place names inside disease names, keeping every character position.
    const hay = title.replace(NOT_A_PLACE, (m) => '\u0001'.repeat(m.length)).toLowerCase();
    let cut = title.length;
    for (const n of places) {
      const i = hay.indexOf(n.toLowerCase());
      if (i > 0 && i < cut) cut = i;
    }
    const head = title
      .slice(0, cut)
      .replace(/[\s,\-–—:(&]+$/u, '')
      .replace(/\s+(in|in the|the|the republic of|united republic of)$/i, '')
      .replace(/[\s,\-–—:(&]+$/u, '')
      // A place outside Africa is not in our list: "Avian Influenza A(H9N2) - Italy". It stands behind a dash of its own.
      .replace(/\s[-–—]\s\p{Lu}[\p{L}\s,.'’-]*$/u, '')
      .trim();
    return diseaseName(head || title);
  };
}

/** Splits prose into sentences without breaking on "e.g." or on decimals. */
export function sentences(text) {
  return text
    .replace(/\b(e\.g|i\.e|approx|vs|cf|no|dr|st)\.\s/gi, (m) => m.replace('. ', '.\u0001'))
    .split(/(?<=[.!?])\s+(?=[A-Z"'(])/)
    .map((s) => s.replace(/\u0001/g, ' ').trim())
    .filter(Boolean);
}

/** The sentences of a page. A heading or a list item ends where its block ends, so "Chad" above a paragraph never runs into it. */
const statements = (html) => String(html ?? '').split(/<\/(?:p|li|h\d|div|tr|td|th)>|<br\s*\/?>/i).map(stripHtml).filter(Boolean).flatMap(sentences);

/** WHO also posts reports about its own work in this feed. They are not outbreaks. */
const NOT_AN_OUTBREAK = /public health intelligence activities|^trends of /i;
/** Captions and table text that run into the first sentence after them. */
const caption = /^(?:\*?\s*(?:table|figure|map|note)\b[^.]*?(?:\d{4}|region|country)[:.\s*]+)+/i;

/** A neighbour named only to say where a place lies: "Morobo county, which borders the Democratic Republic of the Congo". */
const PLACE = "(?:d[’'])?[A-Z][\\p{L}’'-]*";
const NEXT_DOOR = new RegExp(`\\bborder(?:s|ing)?(?: with)?(?: both)? (?:the )?${PLACE}(?:(?:,? (?:and|or)|,)? (?:(?:of|the|du|de) )*${PLACE})*`, 'gu');
/** How WHO writes that an outbreak has ended. "Until the outbreak is declared over" is not that. */
const ENDED = /\bdeclared the end of (?:the|its|their)\b[^.]*\boutbreaks?\b/i;
/** WHO keeps two dates. One moves when a notice is uploaded again. The earlier one is the day WHO's own page shows. */
const cameOut = (r) => [r.PublicationDateAndTime, r.PublicationDate].filter((d) => d > '1996').sort()[0] ?? '';

const clip = (s, n) => (s.length > n ? `${s.slice(0, s.lastIndexOf(' ', n)).replace(/[\s,;:]+$/, '')}…` : s);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FIGURE = '(\\d{1,3}(?:[ ,]\\d{3})+|\\d+)';
const COUNT = new RegExp(`\\b(?:As of|As at|By) (\\d{1,2}) (${MONTHS.join('|')})(?: (20\\d\\d))?,? [^.;]*?\\b${FIGURE} confirmed cases,? (?:and|including|with) ${FIGURE} (?:confirmed )?deaths\\b(?! among (?:the )?(?:suspected|probable))`, 'i');
/**
 * A running total in WHO's own words: "As of 15 December 2026, a total of 13 392 confirmed cases, including 6710 deaths".
 * Only this one form is read. A second number or a country between the two figures, two countries in the same clause,
 * more deaths than cases, or a day that does not fit the notice: then there is no count. A number that is not certain
 * is worse than none.
 */
export function readCount(says, out, find, title) {
  for (const s of says) for (const clause of s.split(/;\s/)) {
    const m = COUNT.exec(clause);
    if (!m) continue;
    const [cases, deaths] = [m[4], m[5]].map((x) => Number(x.replace(/[ ,]/g, '')));
    const day = (y) => `${y}-${String(MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    let at = day(m[3] ?? out.slice(0, 4));
    if (!m[3] && at > out) at = day(Number(out.slice(0, 4)) - 1);
    const age = (Date.parse(out) - Date.parse(at)) / 86_400_000;
    const named = find(clause);
    if (!(age >= 0 && age <= 45) || deaths > cases || named.length > 1) continue;
    const of = named[0] ?? (title.length === 1 ? title[0] : undefined);
    const whole = clip(s, 360);
    return { at, cases, deaths, ...(of && { of }), says: whole.includes(m[4]) && whole.includes(m[5]) ? whole : m[0] };
  }
  return undefined;
}

const GIVES_NUMBER = /([^(),;]{2,80})\((?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|eleven\b|twelve\b)/gi;
/** A sentence about one patient is never repeated on this site, although WHO has published it. */
const ONE_PERSON = /^case \d|\b(?:an?|the|one|another|this) (?:(?:adult|elderly|young|pregnant|male|female|confirmed|suspected|hospitali[sz]ed|critically ill|unvaccinated|first|index|deceased) )*(?:male|female|man|woman|boy|girl|child|infant|baby|newborn|patient|traveller|passenger|crew member|(?:health|healthcare) worker|index case)\b|\b(?:he|she|his|her|him)\b|\bone (?:of the (?:cases|patients|passengers|contacts)|in intensive care)\b|\bthe case (?:was|is|had|has|developed|presented|died|travelled)\b|\b\d+[- ](?:year|month|week|day)s?[- ]old\b/i;
/** "From 1 January to 2 November 2025, Chad reported ..." is about Chad: the part before the first comma only says when. */
const WHEN = /^(?:from|between|as of|since|on|during|in \d{4})\b[^,]*,\s*/i;

/**
 * The African countries that a notice names in its text, and for each of them the one sentence
 * by WHO that says most about it: first one that gives its number of cases, then one that is
 * about that country, then the first that names it. A country's page can quote it. The words
 * are WHO's, unchanged; a sentence of more than 420 letters is cut, and only used if there is
 * no shorter one. A country that is only the neighbour of a place in the text is not named.
 * `only` limits the search to the countries given.
 */
function quoteEach(find, htmls, only) {
  const here = (text) => find(text.replace(NEXT_DOOR, ' '));
  const all = [...new Set(htmls.flatMap(statements))]
    // A sentence that carries the caption of a table or a figure comes last, without the caption.
    .map((s) => (/\b(table|figure)\s*\d/i.test(s) ? { text: s.replace(caption, ''), last: 1 } : { text: s, last: 0 }))
    .map((q, i) => ({ ...q, i, names: here(q.text) }))
    .filter((q) => q.names.length && q.text.length >= 25);
  const named = only ?? [...new Set(all.flatMap((q) => q.names))];
  for (const q of all) {
    const about = find(q.text.replace(WHEN, '').slice(0, 45));
    const cases = /\b(case|death)s?\b/i.test(q.text);
    const counted = cases ? [...q.text.matchAll(GIVES_NUMBER)].flatMap((m) => find(m[1])) : [];
    if (cases && q.names.length === 1 && about.length && /\d/.test(q.text)) counted.push(...q.names);
    q.rank = (c) => [q.text.length > 420, q.last, !counted.includes(c), !about.includes(c), q.i].map(Number);
  }
  const quotes = new Map();
  const usable = all.filter((q) => !ONE_PERSON.test(q.text));
  for (const c of named) {
    const best = usable.filter((q) => q.names.includes(c)).sort((a, b) => { const [x, y] = [a.rank(c), b.rank(c)]; const k = x.findIndex((v, j) => v !== y[j]); return x[k] - y[k]; })[0];
    if (best) quotes.set(best, [...(quotes.get(best) ?? []), c]);
  }
  return { named, quotes: [...quotes].sort((a, b) => a[0].i - b[0].i).map(([q, countries]) => ({ text: clip(q.text, 420), countries })) };
}

/**
 * What WHO's summary says about African countries that are not in the headline: "Kenya started its 42 days countdown on
 * 12 November". Only a sentence that is about one country and names no other, in WHO's words, so that the country's page
 * can quote the latest word on an outbreak that later headlines no longer name it in.
 */
function alsoAbout(find, summary, headline) {
  return summary.flatMap((text) => {
    const names = find(text), about = find(text.replace(WHEN, '').slice(0, 45));
    return names.length === 1 && about.length === 1 && !headline.includes(names[0]) && text.length <= 420 && !ONE_PERSON.test(text) ? [{ text, countries: names }] : [];
  });
}

/** A rolling two-year window of notices. Older ones are sometimes dated again in bulk by the source, which would look like a surge. */
const noticesFrom = (now) => new Date(now - 730 * 86_400_000).toISOString();

/**
 * All of WHO's notices of the last two years, however few come in one answer. `get(skip)` asks for those after the first
 * `skip`, the last upload first. WHO now sends 100 at a time; if that became 50, a program that stops at a short answer
 * would lose the older half without a word.
 */
export async function noticeRows(get, now = Date.now()) {
  const rows = new Map();
  for (let skip = 0, asked = 0; asked < 40; asked++) {
    const { value } = (await get(skip)) ?? {};
    if (!Array.isArray(value)) throw new Error('WHO outbreak news: unexpected reply');
    const before = rows.size;
    // One that is uploaded while we read moves the others down, so the same notice can come twice.
    for (const r of value) rows.set(r.UrlName ?? r.DonId, r);
    // No notice came out later than its last upload.
    if (rows.size === before || value.at(-1).PublicationDate < noticesFrom(now)) break;
    skip += value.length;
  }
  return [...rows.values()];
}

/**
 * Reads WHO's Disease Outbreak News into two lists.
 *   items  notices whose headline names an African country or the African Region. One for
 *          the Region also carries the countries it names and WHO's own sentence about each.
 *   wider  notices about many countries, or another continent, whose text names an
 *          African country. They carry WHO's own sentence and are never counted.
 */
export function readNotices(rows, countries, now = Date.now()) {
  const find = countryFinder(countries);
  const disease = diseaseReader(countries);
  const cutoff = noticesFrom(now);
  const items = [];
  const wider = [];
  let inWindow = 0;
  for (const r of rows) {
    const out = cameOut(r);
    if (!out || out < cutoff) continue;
    const title = stripHtml(r.Title);
    if (NOT_AN_OUTBREAK.test(title)) continue;
    inWindow++;
    const iso = find(title);
    const regional = /\bAfrica(n)?\b/i.test(title.replace(NOT_A_PLACE, ' '));
    const overview = stripHtml(r.Overview);
    const summary = stripHtml(r.Summary) || overview;
    const base = {
      id: r.DonId || r.UrlName,
      title,
      disease: disease(title),
      date: out.slice(0, 10),
      url: `https://www.who.int/emergencies/disease-outbreak-news/item/${r.UrlName}`,
    };
    const short = sentences(stripHtml(r.Summary));
    if (iso.length || regional) {
      const item = { ...base, countries: iso, regional, summary: clip(summary, 360) };
      // A notice for the whole region names its countries in the text, not the headline. WHO's summary lists the
      // countries with cases. The longer text is read only when the summary names none.
      if (!iso.length) {
        const about = (list) => [...new Set(list.flatMap((s) => find(s.replace(NEXT_DOOR, ' '))))];
        const inSummary = about(short);
        const named = inSummary.length ? inSummary : about(sentences(overview));
        if (named.length) Object.assign(item, { named, quotes: quoteEach(find, [r.Summary, r.Overview], named).quotes });
      }
      // Outbreaks that WHO's summary says have been declared over: the country in that sentence, or the one in the headline.
      const over = [...new Set(short.filter((s) => ENDED.test(s)).flatMap((s) => (find(s).length ? find(s) : iso)))];
      if (over.length) item.over = over;
      const count = readCount(short, base.date, find, iso);
      if (count) item.count = count;
      const also = iso.length ? alsoAbout(find, short, iso) : [];
      if (also.length) item.also = also;
      // WHO's page has a part called "WHO advice". A line of a few words there is not advice.
      if (stripHtml(r.Advice).length > 200) item.advice = true;
      items.push(item);
      continue;
    }
    const { quotes, named } = quoteEach(find, [r.Summary, r.Overview]);
    if (named.length) wider.push({ ...base, named, quotes });
  }
  // WHO's list is in order of the last upload. Ours is in order of the day each notice came out.
  const newest = (a, b) => b.date.localeCompare(a.date);
  return { items: items.sort(newest), wider: wider.sort(newest), inWindow };
}

// ------------------------------------------------------------------ WHO indicators

const SEXES = { SEX_BTSX: 'B', SEX_FMLE: 'F', SEX_MLE: 'M' };
/**
 * A figure as WHO prints it: "12.3", "12.3 [10.1 - 14.5]" or "<0.1 [<0.1 - 0.2]". The numbers beside this text have lost
 * their signs, so "<100" would look like exactly 100. The first, third and fifth part are what stands in front of a number.
 */
const PRINTED = /^([^\d\s[]*)\s*(\d[\d\s.,]*?)(?:\s*\[\s*([^\d\s]*)\s*(\d[\d\s.,]*?)\s*[-–]\s*([^\d\s]*)\s*(\d[\d\s.,]*?)\s*\])?$/;
const SIGNS = { '': '', '<': '<', '&lt;': '<', '>': '>', '&gt;': '>' };
/**
 * The signs in front of the figure and of the two ends of its range: each '', '<' or '>'. Null for a text with a sign
 * that our pages have no words for, such as "~1000" or "≤100": a person has to look at it. `numbers` are the figure and
 * the ends as WHO gives them as numbers. A sign beside another number than its own is not understood either, nor one
 * beside a number with more than four digits that count, which a limit never has (src/lib/atmost.ts).
 */
export function signsIn(text, numbers = []) {
  const says = String(text ?? '').trim();
  if (!says) return ['', '', ''];
  const m = PRINTED.exec(says);
  // Written in another way, but without any sign.
  if (!m) return /^\d[^<>≤≥~≈±&]*$/.test(says) ? ['', '', ''] : null;
  const signs = [1, 3, 5].map((k) => SIGNS[m[k] ?? '']);
  const known = signs.every((sign, k) => {
    const printed = Number(m[2 + 2 * k]?.replace(/[\s,]/g, ''));
    return sign === '' || (sign && printed === (numbers[k] ?? printed) && printed === Number(printed.toPrecision(4)));
  });
  return known ? signs : null;
}

const NAMED_SEX = { SEX_FMLE: 'women', SEX_MLE: 'men' };

/** "The most recent national survey was conducted in 2018. This is a projection." One that ran from 2023 to 2024 is written "2023–24": its last year counts. */
const SURVEYED = /most recent national survey was conducted in (\d{4})(?:\s?[–-]\s?(\d{4}|\d{2})\b)?/i;
/** "Tobacco use estimates are not available. Tobacco smoking estimates are substituted for missing tobacco use estimates." */
const SMOKING_ONLY = /smoking estimates are substituted/i;
export function surveyYear(comment) {
  const m = SURVEYED.exec(comment ?? '');
  if (!m) return null;
  const from = Number(m[1]), to = m[2]?.length === 2 ? Number(m[1].slice(0, 2) + m[2]) : Number(m[2] ?? from);
  return to < from ? to + 100 : to;
}

/**
 * Turns WHO's rows for one indicator into one value per country, year and sex.
 *
 * It stops with an error when the rows are not what we asked for: another breakdown, women
 * only where we want everybody, text where a number belongs, or several different values for
 * the same country, year and sex. The last one means that the figures are split by something
 * else (an age group, a place of residence) and we have not asked for the total.
 *
 * What WHO writes beside a figure is kept row by row, because the number alone can say something else than WHO does:
 *   signs    what stands in front of the figure and of the ends of its range, for the rows that have a sign
 *   remarks  WHO's own remark: [text, { country: [years] }]
 *   caution  countries whose figures WHO asks us to read with care, with its own words
 * `lastSurvey` gives the year of each country's last survey, and `smokingOnly` the countries where smoking stands in for
 * tobacco of every kind. Both are told in WHO's remarks.
 *
 * Every range is kept as well. `outside` lists the figures that lie outside their own range, and `strange` the texts
 * that this program cannot read. For both a person is asked (gate.mjs).
 */
export function readIndicator(rows, ind, isos) {
  const kinds = () => ({ B: {}, F: {}, M: {} });
  const out = kinds(), range = kinds(), signs = kinds(), remarks = kinds();
  const clash = [];
  const outside = [];
  const strange = [];
  const lastSurvey = {};
  const smokingOnly = new Set();
  let sourceUpdated = '';
  for (const r of rows) {
    if (!isos.has(r.SpatialDim) || r.NumericValue == null) continue;
    if (typeof r.NumericValue !== 'number' || !Number.isFinite(r.NumericValue) || !Number.isInteger(r.TimeDim)) throw new Error(`${ind.code}: a figure or a year is not a number (${r.SpatialDim} ${r.TimeDim}: ${String(r.NumericValue).slice(0, 20)})`);
    for (const [dim, value] of Object.entries(ind.pin ?? {})) if (r[dim] !== value) throw new Error(`${ind.code}: we asked for ${value} and got ${r[dim]}`);
    if (!ind.sex && !ind.pin?.Dim1 && NAMED_SEX[r.Dim1]) throw new Error(`${ind.code}: the figures are for ${NAMED_SEX[r.Dim1]} only`);
    // The remark stands beside projections, so it is read before those are left out.
    const survey = ind.lastSurvey ? surveyYear(r.Comments) : null;
    if (survey) lastSurvey[r.SpatialDim] = Math.max(survey, lastSurvey[r.SpatialDim] ?? 0);
    if (ind.maxYear && r.TimeDim > ind.maxYear) continue;
    if (ind.lastSurvey && SMOKING_ONLY.test(r.Comments ?? '')) smokingOnly.add(r.SpatialDim);
    const s = ind.sex ? SEXES[r.Dim1] : 'B';
    if (!s) continue;
    const years = (out[s][r.SpatialDim] ??= new Map());
    // To the last digit, as WHO gives it. A page rounds it once, when it prints it (src/lib/figures.ts).
    const value = r.NumericValue;
    if (years.has(r.TimeDim) && Math.abs(years.get(r.TimeDim) - value) > 0.011) clash.push(`${r.SpatialDim} ${r.TimeDim}`);
    years.set(r.TimeDim, value);
    // What belongs to this row replaces what an earlier row for the same year had.
    const keep = (kind, has) => (has ? (kind[s][r.SpatialDim] ??= new Map()).set(r.TimeDim, has) : kind[s][r.SpatialDim]?.delete(r.TimeDim));
    const ends = r.Low != null && r.High != null ? [r.Low, r.High] : null;
    const sign = signsIn(r.Value, [value, r.Low, r.High]);
    if (!sign) strange.push(`${r.SpatialDim} ${r.TimeDim}: ${String(r.Value).slice(0, 40)}`);
    keep(range, ends);
    keep(signs, sign?.some(Boolean) && sign);
    // In WHO's own words. Only runs of spaces become one.
    keep(remarks, String(r.Comments ?? '').replace(/\s+/g, ' ').trim());
    // A little room: WHO rounds some bounds to whole numbers.
    const room = Math.max(0.51, Math.abs(value) * 0.005);
    if (ends && (value < ends[0] - room || value > ends[1] + room)) outside.push(`${r.SpatialDim} ${r.TimeDim}`);
    // WHO stamps each value with the date it last changed; keep the newest.
    const changed = r.Date ? new Date(r.Date).toISOString().slice(0, 10) : '';
    if (changed > sourceUpdated) sourceUpdated = changed;
  }
  if (clash.length) throw new Error(`${ind.code}: several different values for the same country and year (${clash.slice(0, 3).join(', ')}${clash.length > 3 ? ` and ${clash.length - 3} more` : ''}); a breakdown is not fixed`);
  // [year, …] for each country, oldest first. A country without a row is left out.
  const tidy = (m) => Object.fromEntries(Object.entries(m).filter(([, ys]) => ys.size).map(([iso, ys]) => [iso, [...ys].sort((a, b) => a[0] - b[0]).map(([y, has]) => [y, ...[has].flat()])]));
  const bySex = (kind) => ({ B: tidy(kind.B), F: tidy(kind.F), M: tidy(kind.M) });
  const said = Object.fromEntries(Object.entries(bySex(remarks)).map(([s, by]) => [s, byText(by)]));
  return { series: bySex(out), range: bySex(range), signs: bySex(signs), remarks: said, caution: cautionIn(said.B), outside: [...new Set(outside)], strange: [...new Set(strange)], lastSurvey, smokingOnly: [...smokingOnly].sort(), sourceUpdated };
}

/** Remarks by their text: [["This is a projection.", { ZMB: [2019, 2020] }], …]. The same few texts stand beside thousands of figures. */
function byText(by) {
  const texts = new Map();
  for (const iso of Object.keys(by).sort()) for (const [year, text] of by[iso]) {
    const of = texts.get(text) ?? texts.set(text, {}).get(text);
    (of[iso] ??= []).push(year);
  }
  return [...texts].sort(([a], [b]) => (a < b ? -1 : 1));
}
/**
 * "Most recent input data is before 2000, interpret with caution": WHO's own warning beside a country's figures. WHO
 * writes it behind the words that stand beside every figure of the measure, so those are taken off.
 */
function cautionIn(remarks) {
  const found = {};
  for (const [text, by] of remarks) {
    if (!/\bcaution\b/i.test(text)) continue;
    const usual = remarks.map(([other]) => other).filter((other) => other !== text && text.startsWith(other)).sort((a, b) => b.length - a.length)[0] ?? '';
    for (const iso of Object.keys(by)) found[iso] = text.slice(usual.length).replace(/^[\s.,;:–-]+/, '');
  }
  return found;
}

/** The same, as it is kept in indicators.json. It also stops when hardly any country came back. */
export function indicatorRecord(rows, ind, isos) {
  const { series, range, signs, remarks, caution, outside, strange, lastSurvey, smokingOnly, sourceUpdated } = readIndicator(rows, ind, isos);
  const n = Object.keys(series.B).length;
  if (n < 10) throw new Error(`${ind.code}: only ${n} ${n === 1 ? 'country' : 'countries'} returned`);
  const some = (x) => Object.keys(x).length > 0;
  const sexes = (kind) => (some(kind.F) || some(kind.M)) && { F: kind.F, M: kind.M };
  // Women's and men's rows have the same remarks as those for everyone. Only others are kept a second time.
  const other = ['F', 'M'].some((s) => JSON.stringify(remarks[s]) !== JSON.stringify(remarks.B)) && sexes(remarks);
  return {
    sourceUpdated,
    series: series.B,
    ...(ind.sex && { bySex: { F: series.F, M: series.M } }),
    // WHO's own lower and upper bounds, for the measures that have them.
    ...(some(range.B) && { range: range.B }),
    // The same for women and for men. WHO gives them for nearly every measure that it splits.
    ...(sexes(range) && { rangeBySex: sexes(range) }),
    ...(outside.length && { outside }),
    ...(strange.length && { strange }),
    // Rows that WHO prints with a sign: [year, sign of the figure, of the low end, of the high end]. Empty when there are none.
    signs: signs.B,
    ...(sexes(signs) && { signsBySex: sexes(signs) }),
    ...(remarks.B.length && { remarks: remarks.B }),
    ...(ind.sex && other && { remarksBySex: other }),
    ...(some(caution) && { caution }),
    // Figures for years after a country's last survey are projections (catalogue.mjs).
    ...(some(lastSurvey) && { lastSurvey }),
    ...(smokingOnly.length && { smokingOnly }),
  };
}

// ------------------------------------------------------------------ World Bank

/** One World Bank measure. It stops when the answer is cut off, is about another measure or gives a country and year two values. */
export function readWorldBank(answer, { code }, isos) {
  if (!Array.isArray(answer) || !Array.isArray(answer[1])) throw new Error(`World Bank ${code}: unexpected reply`);
  const [head, rows] = answer;
  if (head.pages > 1) throw new Error(`World Bank ${code}: only page 1 of ${head.pages} came back`);
  const by = {};
  for (const r of rows) {
    if (r.indicator?.id && r.indicator.id !== code) throw new Error(`World Bank ${code}: the answer is about ${r.indicator.id}`);
    if (!isos.has(r.countryiso3code) || r.value == null) continue;
    const [year, value] = [Number(r.date), Number(r.value)];
    if (!Number.isInteger(year) || !Number.isFinite(value)) throw new Error(`World Bank ${code}: a figure or a year is not a number (${r.countryiso3code} ${r.date})`);
    const years = (by[r.countryiso3code] ??= new Map());
    if (years.has(year) && years.get(year) !== value) throw new Error(`World Bank ${code}: two values for ${r.countryiso3code} ${year}`);
    years.set(year, value);
  }
  const n = Object.keys(by).length;
  if (n < 45) throw new Error(`World Bank ${code}: only ${n} countries returned`);
  return { series: Object.fromEntries(Object.entries(by).map(([iso, ys]) => [iso, [...ys].sort((a, b) => a[0] - b[0])])), updated: head.lastupdated ?? '' };
}

// ------------------------------------------------------------------ Emergency readiness

/**
 * Readiness scores (SPAR). WHO publishes a total, a score for each of 15
 * capacities, and the indicator scores beneath each capacity.
 *
 * We work out each capacity from its own indicators, because WHO's ready-made
 * capacity row is wrong for "Radiation emergencies" in many countries: Kenya's
 * 2025 row says 20 while its only indicator says 80. Scores built from the
 * indicators reproduce WHO's total; the ready-made rows do not.
 */
export function readReadiness(rows, isos) {
  const by = {};
  let latestYear = 0;
  for (const r of rows) {
    if (!isos.has(r.SpatialDim) || r.NumericValue == null) continue;
    const y = (((by[r.SpatialDim] ??= {})[r.TimeDim]) ??= { total: null, row: {}, parts: {} });
    if (r.Dim1 === 'IHRSPARCAPACITYLEVEL_TOTL') {
      y.total = r.NumericValue;
      latestYear = Math.max(latestYear, r.TimeDim);
      continue;
    }
    const m = /^IHRSPARINDICATORSCORE_(C\d\d)(?:_(\d+))?$/.exec(r.Dim2 ?? '');
    if (!m) continue;
    if (m[2]) (y.parts[m[1]] ??= {})[m[2]] = r.NumericValue;
    else y.row[m[1]] = r.NumericValue;
  }
  const countries = {};
  const corrected = {};
  const offTotal = [];
  for (const [iso, years] of Object.entries(by)) {
    const scored = Object.keys(years).map(Number).filter((y) => years[y].total != null).sort((a, b) => a - b);
    if (!scored.length) continue;
    const last = scored.at(-1);
    const capsOf = (y) => Object.fromEntries(Object.entries(years[y].parts).sort().map(([c, p]) => [c, round(mean(Object.values(p)), 0)]));
    for (const y of scored) {
      const parts = Object.values(years[y].parts).map((p) => mean(Object.values(p)));
      if (parts.length && Math.abs(mean(parts) - years[y].total) > 1) offTotal.push(`${iso} ${y}`);
    }
    const caps = Object.keys(years[last].parts).length ? capsOf(last) : years[last].row;
    for (const [c, v] of Object.entries(caps)) if (years[last].row[c] == null || Math.abs(years[last].row[c] - v) > 1) corrected[c] = (corrected[c] ?? 0) + 1;
    // `who` are WHO's ready-made scores, as they are. The files give them beside ours.
    countries[iso] = { total: scored.map((y) => [y, years[y].total]), capYear: last, caps, who: Object.fromEntries(Object.entries(years[last].row).sort()) };
  }
  return { countries, latestYear, corrected, offTotal };
}

// ------------------------------------------------------------------ Rainfall

/** One city's daily rain. A day the source has no figure for stays empty; it is never shown as dry. */
export const readRain = (daily) => daily.time.map((t, k) => [t, daily.precipitation_sum[k] ?? null]);

/** The answer for one city: it must be in millimetres, and for the place we asked about. */
export function readCity(answer, city) {
  const unit = answer.daily_units?.precipitation_sum;
  if (unit && unit !== 'mm') throw new Error(`rain in ${unit} where we expect millimetres`);
  const away = Math.max(Math.abs((answer.latitude ?? city.lat) - city.lat), Math.abs((answer.longitude ?? city.lon) - city.lon));
  if (away > 1) throw new Error(`the answer for ${city.city} is for another place`);
  return { iso3: city.iso3, city: city.city, days: readRain(answer.daily) };
}

// ------------------------------------------------------------------ Surveys by region

const letters = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and');
/** Letters and digits only, so "Côtes-d'Armor" and "Cotes d'Armor" are one name. */
const fullKey = (s) => letters(s).replace(/[^a-z0-9]/g, '');
/** The same without the word for the kind of area, so "Nyanza Province" finds "Nyanza". "City", "urban" and "rural" stay: Lilongwe City is not Lilongwe. */
const shortKey = (s) => letters(s)
  .replace(/\b(province|region|state|county|district|governorate|wilaya|prefecture|federal capital territory|administration|zone)\b/g, '')
  .replace(/[^a-z0-9]/g, '');

/** Finds the area on our map that a survey region is. An area's own name wins over another area's other spelling, and a full name over a short one. */
function areaFinder(areas) {
  const maps = [new Map(), new Map()];
  [fullKey, shortKey].forEach((key, i) => {
    for (const a of areas) if (key(a.name) && !maps[i].has(key(a.name))) maps[i].set(key(a.name), a.id);
    for (const a of areas) for (const n of a.alt ?? []) if (key(n) && !maps[i].has(key(n))) maps[i].set(key(n), a.id);
  });
  return (name) => maps[0].get(fullKey(name)) ?? maps[1].get(shortKey(name)) ?? null;
}

const plus = (rows) => rows.reduce((t, r) => t + r.n, 0);
const near = (a, b) => Math.abs(a - b) <= Math.max(1, b * 0.005);
const inOrder = (rows) => rows.sort((a, b) => a.order - b.order);
/** True for more than half of the measures in which it could be tested. Two numbers can agree by chance once. */
const mostly = (votes) => new Set([...votes].filter(([, v]) => v.filter(Boolean).length > v.length / 2).map(([k]) => k));
const vote = (votes, k, yes) => votes.set(k, [...(votes.get(k) ?? []), yes]);

/**
 * The regions in a list that hold the smaller regions written below them. The survey
 * programme writes a smaller region with leading dots under the larger one: "Coast", then
 * "..Mombasa". The dots alone are not enough (in Uganda "Mid Eastern" is followed by
 * "..West Nile", which is somewhere else), so the numbers of people asked must add up too.
 * `tables` holds the same regions once for each measure.
 */
function largerRegions(tables) {
  const all = inOrder([...new Map(tables.flat().map((r) => [r.label, r])).values()]);
  const adds = new Map();
  const dotted = new Set();
  all.forEach((r, j) => {
    const below = [];
    for (let k = j + 1; k < all.length && all[k].dots > r.dots; k++) below.push(all[k]);
    if (!below.length) return;
    dotted.add(r.label);
    const next = below.filter((b) => b.dots === Math.min(...below.map((x) => x.dots))).map((b) => b.label);
    for (const rows of tables) {
      const n = new Map(rows.map((x) => [x.label, x.n]));
      // A small region is left out of some measures because too few people were asked. Those cannot tell.
      if (n.get(r.label) != null && next.every((b) => n.get(b) != null)) vote(adds, r.label, near(next.reduce((t, b) => t + n.get(b), 0), n.get(r.label)));
    }
  });
  // Without a single number of people asked there are only the dots to go by.
  return adds.size ? mostly(adds) : dotted;
}

/**
 * Regions that one rank lacks and another rank has. In DR Congo's 2013 survey the new
 * provinces have no rank, and Kinshasa, which was not divided, is only listed with the old
 * ones. They are added only when the numbers of people asked then add up to the whole.
 */
function missingRegions(tables, rank, over) {
  const fits = new Map();
  for (const other of new Set(tables.flatMap((t) => Object.keys(t.ranks).map(Number)))) {
    if (other === rank) continue;
    const both = tables.map((t) => [t.ranks[rank], t.ranks[other]]).filter(([a, b]) => a && b && [...a, ...b].every((r) => r.n != null));
    const larger = largerRegions(both.map(([a, b]) => inOrder([...a, ...b])));
    for (const [mine, rows] of both) {
      const top = rows.filter((r) => r.dots === Math.min(...rows.map((x) => x.dots)));
      const have = new Set(mine.map((r) => r.label));
      const extra = top.filter((r) => !larger.has(r.label) && !have.has(r.label));
      const whole = near(plus(mine) + plus(extra), plus(top));
      for (const r of extra) vote(fits, r.label, whole);
    }
  }
  return new Set([...mostly(fits), ...loneRegions(tables, rank, over)]);
}

/**
 * The same for a region that is written among the halves of others. Malawi's 2015 survey lists
 * Mzuzu City without a rank, beside "Lilongwe Rural" and "Lilongwe City". Those two are in the
 * district of Lilongwe already, the city of Mzuzu is nowhere else. It is added only when the
 * numbers of people asked are then exactly those of the whole country.
 */
function loneRegions(tables, rank, over) {
  const fits = new Map();
  for (const t of tables) {
    if (t.best[0].rank !== rank || !t.asked) continue;
    const mine = t.best.filter((r) => !over.has(r.label));
    const have = new Set(mine.map((r) => r.label));
    for (const other of Object.values(t.ranks)) {
      const list = inOrder([...mine, ...other]);
      if (other === t.best || list.some((r) => r.n == null)) continue;
      const halves = new Set(list.flatMap((r, j) => {
        const [a, b] = [list[j + 1], list[j + 2]];
        return have.has(r.label) && b && a.n + b.n === r.n ? [a.label, b.label] : [];
      }));
      const extra = other.filter((r) => !have.has(r.label) && !halves.has(r.label));
      for (const r of extra) vote(fits, r.label, plus(mine) + plus(extra) === t.asked);
    }
  }
  return mostly(fits);
}

/**
 * Regions that lie inside another region of the same list: in Malawi's 2024 survey the city of
 * Lilongwe is listed beside the district of Lilongwe, which is made up of that city and
 * "Lilongwe Rural". Both are real places, so both stay, and the file says which is inside which.
 */
function insideRegions(tables, rank) {
  const fits = new Map();
  for (const { ranks } of tables) {
    const all = inOrder(Object.values(ranks).flat());
    all.forEach((r, j) => {
      const [a, b] = [all[j + 1], all[j + 2]];
      if (r.rank !== rank || !b || a.dots !== r.dots || b.dots !== r.dots || [r, a, b].some((x) => x.n == null)) return;
      if (a.rank === rank && b.rank === rank) return;
      for (const x of [a, b]) if (x.rank === rank) vote(fits, `${x.label}|${r.label}`, r.n > 0 && a.n + b.n === r.n);
    });
  }
  return new Map([...mostly(fits)].map((k) => k.split('|')));
}

/**
 * Rows to leave out because people would be counted twice, found by comparing with the number
 * of people asked in the whole country: a subtotal ("Ensemble urbain" after the two groups of
 * towns that make it up), or a second way of dividing the same country.
 */
function countedTwice(tables, inside) {
  const drop = new Map();
  for (const { rows, asked } of tables) {
    const list = rows.filter((r) => !inside.has(r.label));
    if (!asked || list.some((r) => r.n == null)) continue;
    const total = plus(list);
    const out = new Set();
    if (total > asked * 1.02) {
      list.forEach((r, j) => {
        for (let i = j - 2, t = list[j - 1]?.n ?? 0; i >= 0; i--) {
          t += list[i].n;
          if (near(t, r.n) && near(total - r.n, asked)) out.add(r.label);
        }
      });
      for (let k = 1, t = list[0].n; !out.size && k < list.length; t += list[k++].n) if (near(t, asked)) list.slice(k).forEach((r) => out.add(r.label));
    }
    for (const r of list) vote(drop, r.label, out.has(r.label));
  }
  return mostly(drop);
}

/**
 * One country's survey results, one level of regions for each survey, so that a county is
 * never listed beside the province that contains it.
 *
 *   rows      as the survey programme sends them: one row for a measure, a survey and a region
 *   whole     the same for the whole country: its figure, the number of people asked, and to see which survey is out of line
 *   measures  what we ask for: [{ id, key }]
 *   areas     the areas on our map of the country: [{ id, name, alt }]
 *   oldMap    the year of a reform that our map does not show yet
 *   apart     regions that the surveys report without a city that lies in them on our map: { Maritime: 'Lomé' }
 *   leaveOut  surveys that are not used at all
 *
 * Every region becomes [name, figure, area on our map, low, high, people or households asked],
 * always six items, with null where the survey programme gives nothing. `whole` beside them is the same survey's
 * figure for the whole country, as [figure, low, high, people or households asked].
 */
export function readSurveys(all, { whole = [], measures: wanted, areas = [], oldMap = null, apart = {}, leaveOut = new Set(), newest = 3 }) {
  const rows = all.filter((r) => !leaveOut.has(r.SurveyId));
  const find = areaFinder(areas);
  // The survey programme marks a region whose borders changed, e.g. "Volta (post 2022)",
  // "Equateur (>= 2015)" or, in Senegal, "Kaolack (2010)" beside "Kaolack (2005)". The newest
  // mark is today's region; an unmarked or older label with the same name has other borders and
  // must not be drawn on today's map. Where our map still shows the older borders (oldMap) it
  // is the other way round.
  const plain = (r) => String(r.CharacteristicLabel).replace(/^\.+/, '').trim();
  const labels = [...new Set(rows.map(plain))];
  const year = (s) => Number(/\((\d{4})\)\s*$/.exec(s)?.[1]) || null;
  const bare = (s) => s.replace(/\s*(?:\([^()]*\d{4}\)|(?:before|pre)\s+\d{4})\s*$/i, '').trim();
  const newestYear = new Map();
  for (const l of labels) if (year(l)) newestYear.set(bare(l), Math.max(year(l), newestYear.get(bare(l)) ?? 0));
  // Congo writes "Pool before 2024", without brackets.
  const mark = oldMap ? new RegExp(`(?:\\(|\\s)(?:before|pre)\\s*${oldMap}\\)?\\s*$`, 'i') : /\((?:post|>=|since)\s*\d{4}\)\s*$/i;
  const today = (l) => mark.test(l) || (year(l) != null && newestYear.get(bare(l)) === year(l));
  const changed = new Set(labels.filter(today).map((l) => shortKey(bare(l))));
  const place = (label) => {
    if (today(label)) {
      const id = find(bare(label));
      return id ? [bare(label), id] : [label, null];
    }
    return [label, changed.has(shortKey(label)) ? null : find(label)];
  };

  const keys = new Map(wanted.map((d) => [d.id, d.key]));
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const asked = new Map();
  for (const r of whole) if (r.IsPreferred && num(r.DenominatorUnweighted)) asked.set(`${r.SurveyId}|${keys.get(r.IndicatorId)}`, num(r.DenominatorUnweighted));
  // Child deaths come twice for the whole country, over five years and over ten. The regions say which of the two is theirs.
  const span = (r) => r.ByVariableLabel ?? '';
  const nation = new Map();
  for (const r of whole) if (num(r.Value) != null) { const k = `${r.SurveyId}|${keys.get(r.IndicatorId)}|${span(r)}`; nation.set(k, [...(nation.get(k) ?? []), r]); }
  /** The survey's own figure for the whole country. It is an average of the regions, so one that lies outside them cannot be right. */
  const wholeOf = (survey, t) => {
    const all = nation.get(`${survey}|${t.key}|${t.span}`) ?? [], first = all.filter((r) => r.IsPreferred);
    const list = first.length ? first : all, values = t.rows.map((x) => x.value);
    if (new Set(list.map((r) => num(r.Value))).size !== 1) return null;
    const [value, lo, hi] = [list[0].Value, list[0].CILow, list[0].CIHigh].map(num);
    return {
      fits: value >= Math.min(...values) - 0.05 && value <= Math.max(...values) + 0.05,
      figure: [value, ...(lo != null && hi != null && hi > lo ? [lo, hi] : [null, null]), num(list[0].DenominatorUnweighted)],
    };
  };
  const surveys = {};
  const by = {}; // survey → [{ key, asked, ranks: { rank → rows } }]
  rows.forEach((r, i) => {
    const key = keys.get(r.IndicatorId);
    const label = plain(r);
    if (!key || r.Value == null || !r.IsPreferred || !label) return;
    surveys[r.SurveyId] = { year: r.SurveyYear, label: `${r.SurveyYearLabel} ${r.SurveyType}` };
    const [name, id] = place(label);
    const [lo, hi] = [num(r.CILow), num(r.CIHigh)];
    const range = lo != null && hi != null && hi > lo ? [lo, hi] : [null, null];
    // Rows without a rank are other ways of dividing the country; keep them apart.
    const rank = Number(r.LevelRank) || 9;
    const n = num(r.DenominatorUnweighted);
    const tables = (by[r.SurveyId] ??= []);
    let t = tables.find((x) => x.key === key);
    if (!t) tables.push((t = { key, span: span(r), asked: asked.get(`${r.SurveyId}|${key}`) ?? null, ranks: {} }));
    const list = (t.ranks[rank] ??= []);
    // Some surveys list a region twice with the same figure.
    if (!list.some((x) => x.label === label)) list.push({ label, name, id, value: r.Value, range, n, rank, dots: /^\.*/.exec(r.CharacteristicLabel)[0].length, order: r.CharacteristicOrder ?? i });
  });

  const left = {};
  const added = {};
  const within = {};
  const odd = {};
  const out = {};
  for (const [survey, tables] of Object.entries(by)) {
    const listed = new Set(tables.flatMap((t) => Object.values(t.ranks).flat().map((r) => r.name)));
    for (const t of tables) {
      for (const l of Object.values(t.ranks)) inOrder(l);
      // One rank is one way of dividing the country. Take the one that lines up with our map; otherwise the broadest.
      t.best = Object.values(t.ranks).sort((a, b) => b.filter((x) => x.id).length - a.filter((x) => x.id).length || a[0].rank - b[0].rank)[0];
    }
    const nations = [];
    for (const rank of new Set(tables.map((t) => t.best[0].rank))) {
      const same = tables.filter((t) => t.best[0].rank === rank);
      const larger = largerRegions(tables.map((t) => t.ranks[rank]).filter(Boolean));
      const missing = missingRegions(tables, rank, larger);
      const inside = insideRegions(tables, rank);
      for (const t of same) {
        const extra = missing.size ? Object.values(t.ranks).flat().filter((x) => x.rank !== rank && missing.has(x.label)) : [];
        for (const x of extra) (added[survey] ??= new Set()).add(x.label);
        t.rows = inOrder([...t.best, ...extra]).filter((x) => !larger.has(x.label));
      }
      const twice = countedTwice(same, inside);
      for (const t of same) {
        for (const x of t.best) if (larger.has(x.label) || twice.has(x.label)) (left[survey] ??= new Set()).add(x.label);
        t.rows = t.rows.filter((x) => !twice.has(x.label));
        if (t.rows.length < 2) continue;
        // "Maritime" beside "Lomé" is Maritime without Lomé. On our map Lomé lies in Maritime, so its colour would be wrong there.
        for (const x of t.rows) if (apart[x.name] && listed.has(apart[x.name])) Object.assign(x, { name: `${x.name} (excluding ${apart[x.name]})`, id: null });
        for (const x of t.rows) if (inside.has(x.label)) (within[survey] ??= {})[x.name] = t.rows.find((r) => r.label === inside.get(x.label))?.name;
        // In two surveys of Uganda the regions hold twice as many children as the country. A number that cannot be right is left out.
        const known = t.asked && t.rows.every((x) => x.n != null);
        const share = known ? plus(t.rows.filter((x) => !inside.has(x.label))) / t.asked : 1;
        const counts = share <= 1.02;
        if (!counts) odd[survey] = Math.max(odd[survey] ?? 0, Math.round(share * 100));
        const table = { survey, ...(t.asked && { asked: t.asked }), rows: t.rows.map((x) => [x.name, x.value, x.id, ...x.range, counts ? x.n : null]) };
        (out[t.key] ??= []).push(table);
        const country = wholeOf(survey, t);
        if (country) nations.push({ table, ...country });
      }
    }
    // One figure outside its regions is a slip of the source, and only that one is left out. Two or more, and one in ten of the survey, mean that they are not what we take them for: then none is shown.
    const strange = nations.filter((x) => !x.fits).length;
    if (strange < 2 || strange * 10 < nations.length) for (const x of nations) if (x.fits) x.table.whole = x.figure;
  }
  const measures = {};
  for (const { key } of wanted) if (out[key]) measures[key] = out[key].sort((a, b) => surveys[b.survey].year - surveys[a.survey].year).slice(0, newest);
  const used = new Set(Object.values(measures).flatMap((l) => l.map((s) => s.survey)));
  // Surveys that stand far from the ones before and after them: { survey: [measure] }.
  const alone = {};
  for (const { id, key } of wanted.filter((m) => SLOW.has(m.key))) {
    const list = whole.filter((r) => r.IndicatorId === id && r.IsPreferred && num(r.Value) != null).map((r) => ({ survey: r.SurveyId, year: Number(r.SurveyId.slice(2, 6)), value: num(r.Value) }));
    for (const survey of outOfLine(list)) (alone[survey] ??= []).push(key);
  }
  const pick = (o, f = (x) => x) => Object.fromEntries(Object.entries(o).filter(([k]) => used.has(k)).map(([k, v]) => [k, f(v)]));
  // `odd` names the surveys whose regions hold more people than the whole country, in per cent.
  return { surveys: pick(surveys), measures, inside: pick(within), odd: pick(odd), alone: pick(alone), left: pick(left, (s) => [...s]), added: pick(added, (s) => [...s]) };
}

/** A country's record from an earlier refresh, without the surveys that a person has taken out since. */
export function dropSurveys(record, leaveOut) {
  const rest = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !leaveOut.has(k)));
  const measures = Object.entries(record.measures).map(([k, l]) => [k, l.filter((s) => !leaveOut.has(s.survey))]).filter(([, l]) => l.length);
  return { ...record, surveys: rest(record.surveys), measures: Object.fromEntries(measures), inside: rest(record.inside), odd: rest(record.odd), alone: rest(record.alone) };
}
