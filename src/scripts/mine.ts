/** The country this browser remembers, as its page address writes it ("zmb"). Kept on the reader's own device only. */
const KEY = 'country';
export const mine = (): string => { try { return (localStorage.getItem(KEY) ?? '').toLowerCase(); } catch { return ''; } };
export const keepMine = (slug: string): void => { try { if (slug) localStorage.setItem(KEY, slug.toLowerCase()); } catch {} };
