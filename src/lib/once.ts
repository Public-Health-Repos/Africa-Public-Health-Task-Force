/**
 * For parts that belong on a page once, however many components ask for them: the shapes of the map
 * of Africa and its hatching. The request object is new for every page that is built, so it stands for the page.
 */
const sent = new WeakMap<object, Set<string>>();
/** True the first time a page asks for `part`, false after that. */
export function sentOnce(page: object, part: string): boolean {
  const had = sent.get(page) ?? new Set<string>();
  sent.set(page, had);
  if (had.has(part)) return false;
  had.add(part);
  return true;
}
