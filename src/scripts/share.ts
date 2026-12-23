/**
 * Passing a view on. On a phone the button opens the phone's own list of apps, and the finding goes along as a sentence
 * beside the link: in a chat it arrives as words, not as a bare address. Elsewhere it copies the link.
 * The site itself sends nothing, and no other company's button or code is loaded.
 */
const sheet = (): boolean => !!navigator.share && matchMedia('(pointer: coarse)').matches;

/** `says` is asked when the button is pressed. `before` runs first: a page that keeps its choices in the address writes them there. */
export function shareButton(b: HTMLButtonElement, says: () => string, before?: () => void): void {
  const name = sheet() ? b.dataset.phone ?? 'Share this' : b.textContent!.trim();
  b.textContent = name;
  let later = 0;
  b.addEventListener('click', async () => {
    before?.();
    const url = b.dataset.to ? new URL(b.dataset.to, location.href).href : location.href;
    if (sheet()) {
      try { await navigator.share({ text: says(), url }); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch { b.textContent = 'The link is in the address bar'; }
    clearTimeout(later);
    later = window.setTimeout(() => (b.textContent = name), 2500);
  });
}

/** One sentence from what the page says now: the parts that are there, each closed with a full stop. */
export const sentenceOf = (...parts: (string | null | undefined)[]): string =>
  parts.map((p) => p?.replace(/\s+/g, ' ').trim()).filter((p): p is string => !!p).map((p) => (/[.?!]$/.test(p) ? p : `${p}.`)).join(' ');
