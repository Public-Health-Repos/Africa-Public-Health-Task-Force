/**
 * Pages a reader has opened open again without a connection. public/sw.js does the keeping; this starts it,
 * once the page is there, and hands over the first page, which was fetched before it ran.
 */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => setTimeout(async () => {
    try {
      const first = !navigator.serviceWorker.controller;
      await navigator.serviceWorker.register(`${document.getElementById('search')!.dataset.base}sw.js`);
      if (!first) return;
      const { active } = await navigator.serviceWorker.ready;
      const files = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(location.origin));
      active?.postMessage({ keep: [location.href, ...new Set(files)] });
    } catch { /* Some browsers do not allow it. The site works the same without. */ }
  }, 1200));
}
