import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';
import { site } from '../site';
import { fmtDate } from '../lib/format';
import { news, newsKinds } from '../lib/news';

export async function GET(context: APIContext) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  // Changes in the data are on /new/; they would drown everything else here.
  const items = (await news()).filter((i) => i.kind !== 'data').map((i) => ({ ...i, url: new URL(`${base}${i.href}`, context.site!).href }));
  // A feed reader treats two entries with one address as the same entry and shows only the first.
  const twice = items.find((i, n) => items.findIndex((x) => x.url === i.url) !== n);
  if (twice) throw new Error(`Two entries in the feed have the address ${twice.href}`);
  const people = await getCollection('people');
  const names = (ids: string[]) => ids.map((id) => people.find((x) => x.id === id)?.data.name ?? id).join(', ');
  const home = new URL(`${base}/`, context.site!).href;
  return rss({
    title: `${site.name}: What is new`,
    description: 'New tools and writing from the Africa Public Health Task Force, and every mistake we have corrected.',
    // The channel's link is the site itself, not the host it sits on.
    site: home,
    // Opened in a browser, the feed reads as a page instead of raw XML (see public/rss.css).
    stylesheet: `${base}/rss.css`,
    // dc: authors. h: and show: are read only by the browser view; feed readers skip unknown extensions.
    xmlns: { atom: 'http://www.w3.org/2005/Atom', dc: 'http://purl.org/dc/elements/1.1/', h: 'http://www.w3.org/1999/xhtml', show: 'https://public-health-repos.github.io/Africa-Public-Health-Task-Force/rss/' },
    customData: `<language>en-gb</language><atom:link href="${new URL(`${base}/rss.xml`, context.site!).href}" rel="self" type="application/rss+xml"/><h:a href="${home}new/">See it on the website</h:a>`,
    items: items.map((i) => ({
      title: i.title,
      description: i.text ?? (i.kind === 'correction' ? 'What was wrong, for how long, and what stops it now.' : ''),
      pubDate: new Date(`${i.date}T00:00:00Z`),
      link: i.url,
      categories: [i.label ?? newsKinds.find((k) => k.id === i.kind)!.one],
      customData: `${i.authors?.length ? `<dc:creator>${names(i.authors)}</dc:creator>` : ''}<show:date>${fmtDate(i.date)}</show:date><h:a href="${i.url}">${i.kind === 'correction' ? 'See the correction' : 'Open it'}</h:a>`,
    })),
  });
}
