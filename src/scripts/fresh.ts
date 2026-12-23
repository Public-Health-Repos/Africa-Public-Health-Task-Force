/**
 * An honest clock. The page is built when the data refresh, so if the refresh
 * stops, the page cannot know. The reader's browser can: it compares the date of
 * the last refresh with today, and says so when the data are older than usual.
 */
import { fmtDate } from '../lib/format';

const LATE_AFTER_DAYS = 3;
const bar = document.querySelector<HTMLElement>('[data-refreshed]');
/** Set by public/sw.js when there is no connection and the reader gets the copy that their own device kept. */
const saved = document.documentElement.dataset.saved;
if (bar && saved) {
  bar.classList.add('late', 'saved');
  bar.removeAttribute('href');
  bar.querySelector('[data-fresh-text]')!.textContent = `No answer from the network. This is the copy your device saved on ${fmtDate(saved)}, with data from ${fmtDate(bar.dataset.refreshed!)}.`;
} else if (bar) {
  const days = Math.floor((Date.now() - Date.parse(bar.dataset.refreshed!)) / 86_400_000);
  if (days >= LATE_AFTER_DAYS) {
    bar.classList.add('late');
    bar.querySelector('[data-fresh-text]')!.textContent = `Data last refreshed ${days} days ago, later than usual. Recent changes may be missing.`;
  }
}
