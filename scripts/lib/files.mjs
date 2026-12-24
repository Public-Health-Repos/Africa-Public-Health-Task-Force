/**
 * Our own copies on disk. A write that stops half-way must not leave a broken file, and a
 * broken file must not stop the other sources.
 */
import { readFile, rename, rm, writeFile } from 'node:fs/promises';

/** What a source, or a file of our own, says. A cut-off file and an error page with status 200 both stop here. */
export function parseText(text, what = 'the answer') {
  const t = String(text ?? '');
  if (!t.trim()) throw new Error(`${what} is empty`);
  try {
    return JSON.parse(t);
  } catch {
    throw new Error(`${what} is cut off or is not data (${t.length.toLocaleString('en-GB')} letters, it begins with ${JSON.stringify(t.trim().slice(0, 40))})`);
  }
}

/** One of our copies: { data } when it can be read, { data: fallback } when there is none yet, { data: fallback, broken } when it is damaged. */
export async function readCopy(file, fallback = null) {
  const text = await readFile(file, 'utf8').catch((err) => { if (err.code === 'ENOENT') return null; throw err; });
  if (text == null) return { data: fallback };
  try {
    return { data: parseText(text, 'our own copy') };
  } catch (err) {
    return { data: fallback, broken: err.message };
  }
}

/** Writes next to the old file first, reads that back, and only then lets it take the old one's place. */
export async function writeCopy(file, data, space) {
  const text = JSON.stringify(data, null, space) + (space ? '\n' : '');
  const next = `${file}.next`;
  try {
    await writeFile(next, text);
    if ((await readFile(next, 'utf8')) !== text) throw new Error(`${file} could not be written completely`);
    await rename(next, file);
  } finally {
    await rm(next, { force: true });
  }
}
