#!/usr/bin/env node
/**
 * Before the site is published, a browser opens it and uses every tool once, the way a reader does.
 *
 *   node scripts/press-buttons.mjs [folder] [--base /address/of/the/site/] [--only "part of a tool's name"]
 *
 * The other check (scripts/check-site.mjs) reads the finished pages. This one sees what happens after a press.
 * It looks for: a script that stops, "NaN" or "undefined" on the screen, a title or an answer that stays empty,
 * a request on our own site that fails, and a page wider than its screen. Every tool is used on a phone (390x844,
 * by touch, for a reader who asks for less motion) and on a laptop (1280x800, by mouse, with motion). The menu is
 * also opened on a phone that is held sideways, where little of the page can be seen.
 *
 * A failure is tried twice more on a fresh page, so that a slow moment does not stop the site. Only a failure that
 * comes all three times counts: the script then ends with an error, and the last good version stays online. When no
 * browser can be started the script says so and ends well, because that must never stop the daily refresh.
 *
 * Requests to other sites are blocked. The forms are filled in, but nothing is sent.
 */
import http from 'node:http';
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { cpus } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// ------------------------------------------------------------------ What counts as broken (tests/press-buttons.test.mjs)

/** Text that means a number or a name was missing. scripts/lib/pagecheck.mjs holds the finished pages to the same rule. */
const HOLES = /NaN|\bundefined\b|\bInfinity\b|\[object\b|\bnull\b(?! (?:hypothes|result|value|finding))/;

/** The words around the first hole in a text, or '' when the text is whole. */
export function broken(text) {
  const m = HOLES.exec(text ?? '');
  if (!m) return '';
  const from = Math.max(text.lastIndexOf('\n', m.index) + 1, m.index - 50), line = text.indexOf('\n', m.index);
  return text.slice(from, Math.min(line < 0 ? text.length : line, m.index + m[0].length + 50)).trim();
}
/** Does a text say anything? A dash or a percent sign alone does not. */
export const says = (text) => /[\p{L}\p{N}]/u.test(text ?? '');

/**
 * One look at a page, judged.
 * @param {{ title?: string, words?: string, labels?: string[], answers?: Record<string, string>, wide?: number }} seen
 *   `words`: all that can be read. `labels`: what is heard or appears on touch. `answers`: what a tool should have said, by name.
 *   `wide`: how many pixels the page is wider than its screen.
 * @returns {string[]} what is wrong, in plain words. Empty when all is well.
 */
export function judge({ title, words = '', labels = [], answers = {}, wide = 0 }) {
  const wrong = [];
  if (title !== undefined && !says(title)) wrong.push('the page has no title');
  const holes = [...new Set([words, ...labels].map(broken).filter(Boolean))];
  for (const hole of holes.slice(0, 3)) wrong.push(`“${hole}” is on the page`);
  if (holes.length > 3) wrong.push(`${holes.length - 3} more texts like that`);
  for (const [name, text] of Object.entries(answers)) {
    if (!says(text)) wrong.push(`${name} is empty`);
    else if (broken(text)) wrong.push(`${name} reads “${broken(text)}”`);
  }
  if (wide > 1) wrong.push(`the page is ${Math.round(wide)} px wider than its screen`);
  return wrong;
}

/** Measles in one school: only children who are not protected can catch it. Returns what is wrong with "44 caught measles of 40 not protected". */
export function schoolFault(text) {
  const found = [...(text ?? '').matchAll(/([\d,]+)\s+caught measles\s+of ([\d,]+) not protected/g)];
  if (!found.length) return 'the number who caught measles is missing';
  const over = found.find(([, ill, open]) => Number(ill.replaceAll(',', '')) > Number(open.replaceAll(',', '')));
  return over ? `${over[1]} caught measles, but only ${over[2]} were not protected` : '';
}

/** What a tool's tries add up to. Each try is a list of what went wrong. One clean try is enough. */
export function verdict(tries) {
  if (tries.some((t) => !t.length)) return tries.length > 1 ? 'unsteady' : 'good';
  return tries.length < TRIES ? 'again' : 'broken';
}
const TRIES = 3;

// ------------------------------------------------------------------ A small server for the finished site

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf' };

/** Serves a folder the way GitHub Pages does: under its base address, folders by their index.html, and 404.html for the rest. */
export function serve(folder, base = '/') {
  const root = `/${base.replace(/^\/|\/$/g, '')}/`.replace('//', '/');
  const answer = (req, res) => {
    const send = (status, file, head = {}) => {
      res.writeHead(status, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=60', ...head });
      res.end(req.method === 'HEAD' || !existsSync(file) ? undefined : readFileSync(file));
    };
    const missing = () => send(404, join(folder, '404.html'));
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://site').pathname); } catch { return missing(); }
    if (!path.startsWith(root) || path.split('/').includes('..')) return missing();
    const file = join(folder, path.slice(root.length));
    if (!existsSync(file)) return missing();
    if (!statSync(file).isDirectory()) return send(200, file);
    if (!path.endsWith('/')) { res.writeHead(301, { location: `${encodeURI(path)}/` }); return res.end(); }
    return existsSync(join(file, 'index.html')) ? send(200, join(file, 'index.html')) : missing();
  };
  return new Promise((ready) => {
    const server = http.createServer(answer).listen(0, '127.0.0.1', () => ready({ origin: `http://127.0.0.1:${server.address().port}`, root, stop: () => { server.closeAllConnections(); server.close(); } }));
  });
}

// ------------------------------------------------------------------ The two readers

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' },
  laptop: { viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' },
  // Only for the tools that ask for it.
  'phone held sideways': { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' },
};
/** Something a reader could not do. Its message is what the report says. */
class Fault extends Error {}
/** How long an answer may take, how long one tool may take, and how long the whole run may take, in milliseconds. */
const WAIT = 8000, TOOL = 120_000, LIMIT = 8 * 60_000;
/** Waits for something, but never longer than `ms`: a page that is stuck must not hold up the publishing. */
const within = (ms, work, late) => { let timer; return Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Fault(late)), ms); })]).finally(() => clearTimeout(timer)); };

/** Runs in every page before its own scripts: collects broken text the moment it is written, also when it is gone again a moment later. */
function watch(holes) {
  const test = new RegExp(holes), NAMES = ['aria-label', 'aria-valuetext', 'data-tip', 'title', 'alt', 'placeholder'];
  const found = [];
  /** Only what a reader can see or hear counts: a hidden button may hold anything. */
  const seen = (e) => !!e && (e.checkVisibility?.({ visibilityProperty: true }) ?? true);
  const note = (text, e) => { if (text && found.length < 50 && test.test(text) && seen(e)) found.push(text.length > 400 ? text.slice(Math.max(0, text.search(test) - 80), text.search(test) + 120) : text); };
  const names = (e) => { for (const n of NAMES) note(e.getAttribute(n), e); };
  addEventListener('DOMContentLoaded', () => new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') note(m.target.data, m.target.parentElement);
      else if (m.type === 'attributes') note(m.target.getAttribute(m.attributeName), m.target);
      else for (const n of m.addedNodes) {
        if (n.nodeType === 3) { note(n.data, n.parentElement); continue; }
        if (n.nodeType !== 1 || /^(SCRIPT|STYLE|LINK)$/.test(n.nodeName)) continue;
        if (test.test(n.textContent)) note(n.innerText ?? n.textContent, n);
        names(n);
        n.querySelectorAll('[aria-label], [data-tip], [title], [alt]').forEach(names);
      }
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NAMES }));
  window.print = () => {};
  const rest = (ms) => new Promise((f) => setTimeout(f, ms));
  window.pressing = {
    rest,
    /** Waits until a test is true. Returns whether it came true in time. */
    async until(ok, ms = 6000) { for (const end = Date.now() + ms; Date.now() < end; await rest(4)) if (ok()) return true; return false; },
    seen,
    set(e, value, ...events) { e.value = value; for (const name of events) e.dispatchEvent(new Event(name, { bubbles: true })); },
    look: (screen) => ({
      title: document.title, words: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - screen,
      labels: [...found.splice(0), ...[...document.querySelectorAll('[aria-label], [aria-valuetext], [data-tip], [title], [alt]')].flatMap((e) => NAMES.map((n) => e.getAttribute(n)).filter((t) => t && test.test(t) && seen(e)))],
    }),
  };
}

/** Why a press did not work, in plain words, from the browser's long report. */
const why = (e) => { const m = String(e.message); return /intercepts pointer events/.test(m) ? 'something lies on top of it' : /not visible/.test(m) ? 'it cannot be seen' : /not enabled/.test(m) ? 'it is switched off' : /not stable/.test(m) ? 'it keeps moving' : /outside of the viewport/.test(m) ? 'it is off the screen' : /waiting for/.test(m) ? 'it is not there' : m.split('\n')[0]; };

/** One reader with a fresh browser of their own uses one tool. Returns what went wrong. */
async function visit(browser, size, site, tool) {
  const wrong = [], phone = size !== 'laptop', allowed = [];
  const add = (text) => { if (!wrong.includes(text) && wrong.length < 12) wrong.push(text); };
  const context = await browser.newContext({ ...SIZES[size], serviceWorkers: 'block' });
  try {
    await context.addInitScript(watch, HOLES.source);
    await context.route((url) => url.origin !== site.origin, (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(WAIT);
    const short = (url) => decodeURI(url.slice(site.origin.length));
    const ours = (url) => url.startsWith(site.origin) && !allowed.some((a) => a.test(short(url)));
    page.on('pageerror', (e) => add(`a script stopped: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) add(`the browser reports: ${m.text().split('\n')[0].slice(0, 200)}`); });
    page.on('response', (r) => { if (r.status() >= 400 && ours(r.url())) add(`${short(r.url())} answered with error ${r.status()}`); });
    page.on('requestfailed', (r) => { if (ours(r.url()) && r.failure()?.errorText !== 'net::ERR_ABORTED') add(`${short(r.url())} did not load`); });
    const at = (what) => (typeof what === 'string' ? page.locator(what) : what).first();
    const t = {
      page, phone, dist: site.folder, root: site.root,
      /** Notes something that is wrong, unless `ok`. */
      expect(ok, text) { if (!ok) add(text); return ok; },
      /** Failures that belong to this tool, such as the answer to a wrong address. */
      allow(re) { allowed.push(re); },
      async look(when) { for (const w of judge(await page.evaluate((w) => window.pressing.look(w), SIZES[size].viewport.width))) add(`${w} ${when}`); },
      async open(path, when = `on ${path}`) {
        await page.goto(site.origin + site.root + path.slice(1), { waitUntil: 'load' });
        await page.evaluate(() => new Promise((f) => requestAnimationFrame(() => setTimeout(f, 0))));
        await t.look(when);
      },
      async press(what, name) {
        try {
          // A button that only looks unready can still be pressed, and has to answer.
          const force = (await at(what).getAttribute('aria-disabled')) === 'true';
          await (phone ? at(what).tap({ force }) : at(what).click({ force }));
        } catch (e) { throw new Fault(`${name} could not be pressed: ${why(e)}`); }
      },
      async choose(what, label) { try { await at(what).selectOption({ label }); } catch (e) { throw new Fault(`“${label}” could not be chosen: ${why(e)}`); } },
      async type(what, text, name) { try { await at(what).fill(text); } catch (e) { throw new Fault(`nothing could be typed in ${name}: ${why(e)}`); } },
      /** Moves a slider to a part of its length: 0 is the start, 1 the end. */
      async slide(what, part, name) {
        try {
          await at(what).evaluate((e, part) => { const lo = +(e.min || 0), hi = +(e.max || 100); window.pressing.set(e, String(lo + (hi - lo) * part), 'input', 'change'); }, part);
        } catch (e) { throw new Fault(`${name} could not be moved: ${why(e)}`); }
      },
      async until(name, test, arg) { try { await page.waitForFunction(test, arg, { polling: 30 }); } catch { throw new Fault(`${name} did not come within ${WAIT / 1000} seconds`); } },
      /** The words a reader sees in a place. Notes it when there are none. */
      async says(name, what) {
        const text = await at(what).evaluate((e) => (window.pressing.seen(e) ? e.innerText : ''), undefined, { timeout: 2000 }).catch(() => '');
        for (const w of judge({ answers: { [name]: text } })) add(w);
        return text.replace(/\s+/g, ' ').trim();
      },
      /** Presses a link and waits for its page. */
      async follow(what, name) {
        const from = page.url();
        await t.press(what, name);
        try { await page.waitForURL((u) => u.href !== from, { waitUntil: 'load' }); } catch { throw new Fault(`${name} does not lead anywhere`); }
        await t.says(`the heading of the page behind ${name}`, 'main h1');
        await t.look(`behind ${name}`);
      },
    };
    await within(TOOL, tool.use(t), `it did not come to an end within ${TOOL / 60_000} minutes`);
  } catch (e) {
    if (!browser.isConnected()) throw e;
    add(e instanceof Fault ? e.message : `it could not be used: ${String(e.message).split('\n')[0]}`);
  } finally { await within(5000, context.close(), '').catch(() => {}); }
  return wrong;
}

// ------------------------------------------------------------------ The tools, one by one

/** The finished pages that hold something, one of each kind: one country, one disease, one briefing. */
function pagesWith(folder, test) {
  const kinds = new Map();
  (function walk(dir, path) {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory()) { if (!/^(_astro|admin|members)$/.test(f.name)) walk(join(dir, f.name), `${path}${f.name}/`); continue; }
      if (f.name !== 'index.html') continue;
      const kind = path.replace(/^(\/watch\/countries\/|\/watch\/diseases\/|\/(?:briefings|breakthroughs|notes|research|videos|task-force)\/)[^/]+\//, '$1…/');
      if (kinds.has(kind)) continue;
      const html = readFileSync(join(dir, f.name), 'utf8');
      if (!/http-equiv="refresh"/.test(html) && test(html)) kinds.set(kind, path);
    }
  })(folder, '/');
  return [...kinds.values()].sort();
}

/** In the page: chooses all countries of a list one after another and reads the answer to each. */
const everyCountry = async ([list, head, box]) => {
  const { until, seen } = window.pressing, select = document.querySelector(list), out = {};
  for (const o of [...select.options].filter((o) => o.value)) {
    select.value = o.value;
    select.form.requestSubmit();
    const came = await until(() => document.querySelector(head)?.textContent.includes(o.text));
    const place = document.querySelector(box);
    out[`the answer for ${o.text}`] = came && seen(place) ? place.innerText.replace(document.querySelector(head).innerText, '') : '';
  }
  return out;
};
const all54 = (t, answers) => { t.expect(Object.keys(answers).length === 54, `the list has ${Object.keys(answers).length} countries, not 54`); for (const w of judge({ answers })) t.expect(false, w); };

const TOOLS = [
  {
    name: 'Home: choose a country, “Show me”',
    async use(t) {
      await t.open('/');
      await t.choose('#home-country', 'Zambia');
      await t.press('.h-find .cpick .btn', '“Show me”');
      await t.until('the answer for Zambia', () => document.querySelector('[data-answer] h2')?.textContent.includes('Zambia'));
      await t.says('the answer for Zambia', '[data-answer] ul');
      await t.look('after “Show me”');
      if (t.phone) all54(t, await t.page.evaluate(everyCountry, ['#home-country', '[data-answer] h2', '[data-answer]']));
      await t.look('after all countries');
    },
  },
  {
    name: 'Today: choose a country',
    async use(t) {
      await t.open('/watch/');
      await t.choose('#your-country', 'Kenya');
      await t.press('[data-yours] .cpick .btn', '“Show”');
      await t.until('the answer for Kenya', () => document.querySelector('[data-yours-says] .yours-name')?.textContent.includes('Kenya'));
      await t.says('the answer for Kenya', '.yours-facts');
      if (t.phone) all54(t, await t.page.evaluate(everyCountry, ['#your-country', '.yours-name', '[data-yours-says]']));
      await t.look('after all countries');
    },
  },
  {
    name: 'Menu',
    on: ['phone', 'laptop', 'phone held sideways'],
    async use(t) {
      await t.open('/watch/climate/');
      if (t.phone) await t.press('.menu > summary', '“Menu”');
      const groups = t.page.locator(t.phone ? '.menu details.group' : '.nav.desktop details.group'), n = await groups.count();
      t.expect(n > 2, `the menu has ${n} parts`);
      let link;
      for (let i = 0; i < n; i++) {
        const group = groups.nth(i), name = `“${(await group.locator('summary b, summary').first().innerText()).trim()}” in the menu`;
        if (!(await group.evaluate((d) => d.open))) await t.press(group.locator('summary'), name);
        link = group.locator('a:visible').last();
        t.expect(await link.count(), `${name} opens without any page in it`);
      }
      await t.look('with the menu open');
      await t.follow(link, 'the last page in the menu');
    },
  },
  {
    name: 'Search: three words and a word that is not there',
    async use(t) {
      await t.open('/');
      await t.press('[data-search-open]:visible', 'the search button');
      await t.until('the search', () => document.querySelector('#search[open] [data-s-results] a'));
      for (const word of ['malaria', 'tb zambia', 'rain']) {
        await t.type('#search input', word, 'the search box');
        const links = await t.page.locator('#search [data-s-results] a').evaluateAll((list) => list.map((a) => a.href));
        t.expect(links.length, `“${word}” finds nothing`);
        await t.page.evaluate((links) => Promise.all(links.map((l) => fetch(l, { method: 'HEAD' }))), links);
        await t.look(`after looking for “${word}”`);
      }
      await t.type('#search input', 'qqxyz', 'the search box');
      await t.says('the answer to a word that is not there', '#search [data-s-says]');
      await t.type('#search input', 'malaria', 'the search box');
      await t.follow('#search [data-s-results] a', 'the first result for malaria');
    },
  },
  {
    name: 'Draw your guess: one question, then the next',
    async use(t) {
      await t.open('/watch/guess/');
      const first = await t.says('the question', '[data-g-ask]');
      await t.press('[data-g-show]', '“Show what happened”');
      await t.says('the answer to a press before drawing', '[data-g-say]');
      if (t.phone) await t.slide('[data-g-end]', 0.6, 'the slider');
      else {
        await t.page.locator('[data-g-area]').scrollIntoViewIfNeeded();
        const from = await t.page.locator('[data-g-grab]').boundingBox(), area = await t.page.locator('[data-g-area]').boundingBox();
        const x = from.x + from.width / 2, y = from.y + from.height / 2;
        await t.page.mouse.move(x, y);
        await t.page.mouse.down();
        await t.page.mouse.move(area.x + area.width - 3, y + 25, { steps: 12 });
        await t.page.mouse.up();
      }
      t.expect((await t.page.locator('[data-g-show]').getAttribute('aria-disabled')) === 'false', 'the drawn line does not count as finished');
      await t.press('[data-g-show]', '“Show what happened”');
      await t.until('the answer', () => document.querySelector('[data-guess]').dataset.phase === 'shown');
      await t.says('the answer', '[data-g-say]');
      t.expect(await t.page.locator('[data-g-friend]').isVisible(), 'there is no button to pass the question on');
      await t.look('after the answer');
      await t.press('[data-g-next]', '“Next question”');
      const second = await t.says('the second question', '[data-g-ask]');
      t.expect(second !== first, '“Next question” shows the same question again');
      await t.look('after “Next question”');
    },
  },
  {
    name: 'Draw your guess: every question for all 54 countries',
    on: ['phone'],
    async use(t) {
      await t.open('/watch/guess/');
      const answers = await t.page.evaluate(async () => {
        const { until, set } = window.pressing, $ = (s) => document.querySelector(s), out = {}, root = $('[data-guess]'), list = $('[data-g-place]');
        for (const o of [...list.options]) {
          set(list, o.value, 'change');
          await until(() => root.dataset.phase === 'draw' && !/^Loading/.test($('[data-g-say]').textContent) && (!o.value || $('[data-g-of]').textContent.endsWith(`in ${o.text}`) || $('[data-g-of]').textContent.includes(o.text)));
          for (let i = 0, n = document.querySelectorAll('[data-g-dots] button').length; i < n; i++) {
            document.querySelectorAll('[data-g-dots] button')[i].click();
            const slider = $('[data-g-end]');
            set(slider, String(+slider.max * 0.4), 'input');
            $('[data-g-show]').click();
            out[`the answer to “${$('[data-g-ask]').textContent}” in ${o.text}`] = root.dataset.phase === 'shown' ? $('[data-g-say]').innerText : '';
          }
        }
        return out;
      });
      t.expect(Object.keys(answers).length > 54 * 5, `only ${Object.keys(answers).length} questions could be answered`);
      for (const w of judge({ answers })) t.expect(false, w);
      await t.look('after all countries');
    },
  },
  {
    name: 'Road to 2030: every country and goal, each goal played once', long: 3,
    async use(t) {
      await t.open('/watch/outlook/');
      if (t.phone) {
        // All countries with all goals, by the two choices on the page.
        const [count, bad] = await t.page.evaluate(async (screen) => {
          const { until, set } = window.pressing, root = document.getElementById('outlook'), $ = (n) => root.querySelector(`[data-o="${n}"]`), bad = [];
          const list = $('country'), goals = [...$('goals').querySelectorAll('button[data-key]')], places = [...list.options].map((o) => [o.value, o.text]);
          let count = 0;
          for (const g of goals) {
            g.click();
            for (const [iso, name] of places) {
              set(list, iso, 'change');
              const came = await until(() => !root.hasAttribute('aria-busy') && $('title').textContent.startsWith(name));
              const none = !$('empty').hidden, text = (none ? [$('empty')] : [$('odds'), $('word'), $('says')]).map((e) => e.innerText.trim());
              count++;
              const wrong = !came ? 'the name of the country does not come' : text.some((x) => !x) ? (none ? 'no reason why there is no answer' : 'the answer is empty') : none && /could not be loaded/.test(text[0]) ? 'it could not be loaded' : document.documentElement.scrollWidth > screen + 1 ? 'the page is wider than its screen' : '';
              if (wrong) bad.push(`${name}, ${g.firstChild.textContent.trim()}: ${wrong}`);
            }
          }
          return [[places.length, goals.length, count], bad];
        }, 390);
        t.expect(count[0] === 54 && count[1] >= 11 && count[2] === count[0] * count[1], `${count[0]} countries and ${count[1]} goals were tried, not 54 and 11`);
        for (const b of bad.slice(0, 5)) t.expect(false, b);
        t.expect(bad.length <= 5, `${bad.length} of ${count[2]} countries and goals have no answer and no reason`);
        await t.look('after all countries and goals');
      }
      const { goals, places } = JSON.parse(await t.page.locator('#outlook-data').textContent());
      for (const [i, g] of goals.entries()) {
        // The laptop comes by address, as from a link that somebody shared.
        const place = places[(i * 5 + 3) % places.length];
        if (!t.phone) await t.open(`/watch/outlook/?c=${place.iso.toLowerCase()}&m=${g.key}`, `for ${place.name}, ${g.short}`);
        else await t.press(`[data-o="goals"] [data-key="${g.key}"]`, `“${g.short}”`);
        await t.until(`the title for ${g.short}`, ([name, phone]) => { const r = document.getElementById('outlook'); return !r.hasAttribute('aria-busy') && (phone || r.querySelector('[data-o="title"]').textContent.startsWith(name)); }, [place.name, t.phone]);
        // Some countries have no answer for a goal: play it for the first that has one.
        const can = await t.page.evaluate(async () => {
          const { until, set } = window.pressing, root = document.getElementById('outlook'), list = root.querySelector('[data-o="country"]');
          for (const o of [...list.options]) { if (!root.classList.contains('ol-none')) return true; set(list, o.value, 'change'); await until(() => !root.hasAttribute('aria-busy')); }
          return false;
        });
        if (!t.expect(can, `no country has an answer for ${g.short}`)) continue;
        await t.press('[data-o="play"]', `“Play” for ${g.short}`);
        // With motion the futures appear one by one: once to the end, and then skipped, as most readers do.
        if (!t.phone && i > 0) await t.press('[data-o="play"]', '“Skip to the end”');
        await t.until(`the end of the futures for ${g.short}`, () => /reach the goal/.test(document.querySelector('[data-o="tally"]').textContent) && !document.querySelector('[data-o="steps"]').hidden);
        await t.look(`after playing ${g.short}`);
      }
      await t.press('[data-o="steps"] [data-step="1"]', '“Follow one future”');
      await t.says('the words about one future', '[data-o="tally"]');
      for (const part of [0, 1, 0.5]) await t.slide('[data-o="pace"]', part, 'the slider for the pace');
      await t.says('the answer for another pace', '[data-o="pace-says"]');
      await t.look('after moving the pace');
    },
  },
  {
    name: 'Measles in one school: three sizes, played to the end', long: 2,
    async use(t) {
      await t.open('/models/measles-school/');
      const round = async (when) => {
        const [text, over] = await t.page.evaluate(() => [document.querySelector('[data-s="schools"]').innerText, /over/.test(document.querySelector('[data-s="day"]').textContent)]);
        const bad = schoolFault(text);
        t.expect(!bad, `${bad} ${when}`);
        return over;
      };
      for (const size of [40, 100, 400]) {
        const when = `in a school of ${size}`;
        await t.press(`[data-s="size"] [data-size="${size}"]`, `“${size}”`);
        await t.press('[data-s="play"]', `“Play” ${when}`);
        let over = false;
        if (t.phone) for (let i = 0; i < 90 && !(over = await round(when)); i++) await t.page.locator('[data-s="play"]').evaluate((b) => b.click());
        else {
          // The smallest school plays to its own end. In the others the reader skips there after the first round.
          if (size === 40) await t.page.waitForFunction(() => /over/.test(document.querySelector('[data-s="day"]').textContent), undefined, { timeout: 30000, polling: 100 }).catch(() => {});
          else { await t.page.waitForTimeout(700); await round(when); await t.press('[data-s="last"]', '“To the end”'); }
          over = await round(when);
        }
        t.expect(over, `the run ${when} does not come to its end`);
        await t.says(`the answer ${when}`, '[data-s="story"]');
        await t.look(`after the run ${when}`);
      }
      // Other countries, the ready-made choices and the sliders at both ends, each run to its end.
      const faults = await t.page.evaluate(async () => {
        const { rest, set } = window.pressing, $ = (n) => document.querySelector(`[data-s="${n}"]`), out = [];
        const end = async (name) => { await rest(20); $('last').click(); await rest(20); out.push([name, $('schools').innerText, $('story').innerText]); };
        for (const o of [...$('country').options].filter((_, i) => i % 6 === 0)) { set($('country'), o.value, 'change'); await end(o.text); }
        for (const b of $('ready').querySelectorAll('button')) { b.click(); await end(b.textContent.trim()); }
        for (const s of document.querySelectorAll('.ms-stage ~ * input[type=range], main input[type=range]')) for (const v of [s.min, s.max]) { set(s, v, 'input', 'change'); await end(`${s.getAttribute('aria-label') ?? s.labels?.[0]?.textContent.trim() ?? 'a slider'} at ${v}`); }
        return out;
      });
      for (const [name, school, story] of faults) { const bad = schoolFault(school); t.expect(!bad, `${bad}, for ${name}`); for (const w of judge({ answers: { [`the answer for ${name}`]: story } })) t.expect(false, w); }
      await t.look('after moving every slider');
    },
  },
  {
    name: 'Outbreak notices: play, step, choose a day',
    async use(t) {
      await t.open('/watch/signals/');
      const day = () => t.page.locator('[data-p="day"]').first().innerText();
      const today = await day();
      await t.press('[data-p="go"]', '“Play”');
      await t.until('another day', (d) => document.querySelector('[data-p="day"]').innerText !== d, today);
      await t.page.waitForTimeout(600);
      await t.says('the words while it plays', '[data-p="says"]');
      await t.press('[data-p="go"]', '“Pause”');
      const was = await day();
      await t.press('[data-p="next"]', '“The next notice”');
      t.expect((await day()) !== was, '“The next notice” does not move the day');
      await t.press('[data-p="back"]', '“The notice before”');
      for (const part of [0, 0.37, 0.8, 1]) {
        await t.slide('[data-p="slider"]', part, 'the slider for the day');
        await t.says('the day', '[data-p="day"]');
        await t.says('the words for the day', '[data-p="says"]');
      }
      const rows = t.page.locator('[data-lane]:visible');
      if (await rows.count()) { await t.press(rows, 'the first outbreak in the list'); await t.says('the words for that outbreak', '[data-p="says"]'); }
      await t.look('after playing the notices');
    },
  },
  {
    name: 'Rain watch: a week, a month, every day',
    async use(t) {
      await t.open('/watch/climate/');
      const views = t.page.locator('[data-r-views] button'), n = await views.count();
      t.expect(n === 3, `Rain watch has ${n} views, not 3`);
      for (let i = n - 1; i >= 0; i--) {
        const name = `“${(await views.nth(i).innerText()).trim()}”`;
        await t.press(views.nth(i), name);
        if (await t.page.locator('[data-r-play]').isVisible()) {
          const was = await t.page.locator('[data-r-date]').innerText();
          await t.until('the next day of rain', (d) => document.querySelector('[data-r-date]').innerText !== d, was);
          await t.press('[data-r-go]', '“Pause”');
          const days = await t.page.evaluate(() => {
            const s = document.querySelector('[data-r-day]'), out = {};
            for (let d = +s.min; d <= +s.max; d++) { window.pressing.set(s, String(d), 'input', 'change'); out[`the rain on day ${d + 1}`] = document.querySelector('[data-r-says]').innerText; }
            return out;
          });
          for (const w of judge({ answers: days })) t.expect(false, w);
          await t.look('after every day of rain');
        }
        await t.says(`the words for ${name}`, '[data-r-says]');
        await t.look(`after ${name}`);
      }
      for (const group of ['sort', 'region']) for (const b of await t.page.locator(`[data-r-${group}] button`).all()) { await t.press(b, `“${(await b.innerText()).trim()}”`); await t.says('the words for that choice', '[data-r-says]'); }
      await t.press('[data-r-region] button', '“All”');
      if (await t.page.locator('[data-r-more]').isVisible()) await t.press('[data-r-more]', '“Show all”');
      const rows = await t.page.locator('[data-r-rows] > li:visible').count();
      t.expect(rows === 54, `“Show all” shows ${rows} cities, not 54`);
      await t.look('with all cities');
    },
  },
  {
    name: 'Model Lab: every model, every scenario, every slider', long: 2,
    async use(t) {
      const models = pagesWith(t.dist, (h) => /<div class="lab"[^>]* data-engine=/.test(h));
      t.expect(models.length > 2, `only ${models.length} models were found`);
      for (const path of models) {
        await t.open(path);
        const ready = t.page.locator('.lab .presets button'), n = await ready.count();
        t.expect(n > 0, `no scenario was found on ${path}`);
        // On the phone every scenario is touched. On the laptop every slider goes to both of its ends.
        if (t.phone) for (let i = 0; i < n; i++) { const name = `“${(await ready.nth(i).innerText()).trim()}” on ${path}`; await t.press(ready.nth(i), name); await t.says(`the result of ${name}`, '.lab .readouts'); }
        else {
          const answers = await t.page.evaluate(async () => {
            const out = {}, drawn = () => new Promise((f) => requestAnimationFrame(f));
            for (const s of document.querySelectorAll('.lab input[type=range]')) {
              const was = s.value;
              for (const v of [s.min, s.max]) { window.pressing.set(s, v, 'input'); await drawn(); document.querySelectorAll('.lab .readout .value, .lab-says').forEach((r, i) => { out[`result ${i + 1} with ${s.name} at ${v}`] = r.innerText; }); }
              window.pressing.set(s, was, 'input');
            }
            return out;
          });
          t.expect(Object.keys(answers).length > 5, `no slider was found on ${path}`);
          for (const w of judge({ answers })) t.expect(false, `${w} on ${path}`);
          await t.press(ready, `the first scenario on ${path}`);
        }
        await t.says(`the result on ${path}`, '.lab .readouts');
        await t.look(`after every scenario on ${path}`);
      }
    },
  },
  {
    name: 'Data explorer: every measure, year and way to choose a country', long: 1,
    async use(t) {
      await t.open('/watch/explorer/');
      await t.until('the explorer', () => document.getElementById('explorer').dataset.ready === '1');
      if (t.phone) await t.press('#explorer .filter-toggle', '“Filters”');
      const parts = '[data-x="region"] button:visible, [data-x="sort"] button:visible';
      for (const b of [...(await t.page.locator(parts).all()), t.page.locator('[data-x="region"] button').first()]) await t.press(b, `“${(await b.innerText()).trim()}”`);
      const answers = await t.page.evaluate(async () => {
        const { until, seen, set } = window.pressing, $ = (n) => document.querySelector(`[data-x="${n}"]`), out = {};
        const note = (name) => { for (const [part, n] of [['title', 'title'], ['answer', 'says'], ['key of the map', 'legend'], ['list', 'list'], ['trend', 'trend']]) out[`the ${part} for ${name}`] = $(n).innerText; };
        for (const o of [...$('measure').options]) {
          set($('measure'), o.value, 'change');
          // The file to download is named last, when everything else is drawn.
          if (!(await until(() => $('csv').href.endsWith(`/${o.value}.csv`)))) { out[`the title for ${o.text}`] = ''; continue; }
          note(o.text);
          // Cases and deaths come in two ways: for every 100,000 people, and as plain numbers.
          if (!seen($('unit'))) continue;
          const was = $('title').innerText;
          $('unit').querySelector('[aria-pressed="false"]').click();
          note((await until(() => $('title').innerText !== was)) ? $('title').innerText : `${o.text} in the other unit`);
        }
        const s = $('year');
        for (let i = +s.min; i <= +s.max; i++) { set(s, String(i), 'input', 'change'); out[`the year at step ${i + 1}`] = $('year-out').innerText; out[`the answer at step ${i + 1}`] = $('says').innerText; }
        return out;
      });
      t.expect(Object.keys(answers).length > 250, 'fewer measures or years were found than there should be');
      for (const w of judge({ answers })) t.expect(false, w);
      await t.look('after every measure and year');
      const was = await t.page.locator('[data-x="year-out"]').innerText();
      await t.press('[data-x="play"]', '“Play”');
      await t.until('the next year', (y) => document.querySelector('[data-x="year-out"]').innerText !== y, was);
      await t.press('[data-x="play"]', '“Pause”');
      // One country by name, and four more from the list: the fifth asks which one it should replace.
      await t.type('[data-x="country"]', 'zambia', 'the box for a country');
      await t.press('[data-x="found"] [role="option"]', 'the country in the list');
      await t.until('the answer for Zambia', () => /Zambia/.test(document.querySelector('[data-x="picked"]').innerText));
      for (let k = 0; k < 4; k++) await t.press(t.page.locator('[data-x="list"] button[aria-pressed="false"]').nth(k), 'a country in the list');
      await t.until('the question which of the four should go', () => document.querySelector('[data-x="four"]').open);
      await t.press('[data-x="four-list"] button', 'the country to take out');
      t.expect((await t.page.locator('[data-x="picked"] > li').count()) === 4, 'there are not four countries after the fifth took a place');
      await t.press('[data-x="numbers"] > summary', '“Show the numbers”');
      for (const b of await t.page.locator('[data-x="table"] th button').all()) await t.press(b, `the heading “${(await b.innerText()).trim()}”`);
      const rows = await t.page.locator('[data-x="table"] tbody tr').count();
      t.expect(rows >= 25, `the numbers are there for ${rows} countries`);
      await t.look('with four countries and the numbers');
    },
  },
  {
    name: 'Compare two measures: every question, measure and year', long: 1,
    page: '/watch/compare/',
    async use(t) {
      await t.open('/watch/compare/');
      await t.until('the chart', () => !document.querySelector('[data-c="play"]').disabled);
      const answers = await t.page.evaluate(async (side) => {
        const { until, set } = window.pressing, $ = (n) => document.querySelector(`[data-c="${n}"]`), out = {};
        // Two measures without a year in common have no answer. The page then says why. The sources come last, after the slower sums.
        const ask = async (name, act, sign) => {
          const was = sign();
          act();
          const came = await until(() => sign() !== was || !$('fail').hidden), none = came && !$('fail').hidden;
          out[`the answer for ${name}`] = !came ? '' : none ? $('fail-says').innerText : $('says').innerText;
          if (!none) out[`the strength of the link for ${name}`] = $('strength').innerText;
        };
        for (const b of [...$('questions').querySelectorAll('[aria-pressed="false"]')].reverse()) {
          await ask(`“${b.innerText.trim()}”`, () => b.click(), () => $('sources').textContent);
          for (const n of ['hold', 'pairs-says', 'income-says', 'within-says']) out[`the lower part (${n}) for “${b.innerText.trim()}”`] = $(n).innerText;
        }
        // Every measure once: one half on the phone, along the bottom, and the other half on the laptop, up the side.
        for (const o of [...$(side).options].filter((_, i) => i % 2 === (side === 'x' ? 0 : 1))) if (o.value !== $(side).value) await ask(o.text, () => set($(side), o.value, 'change'), () => document.title);
        const s = $('year');
        for (let i = +s.min; i <= +s.max; i++) { set(s, String(i), 'input', 'change'); out[`the year at step ${i + 1}`] = $('year-out').innerText; out[`the answer at step ${i + 1}`] = $('says').innerText; }
        return out;
      }, t.phone ? 'x' : 'y');
      t.expect(Object.keys(answers).length > 50, 'fewer measures or years were found than there should be');
      for (const w of judge({ answers })) t.expect(false, w);
      await t.look('after every measure and year');
      const was = await t.page.locator('[data-c="year-out"]').innerText();
      await t.press('[data-c="play"]', '“Play”');
      await t.until('the next year', (y) => document.querySelector('[data-c="year-out"]').innerText !== y, was);
      await t.press('[data-c="play"]', '“Pause”');
      await t.type('[data-c="country"]', 'zambia', 'the box for a country');
      await t.press('[data-c="found"] [role="option"]', 'the country in the list');
      await t.until('the country in the box', () => document.querySelector('[data-c="country"]').value === 'Zambia');
      for (const b of await t.page.locator('[data-c="regions"] button').all()) await t.press(b, `“${(await b.innerText()).trim()}”`);
      await t.press('[data-c="swap"]', '“Swap the two measures”');
      await t.press('.tw-numbers > summary', '“Show the numbers”');
      const rows = await t.page.locator('[data-c="table"] tbody tr').count();
      t.expect(rows >= 25, `the numbers are there for ${rows} countries`);
      await t.look('with a country, a region and the numbers');
    },
  },
  {
    name: 'Country atlas: every country, the survey measures in turn, an area', long: 1,
    page: '/watch/countries/',
    async use(t) {
      await t.open('/watch/countries/');
      await t.choose('[data-a="country"]', 'Zambia');
      await t.until('the map of Zambia', () => document.querySelector('[data-a="areas"] a') && document.querySelector('[data-a="detail"] h2')?.textContent === 'Zambia');
      await t.press('[data-act="tab"][aria-pressed="false"]:visible', 'the next view of Zambia');
      await t.says('the sentence under the map of Zambia', '[data-a="say"]');
      const answers = await t.page.evaluate(async () => {
        const { until, rest, seen, set } = window.pressing, $ = (n) => document.querySelector(`[data-atlas] [data-a="${n}"]`), out = {};
        // Whether the sentence can be seen is asked once for each country, because asking takes long on this page.
        let shown = false;
        const words = () => (shown ? $('say').textContent : '');
        for (const [k, o] of [...$('country').options].filter((o) => o.value).entries()) {
          set($('country'), o.value, 'change');
          const came = await until(() => !document.querySelector('[data-atlas].loading') && $('detail').querySelector('h2')?.textContent === o.text);
          shown = seen($('say'));
          out[`the map of ${o.text}`] = came ? words() : '';
          if (!came) continue;
          // About three measures for each country. Taken in turn, every measure is tried in several countries.
          for (const m of [...$('measure').options].map((x) => ({ value: x.value, text: x.text })).filter((_, i) => i % 6 === k % 6)) {
            set($('measure'), m.value, 'change');
            await rest(0);
            out[`“${m.text}” in ${o.text}`] = words();
            const change = $('when').querySelector('[data-v="change"]');
            if (!seen(change)) continue;
            change.click();
            await rest(0);
            out[`the change of “${m.text}” in ${o.text}`] = words();
          }
          const area = $('area').options[1];
          if (!area) continue;
          const name = area.text;
          set($('area'), area.value, 'change');
          await rest(0);
          out[`${name} in ${o.text}`] = words();
        }
        return out;
      });
      const maps = Object.keys(answers).filter((k) => k.startsWith('the map of ')).length;
      t.expect(maps === 54, `the list of the atlas has ${maps} countries, not 54`);
      t.expect(Object.keys(answers).length > 200, `only ${Object.keys(answers).length} answers were found in the atlas`);
      for (const w of judge({ answers })) t.expect(false, w);
      await t.look('after all countries');
    },
  },
  {
    name: 'Disease pages: every measure, with a country in its chart', long: 1,
    async use(t) {
      let seen = 0;
      for (const topic of readdirSync(join(t.dist, 'watch/diseases'), { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name)) {
        const path = `/watch/diseases/${topic}/`;
        await t.open(path);
        const answers = await t.page.evaluate(async () => {
          const { until, seen, set } = window.pressing, out = {};
          const see = (e, what) => [...e.querySelectorAll(what)].filter(seen).map((x) => x.innerText).join(' ');
          const keys = [...document.querySelectorAll('[data-trend]')].map((e) => e.dataset.trend);
          for (const key of keys) {
            document.querySelector(`[data-measure="${key}"]`)?.click();
            const line = document.querySelector(`[data-trend="${key}"]`);
            out[`the figures of ${key}`] = see(document.querySelector(`[data-part="${key}"]`), '.stats');
            set(line.querySelector('[data-picks] select'), 'ZMB', 'change');
            // The sentence beside the chart names the country as soon as its line is drawn.
            const drawn = async () => ((await until(() => /Zambia/.test(see(line, '.lc-say')))) ? see(line, '.lc-say') : '');
            out[`the line of Zambia for ${key}`] = await drawn();
            const number = [...line.querySelectorAll('[data-as-set="number"]')].find(seen);
            if (!number) continue;
            number.click();
            out[`the number of ${key}`] = await drawn();
          }
          return out;
        });
        seen += Object.keys(answers).filter((k) => k.startsWith('the figures of ')).length;
        for (const w of judge({ answers })) t.expect(false, `${w} on ${path}`);
        await t.look(`after every measure on ${path}`);
      }
      t.expect(seen > 40, `only ${seen} measures were found on the disease pages`);
    },
  },
  {
    name: 'Filters: every choice on every list', long: 2,
    async use(t) {
      const lists = pagesWith(t.dist, (h) => /\sdata-filter[\s=>]/.test(h));
      t.expect(['/new/', '/watch/signals/'].every((p) => lists.includes(p)), 'the filters on What is new or Outbreak notices are gone');
      for (const path of t.phone ? lists : ['/new/', '/watch/signals/', '/watch/countries/'].filter((p) => lists.includes(p))) {
        await t.open(path);
        const chip = t.page.locator('[data-f-key] [data-value]:visible').nth(1);
        if (await chip.count()) await t.press(chip, `“${(await chip.innerText()).trim()}” on ${path}`);
        const bad = await t.page.evaluate(() => {
          const { seen, set } = window.pressing, out = [];
          for (const root of document.querySelectorAll('[data-filter]')) {
            const items = () => [...root.querySelectorAll('[data-f-item]')].filter((e) => !e.hidden).length, empty = root.querySelector('[data-f-empty]'), count = root.querySelector('[data-f-count]');
            const check = (name) => {
              const n = items(), said = count?.textContent ?? '';
              if (!n && empty?.hidden !== false) out.push(`“${name}” leaves an empty page without a word`);
              if (count && Number(said.match(/\d+/)?.[0]) !== n) out.push(`“${name}” shows ${n}, but the page says “${said}”`);
            };
            for (const g of root.querySelectorAll('[data-f-key]')) {
              const choices = g.tagName === 'SELECT' ? [...g.options].map((o) => [o.text, () => set(g, o.value, 'change')]) : [...g.querySelectorAll('[data-value]')].map((b) => [b.textContent.trim(), () => b.click()]);
              for (const [name, choose] of choices) { choose(); check(name); }
              choices[0]?.[1]();
            }
            const search = root.querySelector('[data-f-search]');
            // People type the name they know, and not always the one we print. Tables only: what a member writes about themselves must not be able to stop the site.
            if (/countr/i.test(search?.placeholder ?? '')) for (const [word, name] of [['ivory', 'Côte d’Ivoire'], ['Côte d’Ivoire', 'Côte d’Ivoire'], ['DRC', 'Democratic Republic of the Congo'], ['Swaziland', 'Eswatini']]) {
              const own = (s) => s.replaceAll('’', "'"), its = [...root.querySelectorAll('tr[data-f-item]')].filter((e) => own(e.textContent).includes(own(name)));
              set(search, word, 'input');
              if (its.length && its.every((e) => e.hidden)) out.push(`“${word}” does not find ${name}`);
            }
            if (search) for (const word of ['zambia', 'qqxyz', '']) { set(search, word, 'input'); check(word || 'everything'); }
          }
          return out;
        });
        for (const b of bad) t.expect(false, `${b} on ${path}`);
        await t.look(`after every filter on ${path}`);
      }
      await t.open('/glossary/');
      for (const word of ['incidence', 'qqxyz']) {
        await t.type('#gq', word, 'the search of the glossary');
        await t.says(`the count for “${word}”`, '#gcount');
        const n = await t.page.locator('[data-g] [data-t]:visible').count();
        t.expect(word === 'qqxyz' ? n === 0 : n > 0, `“${word}” shows ${n} words of the glossary`);
      }
      await t.look('after a search in the glossary');
    },
  },
  {
    name: 'Tables: sorted by every column',
    on: ['laptop'],
    async use(t) {
      for (const path of pagesWith(t.dist, (h) => /<th[^>]*\sdata-sort/.test(h))) {
        await t.open(path);
        const head = t.page.locator('th[data-sort] button:visible').first();
        if (!t.expect(await head.count(), `no column can be sorted on ${path}`)) continue;
        await t.press(head, `the first column on ${path}`);
        const bad = await t.page.evaluate(() => [...document.querySelectorAll('th[data-sort]')].filter((th) => { th.querySelector('button')?.click(); return !th.hasAttribute('aria-sort'); }).map((th) => th.textContent.trim()));
        t.expect(!bad.length, `these columns do not sort on ${path}: ${bad.join(', ')}`);
        await t.look(`after sorting on ${path}`);
      }
    },
  },
  {
    name: 'Dark and light',
    async use(t) {
      await t.open('/');
      const paper = () => t.page.evaluate(() => getComputedStyle(document.body).backgroundColor), light = await paper();
      await t.press('[data-theme-toggle]:visible', 'the button for dark and light');
      await t.page.waitForTimeout(400);
      const dark = await paper();
      t.expect(dark !== light, 'the page does not turn dark');
      await t.open('/watch/scorecard/', 'in the dark');
      t.expect((await paper()) === dark, 'the next page is not dark');
      await t.press('[data-theme-toggle]:visible', 'the button for dark and light');
      await t.page.waitForTimeout(400);
      t.expect((await paper()) === light, 'the page does not turn light again');
    },
  },
  {
    name: 'Forms: opened and filled in, not sent',
    async use(t) {
      const pages = pagesWith(t.dist, (h) => /class="[^"]*contact-form/.test(h));
      t.expect(pages.includes('/contact/'), 'there is no form on the contact page');
      // The contact page holds every form there is. The phone also opens the other pages.
      for (const path of t.phone ? pages : ['/contact/']) {
        await t.open(path);
        const forms = await t.page.locator('.contact-form').all();
        for (const [i, form] of forms.entries()) {
          const name = `form ${i + 1} on ${path}`, fold = form.locator('xpath=ancestor::details');
          if (await fold.count() && !(await fold.first().evaluate((d) => d.open))) await t.press(fold.first().locator('summary').first(), `the heading of ${name}`);
          for (const field of await form.locator('input:not([type=hidden]), textarea').all()) await t.type(field, (await field.getAttribute('type')) === 'email' ? 'reader@example.org' : 'A test', name);
          for (const list of await form.locator('select').all()) {
            const { first, must } = await list.evaluate((s) => ({ first: s.options[0].value, must: s.required }));
            t.expect(!must || !first, `a list in ${name} starts with an answer already chosen`);
            await list.selectOption({ index: 1 });
          }
          t.expect(await form.evaluate((f) => f.checkValidity()), `${name} cannot be sent when all is filled in`);
          const copy = form.locator('[data-copy-message]');
          if (await copy.count()) { await t.press(copy, `“Copy my message” in ${name}`); await t.until(`the answer to “Copy my message” in ${name}`, (i) => document.querySelectorAll('.contact-form')[i].querySelector('[data-form-says]').innerText.trim(), i); }
        }
        await t.look(`with the forms open on ${path}`);
      }
    },
  },
  {
    name: 'A wrong address',
    async use(t) {
      t.allow(/zambai|ZAMBIA|zambia/);
      await t.open('/zambai/');
      await t.says('the page for a wrong address', 'main h1');
      t.expect((await t.page.locator('[data-lost-list] a').allInnerTexts()).includes('Zambia'), 'a wrong address does not lead to the page that was meant');
    },
  },
  {
    name: 'Everything else that can be pressed, on one page of each kind', long: 4,
    on: ['laptop'],
    async use(t) {
      for (const path of pagesWith(t.dist, (h) => /<(?:button|select|input|summary)\b/.test(h.slice(h.indexOf('<main'))))) {
        await t.open(path);
        await t.page.evaluate(async () => {
          const { rest, seen, set } = window.pressing;
          // Links are for scripts/check-site.mjs. Nothing here may leave the page or send a form.
          addEventListener('submit', (e) => e.preventDefault(), true);
          window.navigation?.addEventListener('navigate', (e) => { if (e.cancelable && !e.destination.sameDocument) e.preventDefault(); });
          for (const d of document.querySelectorAll('main details')) { d.removeAttribute('name'); d.open = true; }
          await rest(20);
          for (const b of [...document.querySelectorAll('main button')].slice(0, 120)) if (b.isConnected && b.type !== 'submit' && seen(b) && !b.disabled) b.click();
          await rest(20);
          for (const s of document.querySelectorAll('main input[type=range]')) for (const v of [s.min, s.max]) set(s, v, 'input', 'change');
          for (const s of document.querySelectorAll('main select')) { const n = s.options.length, step = Math.max(1, Math.floor(n / 6)); for (let i = n - 1; i >= 0; i -= step) set(s, s.options[i].value, 'input', 'change'); }
          await rest(80);
        });
        await t.look(`after pressing everything on ${path}`);
      }
    },
  },
];

// ------------------------------------------------------------------ The run

/** The browser itself stays offline too: no updates, no lists, no address outside this computer. */
const QUIET = ['--disable-background-networking', '--disable-component-update', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];

/** Starts the browser that is there: the one on our own computers, Google Chrome on GitHub's, or the one Playwright fetched. */
async function start() {
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { return [null, 'the package playwright-core is not installed']; }
  const own = '/opt/pw-browsers/chromium';
  let last = '';
  for (const way of [existsSync(own) && { executablePath: own }, { channel: 'chrome' }, {}].filter(Boolean)) {
    try { return [await chromium.launch({ ...way, args: QUIET }), '']; } catch (e) { last = String(e.message).split('\n')[0]; }
  }
  return [null, last];
}

/**
 * The printed briefs are made for two sheets of paper. Which of them need more? Nothing is lost then, because the words go on to
 * a third page, so this never stops the site. It says when a country's words have grown.
 */
async function tallSheets(browser, site) {
  const top = join(site.folder, 'watch/countries'), names = existsSync(top) ? readdirSync(top).filter((d) => existsSync(join(top, d, 'brief/index.html'))) : [], tall = [];
  const context = await browser.newContext({ viewport: { width: 794, height: 1123 }, serviceWorkers: 'block' }), page = await context.newPage();
  try {
    await page.emulateMedia({ media: 'print' });
    for (const d of names) {
      await page.goto(`${site.origin}${site.root}watch/countries/${d}/brief/`, { waitUntil: 'load', timeout: WAIT });
      // Half a millimetre more than A4 still prints on one sheet.
      const over = await page.evaluate(async () => { await document.fonts.ready; return [...document.querySelectorAll('.sheet')].map((s) => s.getBoundingClientRect().height - 297 * 96 / 25.4).filter((x) => x > 1.9); });
      if (over.length) tall.push(`${d} (${Math.ceil(Math.max(...over))} px)`);
    }
  } finally { await context.close(); }
  return { all: names.length, tall };
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const base = option('--base') ?? process.env.SITE_BASE ?? '/', only = option('--only')?.toLowerCase(), folder = args[0] ?? 'dist';
  if (!existsSync(join(folder, 'index.html'))) { console.error(`There is no finished site in ${folder}.`); process.exit(1); }
  let [browser, reason] = await start();
  if (!browser) { console.log(`${process.env.GITHUB_ACTIONS ? '::warning title=Buttons not pressed::' : ''}No browser could be started here, so no button was pressed (${reason}).`); return; }
  const site = { ...(await serve(folder, base)), folder };
  const begun = Date.now();
  console.log(`Pressing every button on the site in ${folder}, with ${browser.browserType().name()} ${browser.version()}.`);
  // A tool that names its page is left out while that page is not part of the site.
  const tools = TOOLS.filter((x) => (!only || x.name.toLowerCase().includes(only)) && (!x.page || existsSync(join(folder, x.page, 'index.html'))));
  const report = new Map(tools.map((x) => [x, {}]));
  let gone = false;
  const sizesOf = (tool) => tool.on ?? ['phone', 'laptop'];
  const line = (tool) => {
    const r = report.get(tool), sizes = sizesOf(tool);
    if (sizes.some((s) => !r[s])) return;
    console.log(`  ${sizes.some((s) => r[s].state === 'broken') ? 'BROKEN' : 'good  '}  ${tool.name}  (${sizes.map((s) => `${s} ${r[s].seconds} s${r[s].state === 'unsteady' ? `, at try ${r[s].tries.length}` : ''}`).join(', ')})`);
  };
  // A few readers work side by side. The tools that take longest go first, so that none is left for the end.
  const queue = tools.flatMap((tool) => sizesOf(tool).map((size) => ({ tool, size }))).sort((a, b) => (b.tool.long ?? 0) - (a.tool.long ?? 0));
  await Promise.all(Array.from({ length: Math.max(2, Math.min(3, cpus().length - 1)) }, async () => {
    while (!gone && queue.length) {
      const { tool, size } = queue.shift(), tries = [], from = Date.now();
      while (!gone && Date.now() - begun < LIMIT && (!tries.length || verdict(tries) === 'again')) {
        const used = browser;
        try { tries.push(await visit(used, size, site, tool)); }
        catch { if (browser === used) [browser] = await start(); gone = !browser; }
      }
      if (!tries.length || verdict(tries) === 'again') return;
      report.get(tool)[size] = { tries, state: verdict(tries), seconds: ((Date.now() - from) / 1000).toFixed(1) };
      line(tool);
    }
  }));
  if (browser && !only) {
    try {
      const { all, tall } = await within(TOOL, tallSheets(browser, site), 'the printed briefs took too long');
      if (all) console.log(tall.length ? `${process.env.GITHUB_ACTIONS ? '::warning title=Printed briefs::' : ''}${tall.length} of ${all} printed briefs need more than two sheets of paper: ${tall.join(', ')}.` : `All ${all} printed briefs stand on two sheets of paper.`);
    } catch (e) { console.log(`The printed briefs could not be measured: ${String(e.message).split('\n')[0]}`); }
  }
  if (browser) await within(5000, browser.close(), '').catch(() => {});
  site.stop();

  const all = tools.flatMap((tool) => sizesOf(tool).map((size) => ({ tool, size, ...report.get(tool)[size] })));
  const bad = all.filter((x) => x.state === 'broken'), shaky = all.filter((x) => x.state === 'unsteady'), left = all.filter((x) => !x.state);
  const list = (items, which) => items.flatMap((x) => [`${x.tool.name}, on the ${x.size}:`, ...which(x).map((w) => `  - ${w}`)]);
  if (shaky.length) console.log(['', 'Went wrong at first and well after that. This does not stop the site, but it is worth a look:', ...list(shaky, (x) => x.tries[0])].join('\n'));
  if (left.length) console.log(`\n${gone ? 'The browser stopped' : 'The time was up'} before these were tried: ${left.map((x) => `${x.tool.name} (${x.size})`).join('; ')}.`);
  console.log(`\n${all.length - left.length - bad.length} of ${all.length} went well, in ${Math.round((Date.now() - begun) / 1000)} seconds.`);
  if (!bad.length) return;
  const words = [`${bad.length} did not work, three times out of three:`, '', ...list(bad, (x) => x.tries.at(-1))];
  console.log(`\n${words.join('\n')}`);
  if (process.env.GITHUB_ACTIONS) for (const x of bad) console.log(`::error title=${x.tool.name.replace(/[:,]/g, '')} (${x.size})::${x.tries.at(-1).join('. ').replaceAll('\n', ' ')}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Buttons\n\n${words.join('\n').replaceAll('\n  - ', '\n- ')}\n`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
