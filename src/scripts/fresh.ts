/**
 * An honest clock. The page is built when the data refresh, so if the refresh
 * stops, the page cannot know. The reader's browser can: it compares the date of
 * the last refresh with today, and says so when the data are older than usual.
 */
import { LATE_AFTER_DAYS, daysBetween, daysSince, forecastAge, forecastLine } from '../lib/ages';
import { fmtDate } from '../lib/format';

const bar = document.querySelector<HTMLElement>('[data-refreshed]');
/** Set by public/sw.js when there is no connection and the reader gets the copy that their own device kept. */
const saved = document.documentElement.dataset.saved;
if (bar && saved) {
  bar.classList.add('late', 'saved');
  bar.removeAttribute('href');
  bar.querySelector('[data-fresh-text]')!.textContent = `No answer from the network. This is the copy your device saved on ${fmtDate(saved)}, with data from ${fmtDate(bar.dataset.refreshed!)}.`;
} else if (bar) {
  const read = bar.dataset.refreshed!;
  if (daysSince(read) >= LATE_AFTER_DAYS) {
    bar.classList.add('late');
    bar.querySelector('[data-fresh-text]')!.textContent = `Data last refreshed ${daysBetween(read, new Date().toISOString())} days ago, later than usual. Recent changes may be missing.`;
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
  // A sentence, or a number with its words, gets another sentence. A figure gets a line at its top.
  const words = block.matches('p, li, span, .numbers > div');
  const note = document.createElement(words ? 'span' : 'p');
  if (!words) { note.className = 'callout alert'; note.style.gridColumn = '1 / -1'; }
  note.textContent = forecastLine(from!, age);
  const place = block.querySelector<HTMLElement>('[data-forecast-note]');
  if (words) age === 'over' ? block.replaceChildren(note) : block.append(' ', note);
  else {
    // Hidden, not removed: the script of a map still finds its parts.
    if (age === 'over') for (const part of block.children) (part as HTMLElement).style.setProperty('display', 'none', 'important');
    if (place && age !== 'over') place.replaceChildren(note);
    else block.prepend(note);
  }
});
