/** Lists of folded entries (methods, corrections): an address with # opens its entry, one button opens them all, and paper shows everything. */
export function folds(entries: string, allButton: string) {
  const all = [...document.querySelectorAll<HTMLDetailsElement>(entries)];
  const openHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (!(el instanceof HTMLDetailsElement)) return;
    el.open = true;
    requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
  };
  openHash();
  addEventListener('hashchange', openHash);

  const button = document.querySelector<HTMLButtonElement>(allButton);
  if (button) {
    button.hidden = false;
    const paint = () => {
      const open = all.every((d) => d.open);
      button.textContent = open ? 'Close all' : 'Open all';
      button.setAttribute('aria-pressed', String(open));
    };
    button.addEventListener('click', () => { const open = !all.every((d) => d.open); all.forEach((d) => (d.open = open)); paint(); });
    all.forEach((d) => d.addEventListener('toggle', paint));
  }

  let closed: HTMLDetailsElement[] = [];
  addEventListener('beforeprint', () => { closed = [...document.querySelectorAll<HTMLDetailsElement>('main details:not([open])')]; closed.forEach((d) => (d.open = true)); });
  addEventListener('afterprint', () => { closed.forEach((d) => (d.open = false)); closed = []; });
}
