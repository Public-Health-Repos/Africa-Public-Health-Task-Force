/**
 * What a member may change in the workspace at /members/. Rules only: no files, no git, no network.
 *
 *   src/content/people/<their id>.md     their profile (the fields in LOCKED unchanged)
 *   src/content/projects/*.md            where owner is their id
 *   src/content/notes/*.md               where owner is their id
 *   src/content/publications/*.md        where they are listed in members
 *   public/uploads/members/**            files they add, of the usual kinds, up to 8 MB
 *
 * Admins (access: admin in their profile) are not restricted.
 */
export const LOCKED = ['github', 'access', 'role', 'group', 'founder', 'order', 'joined'];
export const MAX_UPLOAD = 8 * 1024 * 1024;
const UPLOAD_OK = /\.(jpe?g|png|webp|gif|pdf|csv|xlsx?|docx?|pptx?|txt|mp4|webm)$/i;

/** A line ends where the builder of the site ends it: also at a lone carriage return. */
const LINE = /\r\n|[\n\r]/;

/** Minimal front-matter reader: top-level scalars and lists are all we need. `oddFields` refuses what it cannot read. */
export function frontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text ?? '');
  const out = {};
  if (!m) return out;
  let key = null;
  for (const line of m[1].split(LINE)) {
    const top = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (top) {
      key = top[1];
      const v = top[2].trim();
      if (v === '') out[key] = [];
      else if (v.startsWith('[')) out[key] = v.replace(/^\[|\]$/g, '').split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
      // A # begins a comment only outside quotation marks: "Member # Chair" in quotes is one value.
      else out[key] = (/^["']/.test(v) ? v : v.replace(/\s+#.*$/, '')).replace(/^["']|["']$/g, '');
    } else if (key && /^\s*-\s+/.test(line) && Array.isArray(out[key])) {
      out[key].push(line.replace(/^\s*-\s+/, '').trim().replace(/^["']|["']$/g, ''));
    } else if (key && /^\s+\S/.test(line) && typeof out[key] === 'string') {
      // The value goes on: "role: Member" with "of the board" on the next line is another role.
      out[key] += ` ${line.trim()}`;
    }
  }
  return out;
}

/**
 * The same field can be written in many ways ("founder": true, ? founder, <<: {…}, or one name twice), and the reader
 * above knows only the plain one. The editors write no other. A file that holds another is not published, because a
 * field could reach the site without the rules having seen it. Gives what is wrong, or null.
 */
export function oddFields(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text ?? '');
  if (!m) return 'the fields above the text cannot be read';
  const seen = new Set();
  for (const line of m[1].split(LINE)) {
    if (!line.trim() || line.startsWith('#')) continue;
    // What is written further in, or as a point of a list, belongs to the field above it. Where there is none, all fields may stand inside { … }.
    if (/^(?:\s|-(?:\s|$))/.test(line)) { if (!seen.size) return `the line "${line.trim().slice(0, 40)}" stands before the first field`; continue; }
    const key = /^([A-Za-z_][\w-]*):(?:\s|$)/.exec(line)?.[1];
    if (!key) return `the line "${line.slice(0, 40)}" is not written as "field: value"`;
    if (seen.has(key)) return `the field "${key}" stands there twice`;
    seen.add(key);
  }
  return null;
}
const scalar = (v) => (Array.isArray(v) ? JSON.stringify(v) : String(v ?? ''));

/** What a browser makes of a link: entities read, spaces and invisible letters gone. */
const bare = (s) => s
  .replace(/&#x([0-9a-f]{1,6});?/gi, (_, h) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff)))
  .replace(/&#(\d{1,7});?/g, (_, d) => String.fromCodePoint(Math.min(Number(d), 0x10ffff)))
  .replace(/&colon;/gi, ':').replace(/&(tab|newline|shy|zwj|zwnj);/gi, '')
  .replace(/[\s\\\u0000-\u001f\u007f-\u00a0\u00ad\u200b-\u200f\u2028-\u202f\u2060\ufeff]/g, '').toLowerCase();

/**
 * A member writes words, never code. The editors at /admin/ and /members/ live on the same address as the
 * member pages, so code inside a note could read what an admin's browser keeps for the editor.
 * Gives what is wrong, or null.
 */
export function codeIn(text) {
  const tag = /<(?!https?:\/\/|[\w.+-]+@[\w.-]+>)[a-z!/?][^>\n]{0,30}>?/i.exec(text ?? '');
  if (tag) return `the text holds HTML code (${tag[0].trim()}). Use the buttons of the editor for bold, links and pictures`;
  const links = [...(text ?? '').matchAll(/\]\(\s*(<[^>\n]*>|[^)]*)/g), ...(text ?? '').matchAll(/^[\s>*+\-\d.)]*\[(?:\\.|[^\]\\])+\]:\s*(\S.*)$/gm)].map((m) => bare(m[1].replace(/^<|>$/g, '')));
  const odd = links.find((l) => /^[a-z][a-z0-9+.-]*:/.test(l) && !/^(https?|mailto|tel):/.test(l));
  // In the fields above the text any value can end up as a link. A title such as "Data: what we know" is no link.
  const field = (/^---\r?\n([\s\S]*?)\r?\n---/.exec(text ?? '')?.[1] ?? '').split(/\r?\n/).map((l) => bare(l.replace(/^\s*(?:-\s+)?(?:[\w-]+:\s*)?(?:-\s+)?["']?/, ''))).find((v) => /^(javascript|vbscript|file|blob):|^data:(?:[a-z-]+\/[a-z0-9.+-]+)?[;,]/.test(v));
  const bad = odd ?? field;
  return bad ? `a link begins with "${bad.split(':')[0]}:". Links may begin with https:, http:, mailto: or tel:` : null;
}

/** Who has this GitHub account? `people`: [{ id, text }], the profiles on the main branch, so that nobody can give themselves access. */
export function personOf(login, people) {
  const l = (login ?? '').toLowerCase();
  const p = l && people.map(({ id, text }) => ({ id, fm: frontMatter(text) })).find(({ fm }) => String(fm.github ?? '').toLowerCase() === l);
  return p ? { id: p.id, admin: p.fm.access === 'admin' } : null;
}

/**
 * Everything in a change that this person may not do, one sentence each.
 *   me       { id, admin } from personOf
 *   changes  [{ status: 'A' | 'M' | 'D' | …, file }]
 *   before, after   (file) => its text, or null
 *   size     (file) => its size after the change
 *   usedBy   (file) => [[path, text]…] the content that shows an uploaded file, before the change
 */
export function problemsOf(me, changes, { before, after, size, usedBy = () => [] }) {
  if (me.admin) return [];
  const problems = [];
  const mine = (file, fm) => file === `src/content/people/${me.id}.md` || fm.owner === me.id || [].concat(fm.members ?? []).includes(me.id);
  for (const { status, file } of changes) {
    const old = frontMatter(before(file));
    const text = status === 'D' ? null : after(file);
    const now = status === 'D' ? null : frontMatter(text);
    let m;
    if (/^src\/content\/.*\.md$/.test(file) && text !== null) {
      const code = codeIn(text);
      if (code) problems.push(`${file}: ${code}.`);
      const odd = /^src\/content\/(people|projects|notes|publications)\//.test(file) && oddFields(text);
      if (odd) problems.push(`${file}: ${odd}. Please save it again with the editor.`);
    }
    if ((m = /^src\/content\/people\/([^/]+)\.md$/.exec(file))) {
      if (m[1] !== me.id) problems.push(`${file}: you can only edit your own profile (${me.id}).`);
      else if (status !== 'M') problems.push(`${file}: a profile can be edited, not created or deleted, from the member workspace.`);
      else for (const k of LOCKED) if (scalar(old[k]) !== scalar(now[k])) problems.push(`${file}: "${k}" can only be changed by an admin.`);
    } else if ((m = /^src\/content\/(projects|notes)\/[^/]+\.md$/.exec(file))) {
      if (status !== 'A' && old.owner !== me.id) problems.push(`${file}: this ${m[1] === 'notes' ? 'note' : 'project'} belongs to ${old.owner}.`);
      if (now && now.owner !== me.id) problems.push(`${file}: owner must be your own member ID (${me.id}).`);
    } else if (/^src\/content\/publications\/[^/]+\.md$/.test(file)) {
      const listed = (fm) => [].concat(fm.members ?? []).includes(me.id);
      if (status !== 'A' && !listed(old)) problems.push(`${file}: you are not listed as an author of this publication.`);
      if (now && !listed(now)) problems.push(`${file}: the members list must include your own ID (${me.id}).`);
    } else if (/^public\/uploads\/members\//.test(file)) {
      if (status !== 'A' && usedBy(file).some(([path, t]) => !mine(path, frontMatter(t)))) problems.push(`${file}: somebody else's page shows this file.`);
      if (status === 'D') continue;
      if (!UPLOAD_OK.test(file)) problems.push(`${file}: this file type is not allowed.`);
      else if (size(file) > MAX_UPLOAD) problems.push(`${file}: larger than 8 MB.`);
    } else {
      problems.push(`${file}: only admins can change this part of the site.`);
    }
  }
  return problems;
}
