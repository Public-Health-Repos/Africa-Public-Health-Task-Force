/**
 * One small filter engine for every list and table on the site.
 *
 *   <div data-filter>
 *     <input data-f-search>                      free-text search
 *     <input data-f-search="names">              finds countries by any of their names: give each item data-text={countryText(c)}
 *     <div data-f-key="region">                  chip group: <button data-value="West">
 *     <select data-f-key="disease">              or a select
 *     <span data-f-count></span>                 "12 of 54"
 *     <button data-f-reset>
 *     <tr data-f-item data-region="West" data-disease="Cholera|Measles" data-text="…">
 *     <p data-f-empty hidden>
 *     <details data-f-open>                      opens by itself while something is filtered
 *     <th data-sort="num">                       gets a button that sorts the table by this column
 *   </div>
 *
 * The chosen filters are kept in the address bar, so a filtered view can be shared. A value in the
 * address that is not among the choices is ignored, so that no address gives an empty page.
 */
import { fits, norm } from '../lib/match';

function setup(root: HTMLElement) {
  const items = [...root.querySelectorAll<HTMLElement>('[data-f-item]')];
  const search = root.querySelector<HTMLInputElement>('[data-f-search]');
  const groups = [...root.querySelectorAll<HTMLElement>('[data-f-key]')];
  const count = root.querySelector<HTMLElement>('[data-f-count]');
  const empty = root.querySelector<HTMLElement>('[data-f-empty]');
  const reset = root.querySelector<HTMLElement>('[data-f-reset]');
  const prefix = root.dataset.filter ? `${root.dataset.filter}-` : '';
  const text = new Map(items.map((el) => [el, norm(el.dataset.text ?? el.textContent ?? '')]));
  const state: Record<string, string> = {};
  const params = new URLSearchParams(location.search);

  const paintGroup = (g: HTMLElement) => {
    const key = g.dataset.fKey!;
    if (g instanceof HTMLSelectElement) g.value = state[key] ?? '';
    else g.querySelectorAll<HTMLElement>('[data-value]').forEach((b) => b.setAttribute('aria-pressed', String((state[key] ?? '') === b.dataset.value)));
  };

  const apply = (sync = true) => {
    const typed = search?.value ?? '', tokens = norm(typed).split(' ').filter(Boolean), names = search?.dataset.fSearch === 'names';
    let shown = 0;
    for (const el of items) {
      const t = text.get(el)!;
      let ok = names ? fits(typed, t) : tokens.every((tok) => t.includes(tok));
      for (const [key, want] of Object.entries(state)) {
        if (!ok || !want) continue;
        ok = (el.dataset[key] ?? '').split('|').includes(want);
      }
      el.hidden = !ok;
      if (ok) shown++;
    }
    if (count) count.textContent = shown === items.length ? `${items.length} shown` : `${shown} of ${items.length} shown`;
    if (empty) empty.hidden = shown > 0;
    const active = tokens.length > 0 || Object.values(state).some(Boolean);
    if (reset) reset.hidden = !active;
    root.querySelectorAll<HTMLDetailsElement>('details[data-f-open]').forEach((d) => { d.open = active; });
    // Hide group headings (and whole sections) that have no visible item left.
    root.querySelectorAll<HTMLElement>('[data-f-section]').forEach((sec) => (sec.hidden = !sec.querySelector('[data-f-item]:not([hidden])')));
    if (!sync) return;
    const q = new URLSearchParams(location.search);
    for (const g of groups) q.delete(prefix + g.dataset.fKey!);
    q.delete(`${prefix}q`);
    for (const [k, v] of Object.entries(state)) if (v) q.set(prefix + k, v);
    if (search?.value) q.set(`${prefix}q`, search.value);
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`);
  };

  // On a phone a row of choices scrolls sideways: keep the chosen one in sight, also when a folded filter opens.
  const inSight = (g: HTMLElement) => {
    const on = g.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!on || g.scrollWidth <= g.clientWidth + 1) return;
    const a = g.getBoundingClientRect(), b = on.getBoundingClientRect();
    if (b.left < a.left || b.right > a.right) g.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
  };
  const watcher = new ResizeObserver((seen) => seen.forEach((s) => inSight(s.target as HTMLElement)));

  for (const g of groups) {
    const key = g.dataset.fKey!;
    const asked = norm(params.get(prefix + key) ?? '');
    const choices = g instanceof HTMLSelectElement ? [...g.options].map((o) => o.value) : [...g.querySelectorAll<HTMLElement>('[data-value]')].map((b) => b.dataset.value!);
    state[key] = choices.find((v) => norm(v) === asked) ?? '';
    paintGroup(g);
    if (!(g instanceof HTMLSelectElement)) watcher.observe(g);
    if (g instanceof HTMLSelectElement) g.addEventListener('change', () => ((state[key] = g.value), apply()));
    else
      g.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-value]');
        if (!b) return;
        state[key] = b.dataset.value!;
        paintGroup(g);
        inSight(g);
        apply();
      });
  }
  if (search) {
    search.value = params.get(`${prefix}q`) ?? '';
    search.addEventListener('input', () => apply());
  }
  reset?.addEventListener('click', () => {
    for (const g of groups) ((state[g.dataset.fKey!] = ''), paintGroup(g));
    if (search) search.value = '';
    apply();
    // The button is gone now. The next stop is the line that says how many there are, which a screen reader then reads out.
    // Not the search field: on a phone that would bring up the keyboard.
    if (count) { count.tabIndex = -1; count.focus({ preventScroll: true }); }
  });

  // Sortable table columns. The head stays a head, so that a screen reader names the column in every cell; the button is inside it.
  const heads = root.querySelectorAll<HTMLTableCellElement>('th[data-sort]');
  const spoken = document.createElement('p');
  spoken.className = 'sr';
  spoken.setAttribute('role', 'status');
  if (heads.length) root.append(spoken);
  heads.forEach((th) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'th-sort';
    button.append(...th.childNodes);
    th.append(button);
    const run = () => {
      const table = th.closest('table')!;
      const idx = [...th.parentElement!.children].indexOf(th);
      const dir = th.getAttribute('aria-sort') === 'descending' ? 'ascending' : th.getAttribute('aria-sort') === 'ascending' ? 'descending' : th.dataset.sort === 'num' ? 'descending' : 'ascending';
      table.querySelectorAll('th[aria-sort]').forEach((o) => o.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', dir);
      const val = (tr: HTMLTableRowElement) => {
        const td = tr.children[idx] as HTMLElement;
        const raw = td?.dataset.v ?? td?.textContent ?? '';
        if (th.dataset.sort !== 'num') return raw.trim().toLowerCase();
        const n = parseFloat(raw.replace(/,/g, ''));
        return Number.isNaN(n) ? null : n;
      };
      for (const body of table.tBodies) {
        const rows = [...body.rows];
        rows.sort((a, b) => {
          const x = val(a), y = val(b);
          if (x == null) return 1;
          if (y == null) return -1;
          return (x < y ? -1 : x > y ? 1 : 0) * (dir === 'ascending' ? 1 : -1);
        });
        body.append(...rows);
      }
      spoken.textContent = `Sorted by ${button.textContent!.trim()}, ${dir}.`;
    };
    // The whole head can be pressed, not only its words.
    th.addEventListener('click', run);
  });

  apply(false);
  count?.setAttribute('role', 'status');
  root.dataset.fReady = '';
}

document.querySelectorAll<HTMLElement>('[data-filter]').forEach(setup);
