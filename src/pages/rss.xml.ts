import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';
import { site } from '../site';
import { fmtDate } from '../lib/format';

export async function GET(context: APIContext) {
  const posts = (await getCollection('briefings', (p) => !p.data.draft)).sort((a, b) => +b.data.date - +a.data.date);
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const people = await getCollection('people');
  const names = (ids: string[]) => ids.map((id) => people.find((x) => x.id === id)?.data.name ?? id).join(', ');
  const home = new URL(`${base}/`, context.site!).href;
  return rss({
    title: `${site.name}: Briefings`,
    description: 'Situation analyses, methods notes, policy briefs and field notes from the Africa Public Health Task Force.',
    // The channel's link is the site itself, not the host it sits on.
    site: home,
    // Opened in a browser, the feed reads as a page instead of raw XML (see public/rss.css).
    stylesheet: `${base}/rss.css`,
    // dc: authors. h: and show: are read only by the browser view; feed readers skip unknown extensions.
    xmlns: { atom: 'http://www.w3.org/2005/Atom', dc: 'http://purl.org/dc/elements/1.1/', h: 'http://www.w3.org/1999/xhtml', show: 'https://public-health-repos.github.io/Africa-Public-Health-Task-Force/rss/' },
    customData: `<language>en-gb</language><atom:link href="${new URL(`${base}/rss.xml`, context.site!).href}" rel="self" type="application/rss+xml"/><h:a href="${home}briefings/">Read the briefings on the website</h:a>`,
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.summary,
      pubDate: p.data.date,
      link: `${base}/briefings/${p.id}/`,
      categories: [p.data.type, ...p.data.tags],
      customData: `${p.data.authors.length ? `<dc:creator>${names(p.data.authors)}</dc:creator>` : ''}<show:date>${fmtDate(p.data.date)}</show:date><h:a href="${new URL(`${base}/briefings/${p.id}/`, context.site!).href}">Read the briefing</h:a>`,
    })),
  });
}
