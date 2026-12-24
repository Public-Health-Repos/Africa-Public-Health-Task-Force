/**
 * The last look before the site goes live: every finished page, read the way a careful visitor would.
 *
 * Two kinds of fault:
 *  - `stop`: something nobody should ever read, such as a missing number printed as "NaN", a download that does
 *    not open or a private address. One of these and the new version is not published; the last good one stays up.
 *  - `note`: something to put right, such as one link that leads nowhere. It is listed and the site still goes out,
 *    because a wrong link on one page should not hold back an outbreak notice.
 *
 * No files and no network in here, so the rules can be tested. scripts/check-site.mjs runs them on a built site.
 */
import { byRow } from '../../src/lib/figures.ts';
import { inWords } from '../../src/lib/signs.ts';

/** Tags that sit inside a sentence. Every other tag starts a new line. */
const INLINE = /<\/?(a|b|strong|em|span|abbr|small|sup|sub|i|code|time|cite|q|mark|bdi|kbd)\b[^>]*>/gi;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
export const decode = (t) => t.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? all));

/** The words a reader sees, one block to a line. Code examples are not words. */
export function wordsOn(html) {
  const text = html.replace(/<(script|style|template|pre)\b[\s\S]*?<\/\1>/gi, '\n').replace(/<!--[\s\S]*?-->/g, '').replace(INLINE, '').replace(/<[^>]+>/g, '\n');
  return decode(text).replace(/[ \t]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim();
}
/** The words that are heard or appear on touch: picture texts, labels, tips and descriptions. */
export const hiddenWords = (html) => [...html.matchAll(/\s(?:alt|title|aria-label|data-tip|content|placeholder)="([^"]*)"/g)].map((m) => decode(m[1])).join('\n');

/** Text that means a figure or a name was missing when the page was made. */
const HOLES = /\b(?:undefined|NaN|Infinity)\b|\[object \w+\]|\bnull\b(?! (?:hypothes|result|value|finding))/;
/** Abbreviations whose first letter was made small by a rule for ordinary words. */
const BROKEN = /\b(?:hIV|tB|wHO|dTP3?|mCV[12]?|uHC|iHR|dHS|pCV3?|hPV|bCG|nTDs?|nCDs?|aIDS|aRV|uNAIDS|uN|dRC|sDGs?|iPCC|cSV)\b/;
const PLURAL = /(?<![\d.,–-])1 (?:countries|notices|measures|events|days|weeks|months|years|deaths|cases|children|models|people|members|areas|provinces)\b/;
const TWICE = /\b(the|a|an|of|in|to|and|for|is|are|by|with|on) \1\b/i;
const MARKS = /%%|,,|;;|\(\s*\)|(?<![.\s])\.\.(?!\.)|[a-z] ,|,\.|\.,(?! ?\d)(?!\w)/;
const SECRETS = /gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|\bsk-[A-Za-z0-9_-]{32,}|xox[abprs]-[A-Za-z0-9-]{20,}/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-zA-Z]{2,}/g;
/** An address that a browser runs instead of opening it. It reads such an address without spaces and invisible letters. */
const RUNS = (href) => /^(?:javascript|vbscript|data:text\/html|data:image\/svg)/i.test(decode(href).replace(/[\s\u0000-\u001f\u007f-\u00a0\u00ad\u200b-\u200f\u2028-\u202f\u2060\ufeff]/g, '')) && /^[^:]*:/.test(decode(href));

const around = (text, re) => { const m = text.match(re); if (!m) return ''; const line = text.slice(text.lastIndexOf('\n', m.index) + 1).split('\n')[0]; const at = m.index - text.lastIndexOf('\n', m.index) - 1; return line.slice(Math.max(0, at - 40), at + m[0].length + 40).trim(); };

export const RULES = {
  holes: 'No missing number or name is printed as text',
  private: 'No private address, key or password is on a page or in a download',
  code: 'No link runs a program when somebody presses it',
  downloads: 'Every download opens and has rows in it',
  figures: 'The file of each measure has every figure, sign and remark as WHO or the World Bank gives it, to the last digit',
  missing: 'Every country, disease and menu page is there',
  links: 'Every link inside the site leads to a page, and to the right place on it',
  pictures: 'Every picture and share picture is there',
  names: 'HIV, TB, WHO and other short names are written correctly',
  wording: 'No doubled words, stray marks or “1 countries”',
  basics: 'Every page has a title, a description and one main heading',
};

/**
 * @param {Map<string, string>} pages  address ('/watch/') → HTML
 * @param {Set<string>} files          every file on the site, as '/data/x.csv'
 * @param {{ base?: string, allowed?: string[], expected?: string[], skip?: string[], quoted?: string[] }} o
 *   quoted: texts we take over from a source word for word, such as WHO's notices. An e-mail address or the word
 *   "undefined" in one of them is WHO's own word. It is listed, and it never holds back the site.
 */
export function checkPages(pages, files, { base = '', allowed = [], expected = [], skip = ['/admin/', '/members/'], quoted = [] } = {}) {
  const root = base.replace(/\/$/, '');
  const theirs = quoted.map((q) => q.replace(/\s+/g, ' ')), theirMails = new Set(theirs.join('\n').match(EMAIL) ?? []);
  /** Each such word in a quoted text, with up to 20 letters on both sides. */
  const theirWords = theirs.flatMap((q) => [...q.matchAll(new RegExp(HOLES.source, 'g'))].map((m) => q.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20)));
  const stop = [], note = [];
  const add = (list, rule, page, what) => list.push({ rule, page, what });
  const ids = new Map([...pages].map(([p, t]) => [p, [...t.matchAll(/\sid="([^"]+)"/g)].map((m) => decode(m[1]))]));
  const count = { pages: 0, short: 0, links: 0, pictures: 0 };

  /** Where an address leads: '' when all is well, otherwise what is wrong with it. */
  const wrong = (from, href) => {
    let [path, frag = ''] = href.split('#');
    path = path.split('?')[0];
    if (!path) path = from;
    else if (path.startsWith('/')) {
      if (root && !(path === root || path.startsWith(`${root}/`))) return 'leaves the site’s own address';
      path = path.slice(root.length) || '/';
    } else path = new URL(path, `https://site${from}`).pathname;
    try { path = decodeURI(path); } catch { /* keep it as it is written */ }
    if (pages.has(path)) return frag && !/^[!:]/.test(frag) && !ids.get(path).includes(decodeURIComponent(frag)) ? 'the place on that page does not exist' : '';
    if (files.has(path)) return '';
    return pages.has(`${path}/`) ? '' : 'there is no such page';
  };

  for (const [page, html] of pages) {
    const own = (list, rule, what) => add(list, rule, page, what);
    const mails = [...new Set((html.match(EMAIL) ?? []).filter((m) => !allowed.includes(m.toLowerCase())))], ours = mails.filter((m) => !theirMails.has(m));
    if (ours.length) own(stop, 'private', `${ours.length} address${ours.length > 1 ? 'es' : ''} that should not be public`);
    if (ours.length < mails.length) own(note, 'private', 'an e-mail address in words we quote from a source');
    if (SECRETS.test(html)) own(stop, 'private', 'something that looks like a key or password');
    const runs = [...html.matchAll(/<[a-z][^>]*?\s(?:href|xlink:href|action|formaction)=(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2]).find(RUNS);
    if (runs) own(stop, 'code', `a link to ${decode(runs).slice(0, 40)}`);
    if (skip.some((s) => page.startsWith(s))) continue;
    const forward = html.match(/http-equiv="refresh" content="[^"]*url=([^"]+)"/i);
    if (forward) {
      count.short++;
      const bad = wrong(page, decode(forward[1]));
      if (bad) own(note, 'links', `${decode(forward[1])}: ${bad}`);
      continue;
    }
    count.pages++;
    const seen = wordsOn(html), heard = hiddenWords(html);
    for (const text of [seen, heard]) {
      const without = theirWords.reduce((t, w) => t.split(w).join(' '), text);
      if (HOLES.test(without)) own(stop, 'holes', around(without, HOLES));
      else if (HOLES.test(text)) own(note, 'wording', `an odd word in a text we quote from a source: ${around(text, HOLES)}`);
      if (BROKEN.test(text)) own(note, 'names', around(text, BROKEN));
    }
    for (const re of [PLURAL, TWICE, MARKS]) if (re.test(seen)) own(note, 'wording', around(seen, re));
    if (!/<title>[^<]+<\/title>/.test(html)) own(note, 'basics', 'no title');
    if (!/<meta name="description" content="[^"]+"/.test(html)) own(note, 'basics', 'no description');
    const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
    if (h1 !== 1) own(note, 'basics', `${h1} main headings`);
    const double = [...new Set(ids.get(page).filter((x, i, a) => a.indexOf(x) !== i))];
    if (double.length) own(note, 'links', `two places on this page share the name ${double.slice(0, 3).join(', ')}`);
    for (const href of new Set([...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => decode(m[1])))) {
      if (/undefined|NaN|\[object|=null\b/.test(href)) own(stop, 'holes', `a link to ${href}`);
      if (/^[a-z][a-z\d+.-]*:/i.test(href)) continue;
      count.links++;
      const bad = wrong(page, href);
      if (bad) own(note, 'links', `${href}: ${bad}`);
    }
    const site = html.match(/<link rel="canonical" href="(https?:\/\/[^/"]+)/)?.[1];
    const shared = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    const pictures = [...html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map((m) => decode(m[1]));
    if (shared && site && shared.startsWith(site)) pictures.push(decode(shared).slice(site.length));
    for (const src of new Set(pictures)) {
      if (/^(https?:|data:|blob:)/.test(src)) continue;
      count.pictures++;
      const bad = wrong(page, src);
      if (bad) own(note, 'pictures', `${src}: ${bad}`);
    }
  }
  for (const p of expected) if (!pages.has(p) && !files.has(p)) add(stop, 'missing', p, 'this page was not made');
  // One wrong link is a slip. Many mean that something under all pages broke.
  const broken = note.filter((x) => x.rule === 'links').length;
  if (count.links && broken > 20 && broken / count.links > 0.01) add(stop, 'links', '/', `${broken} of ${count.links} links lead nowhere`);
  return { stop, note, count };
}

/** The same fault on many pages is one fault: it is listed once, with the first page and how many there are. */
export function grouped(list) {
  const by = new Map();
  for (const x of list) { const k = `${x.rule}|${x.what}`; const had = by.get(k); if (had) had.pages++; else by.set(k, { ...x, pages: 1 }); }
  return [...by.values()].sort((a, b) => b.pages - a.pages);
}

/** One download. Returns what is wrong with it, or ''. */
export function checkDownload(name, text) {
  if (SECRETS.test(text)) return 'something that looks like a key or password';
  if (name.endsWith('.json')) {
    try { const j = JSON.parse(text); return j == null || (typeof j === 'object' && !Object.keys(j).length) ? 'it is empty' : ''; } catch { return 'it does not open'; }
  }
  if (name.endsWith('.csv')) {
    const lines = text.split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
    if (lines.length < 2) return 'it has no rows';
    const hole = lines.findIndex((l) => /(^|,)"?(undefined|NaN|Infinity|null|\[object \w+\])"?(,|$)/.test(l));
    if (hole >= 0) return `row ${hole + 1} has a missing figure printed as text`;
    const cells = (l) => (l.replace(/"(?:[^"]|"")*"/g, 'x').match(/,/g) ?? []).length + 1;
    const wide = cells(lines[0]);
    const odd = lines.findIndex((l) => (l.match(/"/g) ?? []).length % 2 === 0 && cells(l) !== wide);
    return odd > 0 ? `row ${odd + 1} has ${cells(lines[odd])} columns, the first has ${wide}` : '';
  }
  return '';
}

const cellsOf = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replaceAll('""', '"'));
/**
 * Is a measure's file the same as the copy we keep of the publisher's figures, row by row: every figure and range to the
 * last digit, every sign for a limit, every remark and the word for the sex? `kept` is the measure as it stands in
 * src/data/generated/, and `everyone` the word for its main rows. Says what is different, or nothing.
 */
export function checkFigures(name, text, kept, everyone = 'both') {
  const m = byRow(kept);
  if (name.endsWith('.json')) {
    const j = JSON.parse(text);
    return ['series', 'range', 'signs', 'remarks', 'bySex', 'rangeBySex', 'signsBySex', 'remarksBySex'].filter((k) => JSON.stringify(j[k]) !== JSON.stringify(m[k])).map((k) => `${k} is not what we keep`)[0] ?? '';
  }
  const [head, ...rows] = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/).map(cellsOf);
  const [iso, year, sex, ...at] = ['iso3', 'year', 'sex', 'value', 'low', 'high', 'value_is', 'low_is', 'high_is', 'remark'].map((c) => head.indexOf(c));
  const ours = new Map();
  for (const [s, series, range, signs, remarks] of [
    [everyone, m.series, m.range, m.signs, m.remarks],
    ...['F', 'M'].map((k) => [k === 'F' ? 'female' : 'male', m.bySex?.[k], m.rangeBySex?.[k], m.signsBySex?.[k], m.remarksBySex?.[k] ?? m.remarks]),
  ]) {
    const row = (c, y) => ours.get(`${c} ${y} ${s}`);
    for (const [c, list] of Object.entries(series ?? {})) for (const [y, v] of list) ours.set(`${c} ${y} ${s}`, [v, '', '', '', '', '', '']);
    for (const [c, list] of Object.entries(range ?? {})) for (const [y, ...ends] of list) row(c, y)?.splice(1, 2, ...ends);
    for (const [c, list] of Object.entries(signs ?? {})) for (const [y, ...three] of list) row(c, y)?.splice(3, 3, ...three.map((x) => inWords(x) ?? ''));
    for (const [said, by] of remarks ?? []) for (const [c, years] of Object.entries(by)) for (const y of years) row(c, y)?.splice(6, 1, said);
  }
  for (const r of rows) {
    const id = `${r[iso]} ${r[year]} ${r[sex]}`, want = ours.get(id), have = at.map((k) => r[k] ?? '');
    if (!want) return `${id} is not in what we keep`;
    if (have.join('|') !== want.join('|')) return `${id} says ${have.filter(Boolean).join(', ')}, and we keep ${want.filter((x) => x !== '').join(', ')}`;
    ours.delete(id);
  }
  return ours.size ? `${ours.size} figures are missing, such as ${[...ours.keys()][0]}` : '';
}
