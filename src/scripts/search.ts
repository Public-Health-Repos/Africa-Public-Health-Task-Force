/**
 * Site search: a box over a small index built with the site. Opens with the header button, "/" or Ctrl/Cmd+K.
 * What a question means is worked out in src/lib/find.ts; this file only draws the answer.
 */
import type { Finder, Hit } from '../lib/find.ts';
import { mine } from './mine';

const dlg = document.getElementById('search') as HTMLDialogElement | null;
if (dlg) {
  const input = dlg.querySelector('input')!;
  const list = dlg.querySelector<HTMLElement>('[data-s-results]')!;
  const note = dlg.querySelector<HTMLElement>('[data-s-note]')!;
  const says = dlg.querySelector<HTMLElement>('[data-s-says]')!;
  const tries = dlg.querySelector<HTMLElement>('[data-s-try]')!;
  const base = dlg.dataset.base!;
  let finder: Finder | null = null, find: typeof import('../lib/find.ts').find, coming: Promise<void> | null = null, failed = false, hits: Hit[] = [], at = 0;
  /** The country chosen in the menu, if any (its code is also its address). */
  const home = () => mine().toUpperCase() || undefined;

  /** The index and the program that reads it come only when someone is about to search. */
  const load = () => (coming ??= Promise.all([import('../lib/find.ts'), fetch(dlg.dataset.index!).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })])
    .then(([m, index]) => { find = m.find; finder = m.prepare(index); }).catch(() => { coming = null; failed = true; }));
  const el = (tag: string, text: string, cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  const mark = () => {
    [...list.children].forEach((a, i) => (i === at ? a.setAttribute('aria-selected', 'true') : a.removeAttribute('aria-selected')));
    if (hits.length) input.setAttribute('aria-activedescendant', `s-opt-${at}`); else input.removeAttribute('aria-activedescendant');
    list.children[at]?.scrollIntoView({ block: 'nearest' });
  };
  const draw = () => {
    list.replaceChildren(...hits.map((h, i) => {
      const a = document.createElement('a');
      a.href = base + h.href.slice(1);
      a.setAttribute('role', 'option');
      a.id = `s-opt-${i}`;
      if (h.figure) { a.className = 's-fig'; a.append(el('b', h.figure, /\d/.test(h.figure) ? '' : 'none')); }
      a.append(el('strong', h.title), el('small', h.kind));
      if (h.note) a.append(el('span', h.note));
      return a;
    }));
    list.scrollTop = 0;
    mark();
  };
  const START = ['/watch/countries/', '/watch/diseases/', '/watch/signals/', '/watch/explorer/', '/models/', '/glossary/'];
  const search = () => {
    at = 0;
    const typed = input.value.trim();
    tries.hidden = !finder || !!typed;
    note.textContent = '';
    if (!finder) { hits = []; says.textContent = coming && !failed ? 'Loading…' : 'Search could not load. Check your connection and try again.'; return draw(); }
    if (!typed) {
      hits = START.flatMap((href) => { const r = finder!.index.rows.find((x) => x[2] === href); return r ? [{ title: r[0], kind: r[1], href, note: r[4] }] : []; });
      says.textContent = '';
      return draw();
    }
    const r = find(finder, typed, { home: home() });
    hits = r.hits;
    says.textContent = r.says;
    if (!r.says) note.textContent = `${r.total} ${r.total === 1 ? 'result' : 'results'}${r.total > hits.length ? `, the first ${hits.length} shown` : ''}`;
    draw();
  };
  /** Four questions to start from, with the reader's own country in them when it is known. */
  const examples = () => {
    if (!finder || tries.childElementCount > 1) return;
    const place = finder.index.countries.find((c) => c[0] === home())?.[2] ?? 'Zambia';
    tries.append(...[`malaria ${place}`, 'TB', 'what is incidence', `${place} brief`].map((q) => { const b = el('button', q) as HTMLButtonElement; b.type = 'button'; b.addEventListener('click', () => { input.value = q; input.focus(); search(); }); return b; }));
  };
  const open = async () => {
    if (dlg.open) return;
    dlg.showModal();
    input.value = '';
    input.focus();
    const p = load();
    search();
    await p;
    examples();
    search();
  };
  document.querySelectorAll('[data-search-open]').forEach((b) => {
    b.addEventListener('click', open);
    // On its way to the button already: fetch the index, so that the box opens ready.
    b.addEventListener('pointerenter', load, { once: true });
    b.addEventListener('focus', load, { once: true });
  });
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as Element).tagName) || (e.target as HTMLElement).isContentEditable;
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey)) {
      e.preventDefault();
      open();
    }
  });
  input.addEventListener('input', () => {
    // After a failed try the box asks again with the next letter. What it says stays, until there is an answer.
    if (!finder && !coming) void load().then(() => { examples(); search(); });
    search();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length) at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      mark();
    } else if (e.key === 'Enter' && hits[at]) {
      e.preventDefault();
      (list.children[at] as HTMLAnchorElement).click();
    }
  });
  // The row under the pointer is the one Enter opens, so that two rows never look chosen at once.
  list.addEventListener('pointermove', (e) => {
    const i = [...list.children].indexOf((e.target as Element).closest('a')!);
    if (i >= 0 && i !== at) { at = i; mark(); }
  });
  dlg.addEventListener('click', (e) => {
    // A result on the page that is already open only moves the page, so the box has to go.
    if (e.target === dlg || (e.target as Element).closest?.('[data-s-results] a')) dlg.close();
  });
}
// Print buttons anywhere on the site.
document.addEventListener('click', (e) => {
  if ((e.target as Element).closest?.('[data-print]')) window.print();
});
// Copy buttons: data-copy holds a selector for the element whose text is copied.
document.addEventListener('click', async (e) => {
  const b = (e.target as Element).closest?.('[data-copy]') as HTMLElement | null;
  if (!b) return;
  const src = document.querySelector(b.dataset.copy!);
  if (!src) return;
  try {
    await navigator.clipboard.writeText((src.textContent ?? '').trim());
    const old = b.textContent;
    b.textContent = 'Copied';
    setTimeout(() => (b.textContent = old), 1600);
  } catch {
    const r = document.createRange();
    r.selectNodeContents(src);
    const s = getSelection();
    s?.removeAllRanges();
    s?.addRange(r);
  }
});
