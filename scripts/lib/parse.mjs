/**
 * Reading what the sources send us. Everything here is a plain function with no
 * network access, so every rule can be tested (tests/parse.test.mjs).
 */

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

/**
 * Reads WHO's Disease Outbreak News into two lists.
 *   items  notices whose headline names an African country or the African Region
 *   wider  notices about many countries, or another continent, whose text names an
 *          African country. They carry WHO's own sentence and are never counted.
 */
export function readNotices(rows, countries, now = Date.now()) {
  const find = countryFinder(countries);
  const disease = diseaseReader(countries);
  // A rolling two-year window. Older notices are sometimes re-dated in bulk by
  // the source, which would otherwise show up as a false surge.
  const cutoff = new Date(now - 730 * 86_400_000).toISOString();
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
    // Every sentence that names an African country, summary first, without repeats.
    const quote = () => {
      const seen = new Set();
      const covered = new Set();
      const out = [];
      const all = [...short, ...sentences(overview)];
      // Plain sentences first; one that carries a table or figure caption only if nothing else names the country.
      const plain = all.filter((s) => !/\b(table|figure)\s*\d/i.test(s));
      for (const s of [...plain, ...all.filter((s) => !plain.includes(s)).map((s) => s.replace(caption, ''))]) {
        const named = find(s);
        if (!named.length || seen.has(s)) continue;
        seen.add(s);
        // Keep a sentence only when it names a country not already quoted.
        if (!named.some((c) => !covered.has(c))) continue;
        named.forEach((c) => covered.add(c));
        out.push({ text: clip(s, 420), countries: named });
      }
      return { quotes: out.slice(0, 6), named: [...covered] };
    };
    if (iso.length || regional) {
      const item = { ...base, countries: iso, regional, summary: clip(summary, 360) };
      // A notice for the whole region names its countries in the text, not the headline. WHO's summary lists the
      // countries with cases. The longer text is read only when the summary names none.
      if (!iso.length) {
        const about = (list) => [...new Set(list.flatMap((s) => find(s.replace(NEXT_DOOR, ' '))))];
        const named = about(short);
        const all = named.length ? named : about(sentences(overview));
        if (all.length) item.named = all;
      }
      // Outbreaks that WHO's summary says have been declared over: the country in that sentence, or the one in the headline.
      const over = [...new Set(short.filter((s) => ENDED.test(s)).flatMap((s) => (find(s).length ? find(s) : iso)))];
      if (over.length) item.over = over;
      const count = readCount(short, base.date, find, iso);
      if (count) item.count = count;
      items.push(item);
      continue;
    }
    const { quotes, named } = quote();
    if (named.length) wider.push({ ...base, named, quotes });
  }
  // WHO's list is in order of the last upload. Ours is in order of the day each notice came out.
  const newest = (a, b) => b.date.localeCompare(a.date);
  return { items: items.sort(newest), wider: wider.sort(newest), inWindow };
}

// ------------------------------------------------------------------ WHO indicators

const SEXES = { SEX_BTSX: 'B', SEX_FMLE: 'F', SEX_MLE: 'M' };

/**
 * Turns WHO's rows for one indicator into one value per country, year and sex.
 *
 * It stops with an error when WHO returns several different values for the same
 * country, year and sex. That means the figures are split by something else (an
 * age group, a place of residence) and we have not asked for the total.
 */
export function readIndicator(rows, ind, isos) {
  const out = { B: {}, F: {}, M: {} };
  const range = {};
  const clash = [];
  let sourceUpdated = '';
  for (const r of rows) {
    if (!isos.has(r.SpatialDim) || r.NumericValue == null) continue;
    if (ind.maxYear && r.TimeDim > ind.maxYear) continue;
    const s = ind.sex ? SEXES[r.Dim1] : 'B';
    if (!s) continue;
    const years = (out[s][r.SpatialDim] ??= new Map());
    const value = round(r.NumericValue, 2);
    if (years.has(r.TimeDim) && Math.abs(years.get(r.TimeDim) - value) > 0.011) clash.push(`${r.SpatialDim} ${r.TimeDim}`);
    years.set(r.TimeDim, value);
    if (s === 'B' && r.Low != null && r.High != null && r.Low <= r.NumericValue + 1e-9 && r.High >= r.NumericValue - 1e-9 && r.High > r.Low) {
      (range[r.SpatialDim] ??= new Map()).set(r.TimeDim, [round(r.Low, 2), round(r.High, 2)]);
    }
    // WHO stamps each value with the date it last changed; keep the newest.
    const changed = r.Date ? new Date(r.Date).toISOString().slice(0, 10) : '';
    if (changed > sourceUpdated) sourceUpdated = changed;
  }
  if (clash.length) throw new Error(`${ind.code}: several different values for the same country and year (${clash.slice(0, 3).join(', ')}${clash.length > 3 ? ` and ${clash.length - 3} more` : ''}); a breakdown is not fixed`);
  const tidy = (m) => Object.fromEntries(Object.entries(m).map(([iso, ys]) => [iso, [...ys.entries()].sort((a, b) => a[0] - b[0])]));
  const ranges = Object.fromEntries(Object.entries(range).map(([iso, ys]) => [iso, [...ys.entries()].sort((a, b) => a[0] - b[0]).map(([y, [lo, hi]]) => [y, lo, hi])]));
  return { series: tidy(out.B), F: tidy(out.F), M: tidy(out.M), range: ranges, sourceUpdated };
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
    countries[iso] = { total: scored.map((y) => [y, years[y].total]), capYear: last, caps };
  }
  return { countries, latestYear, corrected, offTotal };
}

// ------------------------------------------------------------------ Rainfall

/** One city's daily rain. A day the source has no figure for stays empty; it is never shown as dry. */
export const readRain = (daily) => daily.time.map((t, k) => [t, daily.precipitation_sum[k] ?? null]);
