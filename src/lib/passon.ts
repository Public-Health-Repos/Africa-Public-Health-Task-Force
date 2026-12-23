/** What goes along when a reader passes a page on: its first plain sentences, whole, and short enough for a chat. Pure: tested in tests/passon.test.mjs. */
import { sentences } from './aloud.ts';

/** Whole sentences from the start, as many as fit in `most` characters. The first one always goes, however long. */
export function passOn(paragraphs: string[], most = 280): string {
  let out = '';
  for (const s of paragraphs.flatMap((p) => sentences(p.replace(/\s+/g, ' ').trim()))) {
    const more = out ? `${out} ${s}` : s;
    if (out && more.length > most) break;
    out = more;
  }
  return out;
}

/** One text from the parts a page has at hand, each closed with a full stop. Empty parts are left out. */
export const sentenceOf = (...parts: (string | null | undefined)[]): string =>
  parts.map((p) => p?.replace(/\s+/g, ' ').trim()).filter((p): p is string => !!p).map((p) => (/[.?!]$/.test(p) ? p : `${p}.`)).join(' ');
