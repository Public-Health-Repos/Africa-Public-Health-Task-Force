/** The page "Today's data check": what only the reader's browser can add. The page is complete without it. */
import { LATE_AFTER_DAYS, daysBetween, daysSince, longDate } from '../lib/ages';
import { lateSays, pagesPassed, type Answer, type PageCheck } from '../lib/datacheck';

/** Puts another answer in the place of one that is already there. */
const answer = (id: Answer['id'], a: Pick<Answer, 'state' | 'word' | 'says'>) => {
  const box = document.querySelector<HTMLElement>(`[data-answer="${id}"]`);
  if (!box) return;
  box.dataset.state = a.state;
  box.querySelector('b')!.textContent = `${a.word}.`;
  box.querySelector('[data-says]')!.textContent = a.says;
};

// 1. The page is made when the data are read. When that stops, only the reader's clock can tell.
const read = document.querySelector<HTMLElement>('[data-answer="fresh"]')?.dataset.read;
if (read && daysSince(read) >= LATE_AFTER_DAYS) answer('fresh', { state: 'bad', word: 'No', says: lateSays(read, daysBetween(read, new Date().toISOString())) });

// 2. Pick a day of the record: with the slider, or by touching or pointing at it.
const record = document.querySelector<HTMLElement>('[data-record]');
const slider = record?.querySelector<HTMLInputElement>('input[type="range"]');
if (record && slider) {
  const words = [...record.querySelectorAll<HTMLElement>('[data-day-words] li')].map((li) => li.textContent!.trim());
  const say = record.querySelector<HTMLElement>('[data-day-says]')!;
  const pick = (i: number) => {
    slider.value = String(i);
    slider.setAttribute('aria-valuetext', words[i]);
    say.textContent = words[i];
    record.querySelectorAll('.up-cells .on').forEach((c) => c.classList.remove('on'));
    record.querySelectorAll(`.up-cells i:nth-child(${i + 1})`).forEach((c) => c.classList.add('on'));
  };
  slider.addEventListener('input', () => pick(Number(slider.value)));
  const touched = (e: Event) => {
    const cell = (e.target as Element).closest('.up-cells i');
    if (cell) pick([...cell.parentElement!.children].indexOf(cell));
  };
  record.addEventListener('click', touched);
  record.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') touched(e); });
  record.querySelector<HTMLElement>('[data-pick]')!.hidden = false;
  pick(words.length - 1);
}

// 3. The last program to look is the one that reads the finished pages, this one included. Its result comes as a file.
const pages = document.querySelector<HTMLElement>('[data-page-check]');
if (pages) {
  const n = (v: number, one: string, many: string) => `${v.toLocaleString('en-GB')} ${v === 1 ? one : many}`;
  fetch(pages.dataset.pageCheck!)
    .then((r) => (r.ok ? (r.json() as Promise<PageCheck>) : Promise.reject(new Error(String(r.status)))))
    .then((d) => {
      answer('pages', pagesPassed(d));
      const found = d.rules.reduce((t, r) => t + r.found, 0);
      pages.querySelector('[data-pages-say]')!.textContent = `On ${longDate(d.checkedAt)} it read ${n(d.pages, 'page', 'pages')}, ${n(d.links, 'link', 'links')}, ${n(d.pictures, 'picture', 'pictures')} and ${n(d.downloads, 'download', 'downloads')}. ${found ? `It found ${n(found, 'thing', 'things')} to put right.` : 'It found nothing to put right.'}`;
      pages.querySelector('[data-pages-more]')!.textContent = ', and what it found';
      for (const r of d.rules) {
        const rule = pages.querySelector(`[data-rule="${r.id}"]`), mark = rule?.querySelector('span');
        if (!rule || !mark) continue;
        mark.textContent = r.found ? `${r.found} to put right` : 'in order';
        mark.className = `tag ${r.found ? 'warn' : 'brand'}`;
        const list = document.createElement('ul');
        for (const x of d.notes.filter((y) => y.rule === r.id)) {
          const li = document.createElement('li');
          li.append(Object.assign(document.createElement('a'), { href: `${pages.dataset.base}${x.page.replace(/^\//, '')}`, textContent: x.page }), `${x.pages > 1 ? ` and ${n(x.pages - 1, 'other page', 'other pages')}` : ''}: ${x.what}`);
          list.append(li);
        }
        if (list.children.length) rule.append(list);
      }
    })
    .catch(() => {}); // The sentence that is already there tells where to find the result.
}
