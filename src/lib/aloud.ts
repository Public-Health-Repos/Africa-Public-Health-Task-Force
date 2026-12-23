/**
 * Our sentences, made ready to be read aloud by the voice in a phone or computer.
 * Such a voice says "who" for WHO, "dec" for Dec and "95 dash 98" for a range, so those are written out first.
 *
 * No data and no browser in here. Tested in tests/aloud.test.mjs. Used by src/scripts/listen.ts.
 */
const MONTHS: Record<string, string> = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };

/** One sentence as it should be spoken. */
export function aloud(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (_, d: string, m: string) => `${d} ${MONTHS[m]}`)
    // Letters that are said one by one.
    .replace(/\b(WHO|HIV|TB|IHR|UHC|UN|NCD|NTD|DTP|MCV|BCG|PM)(\d*)\b/g, (_, a: string, n: string) => a.split('').join(' ') + (n ? ` ${n}` : ''))
    // "12–18" is a range; "95–90–86" is a row of numbers.
    .replace(/\d[\d,.]*(?:[–-]\d[\d,.]*)+/g, (s) => { const p = s.split(/[–-]/); return p.length === 2 ? p.join(' to ') : p.join(', '); })
    .replace(/(\d) mm\b/g, '$1 millimetres')
    .replace(/(\d) km\b/g, '$1 kilometres')
    .replace(/(\d) ?°C/g, '$1 degrees Celsius')
    .replace(/ [·→←↗] ?/g, ', ')
    .replace(/[↗→←▶]/g, '')
    .trim();
}

/** A passage cut into sentences. The point in 3.4 does not end one. */
export const sentences = (text: string): string[] =>
  (text.replace(/\s+/g, ' ').match(/(?:[^.!?]|\.(?=\d))+[.!?]*["”’)]*/g) ?? []).map((s) => s.trim()).filter((s) => /[A-Za-z0-9]/.test(s));

export interface Voice { name: string; lang: string; localService: boolean; default?: boolean }
/** Voices of English as it is spoken in Africa come first, then British English, then any other. */
const AFRICAN = /^en-(NG|KE|ZA|GH|TZ|UG|ZM|ZW|MW|BW|NA|RW|SL|LR|GM|CM|ET)$/i;
/** Joke voices that some computers have. */
const JOKE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Fred|Good News|Hysterical|Jester|Junior|Kathy|Organ|Pipe Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
/** The best English voice on this device. Voices that work over the internet are left out: nothing may leave the device. */
export function bestVoice<V extends Voice>(all: readonly V[]): V | undefined {
  const lang = (v: V) => v.lang.replace('_', '-');
  const score = (v: V) => (AFRICAN.test(lang(v)) ? 0 : /^en-GB$/i.test(lang(v)) ? 1 : 2) - (v.default ? 0.5 : 0);
  return all.filter((v) => v.localService && /^en\b/i.test(lang(v)) && !JOKE.test(v.name)).map((v, i) => ({ v, i })).sort((a, b) => score(a.v) - score(b.v) || a.i - b.i)[0]?.v;
}
