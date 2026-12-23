/**
 * Keeps filter bars small. On a phone, a bar with several controls shows only
 * its first control (or the one marked `keep`) plus a "Filters" button; the rest
 * open on demand, and the button says how many are in use. Rows of choices scroll sideways instead of
 * stacking. On wide screens the bar is unchanged.
 */
const isOn = (g: Element) => {
  const sel = g.querySelector('select');
  if (sel) return sel.selectedIndex > 0;
  const pressed = g.querySelector('[aria-pressed="true"], [aria-selected="true"]');
  return !!pressed && pressed !== g.querySelector('button, a');
};

document.querySelectorAll<HTMLElement>('.filterbar').forEach((bar, n) => {
  const groups = [...bar.querySelectorAll<HTMLElement>(':scope > .fgroup')];
  if (groups.length < 3) return;
  const keep = groups.find((g) => g.classList.contains('keep')) ?? groups[0];
  keep.classList.add('keep');
  const rest = groups.filter((g) => g !== keep);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'filter-toggle';
  btn.setAttribute('aria-expanded', 'false');
  bar.id ||= `filters-${n}`;
  btn.setAttribute('aria-controls', bar.id);
  keep.after(btn);
  bar.classList.add('collapsible');
  const label = () => {
    const on = rest.filter(isOn).length;
    btn.innerHTML = `<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M3 5h14M6 10h8M8.5 15h3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>${bar.classList.contains('open') ? 'Hide filters' : 'Filters'}${on ? `<b>${on}</b>` : ''}`;
  };
  btn.addEventListener('click', () => {
    const open = bar.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
    label();
  });
  bar.addEventListener('click', () => requestAnimationFrame(label));
  bar.addEventListener('change', () => requestAnimationFrame(label));
  // Filters restored from the address bar are painted after load.
  setTimeout(label, 60);
  label();
});
