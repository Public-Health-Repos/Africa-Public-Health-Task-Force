/**
 * Words that explain themselves. On every page, the first use of a hard word in running text becomes a quiet link:
 * the pointer (or a first tap) shows what it means, and following it opens the full entry in Words explained.
 * It runs once per page while the site is built (src/middleware.ts), on finished HTML, so articles written in the
 * content editor and text made from data are covered as well. Headings, links, buttons, quotations and lists of
 * references are left alone.
 */
import { glossary, slugify, type Term } from '../data/glossary.ts';

/** The words shown beside the pointer: one sentence. */
export const inShort = (t: Term): string => t.short ?? t.text.match(/^.*?[.!?](?=\s+[A-Z"“]|$)/)?.[0] ?? t.text;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/\|/g, ' ');
const forms = new Map<string, Term>();
for (const t of glossary) for (const w of t.match ?? []) for (const f of [w, w[0].toUpperCase() + w.slice(1)]) forms.set(f, t);
const WORDS = new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${[...forms.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}_₀-])`, 'gu');

/** Running text only. */
const TAKE = new Set(['p', 'li', 'dd', 'figcaption', 'td']);
const LEAVE = new Set(['a', 'button', 'summary', 'label', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'th', 'dt', 'strong', 'b', 'option', 'select', 'textarea', 'svg', 'code', 'pre', 'kbd', 'nav', 'blockquote', 'cite', 'q', 'form', 'dialog', 'template']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const TOKEN = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</g;

interface Open { name: string; take: boolean; leave: boolean; folded: boolean }

/** `glossaryPage` is the address of Words explained, with the site's base path. */
export function explain(html: string, glossaryPage: string): string {
  const from = html.indexOf('<main'), to = html.lastIndexOf('</main>');
  if (from < 0 || to < from) return html;
  // Text that is folded away counts by itself: a word explained only inside a closed box would be a word not explained.
  const seen = { open: new Set<Term>(), folded: new Set<Term>() };
  const stack: Open[] = [{ name: '', take: false, leave: false, folded: false }];
  const main = html.slice(from, to).replace(TOKEN, (whole, raw, closing, tag, attrs) => {
    if (raw || whole.startsWith('<!--')) return whole;
    const at = stack[stack.length - 1];
    if (!tag) {
      if (!at.take || at.leave || whole === '<') return whole;
      return whole.replace(WORDS, (word) => {
        const t = forms.get(word)!, used = at.folded ? seen.folded : seen.open;
        if (used.has(t)) return word;
        used.add(t);
        return `<a class="term" href="${glossaryPage}#${slugify(t.term)}" data-tip="${esc(t.term)}|${esc(inShort(t))}">${word}</a>`;
      });
    }
    const name = tag.toLowerCase();
    if (closing) {
      const i = stack.findLastIndex((o) => o.name === name);
      if (i > 0) stack.length = i;
    } else if (!VOID.has(name) && !attrs.endsWith('/')) {
      stack.push({
        name,
        take: at.take || TAKE.has(name),
        leave: at.leave || LEAVE.has(name) || /\sdata-no-terms\b|\saria-hidden="true"/.test(attrs) || /\sclass="[^"]*\b(refs|tag|eyebrow|kicker|sr|visually-hidden)\b/.test(attrs),
        folded: at.folded || (name === 'details' && !/\sopen\b/.test(attrs)),
      });
    }
    return whole;
  });
  return html.slice(0, from) + main + html.slice(to);
}
