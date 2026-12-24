/**
 * Do the words on the download page still fit what WHO sent today? WHO can publish an exact figure where it gave only a limit,
 * or number its notices in another way, without doing anything wrong. So a failure here never stops the publishing (see deploy.yml).
 * It tells a person which words to change. Rules that must always hold are in the folder above.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEANINGS } from '../../src/lib/dictionary.ts';
import { byRow } from '../../src/lib/figures.ts';
import { noticeList } from '../../src/lib/feed.ts';

const read = (f) => JSON.parse(readFileSync(new URL(`../../src/data/generated/${f}`, import.meta.url), 'utf8'));
const { indicators } = read('indicators.json');
const signals = read('signals.json');

test('a measure says in words that it has limits exactly when its figures do', () => {
  for (const [key, ind] of Object.entries(indicators)) {
    if (!ind?.series) continue;
    const m = byRow(ind), signs = new Set([m.signs, m.signsBySex?.F, m.signsBySex?.M].flatMap((s) => Object.values(s ?? {}).flat()).flatMap(([, ...three]) => three).filter(Boolean));
    assert.equal(Boolean(MEANINGS[key].limits), signs.size > 0, key);
    // The words name the sign that this measure has: “<100”, or “>98”.
    for (const sign of signs) assert.ok(MEANINGS[key].limits.includes(sign), `${key}: ${sign}`);
  }
});
test('every real notice has WHO’s number, a day and an address at WHO', () => {
  const list = noticeList(signals.items, signals.wider);
  for (const n of list) {
    assert.match(n.id, /^(\d{4}-)?DON\d+$/);
    assert.match(n.date, /^\d{4}-\d\d-\d\d/);
    assert.match(n.url, /^https:\/\/www\.who\.int\/emergencies\/disease-outbreak-news\/item\//);
  }
});
