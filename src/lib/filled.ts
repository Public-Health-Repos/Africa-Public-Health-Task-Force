/**
 * What the editor saves for a field that was left empty: "" or nothing at all. To the site both mean "not given".
 * Without this, clearing a date or a link in the editor would stop the whole site from being built.
 * A field that must be filled still stops it, and the message names the field.
 */
const isEmpty = (v: unknown): boolean => v == null || (typeof v === 'string' && v.trim() === '') || (isPlain(v) && Object.keys(v).length === 0);
const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

/** The same data without its empty fields, at every depth. `false` and 0 are answers and stay. */
export function filled<T>(v: T): T {
  if (Array.isArray(v)) return v.map(filled).filter((x) => !isEmpty(x)) as T;
  if (!isPlain(v)) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, filled(x)] as const).filter(([, x]) => !isEmpty(x))) as T;
}
