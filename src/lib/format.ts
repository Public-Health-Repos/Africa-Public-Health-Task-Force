const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-20" or Date → "20 Nov 2026" (no locale surprises between build machines). */
export function fmtDate(d: string | Date): string {
  const dt = typeof d === 'string' ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d) : d;
  return `${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

/**
 * How many decimals a figure really has, up to nine: 2 for 3.25, 0 for 44. WHO writes "44" and not "44.0", which would look
 * more exact than it is. A zero at the end stays only where something was rounded away: 43.96 is "44.0".
 */
export const decimalsIn = (v: number): number => (Number(v.toPrecision(9)).toString().split('.')[1] ?? '').length;
export function fmtNum(v: number | null | undefined, decimals = 0): string {
  if (v == null || Number.isNaN(v)) return 'No figure';
  return v.toLocaleString('en-GB', { minimumFractionDigits: Math.min(decimals, decimalsIn(v)), maximumFractionDigits: decimals });
}

/** Compact for tight spaces: 12,345 → 12.3K. */
export function fmtCompact(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return 'No figure';
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e4) return `${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  if (a >= 100) return Math.round(v).toLocaleString('en-GB');
  return String(Math.round(v * 10) / 10);
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** Small numbers as words, for use inside sentences. */
export const inWords = (n: number): string => NUMBER_WORDS[n] ?? String(n);
/** "one member", "14 members": used wherever a page describes the team, so that no page describes a bigger one than the member list shows. */
export const membersInWords = (n: number): string => `${inWords(n)} ${n === 1 ? 'member' : 'members'}`;
/** Country names as they read in a sentence: "in the Gambia", "in Zambia". */
export const theName = (name: string): string => (/^(Gambia|Comoros|Central African Republic|Democratic Republic of the Congo)$/.test(name) ? `the ${name}` : name);
export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const possessive = (name: string): string => `${name}${/s$/.test(name) ? '’' : '’s'}`;

export function daysBetween(a: string | Date, b: string | Date): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
}

/** ISO 8601 week number and week-year, the numbering epidemiological bulletins use. */
export function isoWeek(d: string | Date): { week: number; year: number } {
  const t = new Date(d);
  const day = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const start = Date.UTC(day.getUTCFullYear(), 0, 1);
  return { week: Math.ceil(((day.getTime() - start) / 86_400_000 + 1) / 7), year: day.getUTCFullYear() };
}
/** A disease name inside a sentence: "cholera", but "Ebola disease" and "Rift Valley fever". */
export const inSentence = (disease: string) => (/^(Ebola|Marburg|Rift|Lassa|Crimean|Guinea|Sudan|Bundibugyo|Oropouche|West|Zika|Nipah|Middle|MERS|COVID|[A-Z]{2,})/.test(disease) ? disease : disease[0].toLowerCase() + disease.slice(1));
/** A label inside a sentence: "Measles cases" → "measles cases", while "HIV prevalence" and "DTP3 vaccine" keep their capitals. */
export const soften = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** "malaria, TB and HIV" */
export const listed = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
/** 1st, 2nd, 3rd, 11th, 22nd. */
export function ordinal(n: number): string {
  const t = n % 100;
  return `${n}${t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}
