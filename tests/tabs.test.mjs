/** The row of tabs under the header (tabsAt in src/site.ts): which pages it shows, which one it marks, and the way back. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sections, trustPages, tabsAt } from '../src/site.ts';

test('every page of the menu shows the row of its group and is marked in it', () => {
  for (const s of sections) for (const p of s.pages) {
    if (trustPages.some((t) => t.href === p.href)) continue;
    const row = tabsAt(p.href);
    assert.deepEqual(row.pages, s.pages.length > 1 ? s.pages : [], p.href);
    assert.equal(row.current?.href, p.href);
    assert.equal(row.back, undefined);
    if (row.pages.length) assert.equal(row.label, s.label);
  }
});

test('the five pages about trust share one row, which begins with a way back to the row they come from', () => {
  for (const p of trustPages) {
    const row = tabsAt(p.href);
    assert.deepEqual(row.pages, trustPages);
    assert.equal(row.current?.href, p.href);
    assert.ok(row.back, p.href);
    assert.ok(tabsAt(row.back.href).pages.some((q) => q.href === trustPages[0].href), 'the way back leads to a row without a way in again');
  }
});

test('a page below another marks its parent; a brief and a page outside the menu have no tabs', () => {
  assert.equal(tabsAt('/watch/countries/zmb/').current?.href, '/watch/countries/');
  assert.deepEqual(tabsAt('/watch/countries/zmb/brief/').pages, []);
  for (const path of ['/', '/404/', '/no/such/page/']) assert.deepEqual(tabsAt(path).pages, [], path);
});
