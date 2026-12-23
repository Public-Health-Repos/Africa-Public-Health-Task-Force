/**
 * Passing a view on. On a phone the button opens the phone's own list of apps, and the finding goes along as a sentence
 * beside the link: in a chat it arrives as words, not as a bare address. Elsewhere it copies the link.
 * The site itself sends nothing, and no other company's button or code is loaded.
 */
/** Does this device have such a list of apps, and is it a phone or a tablet? */
const sheet = (): boolean => !!navigator.share && matchMedia('(pointer: coarse)').matches;
const face = (b: HTMLElement, s: string) => { (b.querySelector('span') ?? b).textContent = s; };

/** `says` is asked when the button is pressed. `before` runs first: a page that keeps its choices in the address writes them there. */
export function shareButton(b: HTMLButtonElement, says: () => string, before?: () => void): void {
  const phone = sheet();
  // A button that starts hidden is only for a device with such a list.
  if (b.hidden && !phone) return;
  b.hidden = false;
  const name = phone ? b.dataset.phone ?? 'Share this' : b.textContent!.trim();
  face(b, name);
  let later = 0;
  b.addEventListener('click', async () => {
    before?.();
    const url = b.dataset.to ? new URL(b.dataset.to, location.href).href : location.href;
    if (phone) {
      try { await navigator.share({ text: says(), url }); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); face(b, 'Link copied'); } catch { face(b, 'The link is in the address bar'); }
    clearTimeout(later);
    later = window.setTimeout(() => face(b, name), 2500);
  });
}
