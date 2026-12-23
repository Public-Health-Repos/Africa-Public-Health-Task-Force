/**
 * An honest clock. The page is built when the data refresh, so if the refresh
 * stops, the page cannot know. The reader's browser can: it compares the date of
 * the last refresh with today, and says so when the data are older than usual.
 */
const LATE_AFTER_DAYS = 3;
const bar = document.querySelector<HTMLElement>('[data-refreshed]');
if (bar) {
  const days = Math.floor((Date.now() - Date.parse(bar.dataset.refreshed!)) / 86_400_000);
  if (days >= LATE_AFTER_DAYS) {
    bar.classList.add('late');
    bar.querySelector('[data-fresh-text]')!.textContent = `Data last refreshed ${days} days ago, later than usual. Recent changes may be missing.`;
  }
}
