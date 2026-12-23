import type { APIRoute } from 'astro';
import { signals, byIso } from '../lib/data';
import { noticeList, noticeFeed } from '../lib/feed.ts';
import { fmtDate, theName } from '../lib/format';
import { full } from '../lib/opendata';
import { u } from '../lib/paths';

/** WHO's outbreak notices that name an African country, for any feed reader. Rebuilt with every refresh of the site. */
export const GET: APIRoute = () =>
  new Response(noticeFeed(noticeList(signals.items, signals.wider), {
    title: 'WHO outbreak notices that name an African country',
    about: 'New Disease Outbreak News from the World Health Organization, picked out by software because they name an African country or are about the African Region. Titles and links are WHO’s. WHO publishes notices about a small share of outbreaks.',
    self: full('/outbreaks.xml'), page: full('/watch/signals/'), pageLabel: 'See the notices on the website', stylesheet: u('/outbreaks.css'), read: signals.fetchedAt,
    name: (iso) => theName(byIso.get(iso)!.name), date: fmtDate,
  }), { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } });
