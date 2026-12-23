/** "Listen": reads a passage aloud with the voice built into the reader's device, and marks the paragraph it is at. */
import { aloud, bestVoice, sentences } from '../lib/aloud.ts';

const synth = window.speechSynthesis;
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-listen]')];
const BLOCK = 'p, li, h2, h3, h4';
/** Kept here while it speaks: some browsers forget an utterance that nothing points to, and stop half way. */
let now: SpeechSynthesisUtterance | null = null;
let playing: HTMLButtonElement | null = null, run = 0, watch: MutationObserver | null = null;

const voice = () => bestVoice(synth.getVoices());
/** A button that can do nothing is not shown. Most browsers know their voices only a moment after the page opens. */
const show = () => { const v = voice(); for (const b of buttons) b.hidden = !v; };

/** The paragraphs of a passage in reading order, without tables, charts, folded parts, the small numbers of sources, and what stands under the last line of an article. */
function passages(box: Element): { el: Element; text: string }[] {
  const end = [...box.children].filter((x) => x.tagName === 'HR').at(-1);
  return [...box.querySelectorAll(BLOCK)]
    .filter((el) => !el.querySelector(BLOCK) && (!end || !!(el.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING)) && !el.closest('table, figure, nav, .card, .readnext, [hidden], details:not([open])'))
    .map((el) => {
      const copy = el.cloneNode(true) as Element;
      copy.querySelectorAll('sup, .cite-n, .visually-hidden, script, style').forEach((x) => x.remove());
      return { el, text: copy.textContent ?? '' };
    });
}

function face(b: HTMLButtonElement, on: boolean) {
  b.querySelector('span')!.textContent = on ? 'Stop' : 'Listen';
  b.setAttribute('aria-label', on ? 'Stop reading aloud' : `Listen to ${b.dataset.what}`);
  b.classList.toggle('playing', on);
}
function stop() {
  run++;
  document.querySelector('.being-read')?.classList.remove('being-read');
  watch?.disconnect(); watch = null; now = null;
  if (playing) face(playing, false);
  playing = null;
  if (synth.speaking || synth.pending) synth.cancel();
}
function start(b: HTMLButtonElement) {
  stop();
  const box = document.querySelector(b.dataset.listen!), v = voice();
  if (!box || !v) return;
  const queue = passages(box).flatMap(({ el, text }) => sentences(text).map((s) => ({ el, s })));
  if (!queue.length) return;
  const me = ++run;
  playing = b; face(b, true);
  // When a tool rewrites its sentences, the old ones are no longer true: stop.
  watch = new MutationObserver(stop); watch.observe(box, { childList: true, characterData: true, subtree: true });
  let i = 0;
  const next = () => {
    if (me !== run) return;
    document.querySelector('.being-read')?.classList.remove('being-read');
    if (i >= queue.length) return stop();
    const { el, s } = queue[i++];
    el.classList.add('being-read');
    now = new SpeechSynthesisUtterance(aloud(s));
    now.voice = v as SpeechSynthesisVoice; now.lang = v.lang; now.rate = 0.95;
    now.onend = next;
    now.onerror = () => { if (me === run) stop(); };
    synth.speak(now);
  };
  next();
}

if (synth && buttons.length) {
  show();
  synth.addEventListener?.('voiceschanged', show);
  for (const b of buttons) b.addEventListener('click', () => (playing === b ? stop() : start(b)));
  // Some browsers go on reading after the reader has left the page.
  addEventListener('pagehide', stop);
}
