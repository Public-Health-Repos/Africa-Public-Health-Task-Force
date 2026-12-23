/** Menu behaviour: one panel open at a time, Escape and a tap elsewhere close it, and the chosen country is remembered. */
const phone = document.querySelector<HTMLDetailsElement>('.menu');
const groups = [...document.querySelectorAll<HTMLDetailsElement>('[data-menu-group]')];

const closeAll = (but?: Element | null) => { for (const g of groups) if (g !== but) g.open = false; };
// Browsers that know <details name> do this by themselves; older ones need the help.
for (const g of groups) g.addEventListener('toggle', () => { if (g.open) closeAll(g); });
document.addEventListener('click', (e) => {
  const t = e.target as Element;
  if (!t.closest('[data-menu-group]')) closeAll();
  if (phone?.open && (!phone.contains(t) || t.closest('a[href]'))) phone.open = false;
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = groups.find((g) => g.open) ?? (phone?.open ? phone : null);
  if (!open) return;
  open.open = false;
  open.querySelector('summary')?.focus();
});
// Leaving a panel with the keyboard closes it.
for (const g of groups) g.addEventListener('focusout', (e) => { const to = (e as FocusEvent).relatedTarget as Node | null; if (to && !g.contains(to)) g.open = false; });
// The phone menu ends at the bottom of the screen, wherever the bar above it is, and opens with the reader's own group in view.
const fit = () => { const list = phone?.querySelector<HTMLElement>('nav'); if (phone?.open && list) list.style.maxHeight = `${Math.max(160, innerHeight - list.getBoundingClientRect().top)}px`; };
phone?.addEventListener('toggle', () => { fit(); if (phone.open) phone.querySelector<HTMLElement>('.group[open]')?.scrollIntoView({ block: 'nearest' }); });
addEventListener('resize', fit);

const KEY = 'country';
const read = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };
const keep = (slug: string) => { try { if (slug) localStorage.setItem(KEY, slug); } catch {} };
document.querySelectorAll<HTMLFormElement>('[data-country-pick]').forEach((form) => {
  const select = form.querySelector('select')!;
  const known = read().toLowerCase();
  if (known && [...select.options].some((o) => o.value === known)) select.value = known;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!select.value) return select.focus();
    keep(select.value);
    if ('stay' in form.dataset) form.dispatchEvent(new CustomEvent('country', { detail: select.value, bubbles: true }));
    else location.href = `${form.getAttribute('action')}${select.value}/`;
  });
});
