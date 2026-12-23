/**
 * Passing a view on. On a phone the button opens the phone's own list of apps, and the finding goes along as a sentence
 * beside the link: in a chat it arrives as words, not as a bare address. Elsewhere it copies the link. A button with
 * `data-words` is a question for somebody else, and copies its words together with the link.
 * The site itself sends nothing, and no other company's button or code is loaded.
 */
/** Does this device have such a list of apps, and is it a phone or a tablet? */
const sheet = (): boolean => !!navigator.share && matchMedia('(pointer: coarse)').matches;
const face = (b: HTMLElement, s: string) => { (b.querySelector('span') ?? b).textContent = s; };
/** Says it to a reader who listens to the page: not every screen reader reads a button again when its words change. */
let voice: HTMLElement | undefined;
function tell(s: string): void { if (voice) voice.textContent = `${s}.`; }

/** `says` is asked when the button is pressed. `before` runs first: a page that keeps its choices in the address writes them there. */
export function shareButton(b: HTMLButtonElement, says: () => string, before?: () => void): void {
  const phone = sheet();
  // A button that starts hidden is only for a device with such a list.
  if (b.hidden && !phone) return;
  b.hidden = false;
  const name = phone ? b.dataset.phone ?? 'Share this' : b.textContent!.trim();
  face(b, name);
  if (!voice) { voice = document.createElement('p'); voice.className = 'sr'; voice.setAttribute('role', 'status'); document.body.append(voice); }
  let later = 0;
  b.addEventListener('click', async () => {
    before?.();
    const url = b.dataset.to ? new URL(b.dataset.to, location.href).href : location.href;
    if (phone) {
      try { await navigator.share({ text: says(), url }); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const words = b.dataset.words != null;
    let done = words ? 'Copied. Paste it in a message' : 'Link copied';
    try { await navigator.clipboard.writeText(words ? `${says()} ${url}` : url); } catch { done = 'The link is in the address bar'; }
    face(b, done); tell(done);
    clearTimeout(later);
    later = window.setTimeout(() => { face(b, name); if (voice) voice.textContent = ''; }, 2500);
  });
}
