/**
 * An honest clock. The page is built when the data refresh, so if the refresh
 * stops, the page cannot know. The reader's browser can: it compares the date of
 * the last refresh with today, and says so when the data are older than usual.
 */
import { forecastAge, forecastLine } from '../lib/ages';

const LATE_AFTER_DAYS = 3;
const bar = document.querySelector<HTMLElement>('[data-refreshed]');
if (bar) {
  const days = Math.floor((Date.now() - Date.parse(bar.dataset.refreshed!)) / 86_400_000);
  if (days >= LATE_AFTER_DAYS) {
    bar.classList.add('late');
    bar.querySelector('[data-fresh-text]')!.textContent = `Data last refreshed ${days} days ago, later than usual. Recent changes may be missing.`;
  }
}

/**
 * A forecast is for certain days, and they pass. Put data-forecast-from="2026-12-23", its first day, on the
 * block that holds one (and data-forecast-days when it covers other than seven days). From two days later the
 * block says when the forecast was made. After its last day the block is covered, because "the next seven days"
 * would be untrue. The sentence goes into [data-forecast-note] inside the block, or to its beginning.
 */
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
document.querySelectorAll<HTMLElement>('[data-forecast-from]').forEach((block) => {
  const { forecastFrom: from, forecastDays } = block.dataset;
  const age = forecastAge(from!, today, Number(forecastDays) || 7);
  if (age === 'new') return;
  block.dataset.forecastAge = age;
  const inline = getComputedStyle(block).display.startsWith('inline');
  const note = document.createElement(inline ? 'span' : 'p');
  if (!inline) note.className = 'callout alert';
  note.textContent = forecastLine(from!, age);
  const place = block.querySelector<HTMLElement>('[data-forecast-note]');
  if (age === 'over') block.replaceChildren(note);
  else if (place) place.replaceChildren(note);
  else if (inline) block.append(' ', note);
  else block.prepend(note);
});
