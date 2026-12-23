/**
 * Every error we have found on this site, in public.
 *
 * Add new entries at the top. Say what was wrong, who could have seen it, how it
 * was found and what now stops it happening again. Never delete an entry.
 * Shown on /corrections/ and in the open data feed at /data/corrections.json.
 */
export interface Correction {
  id: string;
  /** Day the fix was published (YYYY-MM-DD). */
  fixed: string;
  title: string;
  /** Whose mistake it was: ours, or the publisher's. */
  origin: 'ours' | 'source' | 'both';
  /** When the wrong version was on the site. */
  wrongFrom: string;
  wrongTo: string;
  wrong: string;
  found: string;
  fix: string;
  where: { label: string; href: string }[];
  /** Before and after, for a few examples. */
  examples?: { caption: string; head: [string, string, string]; rows: [string, string, string][] };
}

export const corrections: Correction[] = [
  {
    id: 'radiation-readiness', fixed: '2026-12-23', origin: 'source', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Readiness scores for radiation emergencies were wrong in 42 countries',
    wrong: 'WHO publishes each readiness capacity twice: as a ready-made score, and as the single questions it is made of. For one capacity of the fifteen, radiation emergencies, the ready-made scores do not match WHO’s own questions in 42 of 54 African countries for 2025. We showed the ready-made ones. The overall readiness score of each country was right, and so were the other fourteen capacities.',
    found: 'In a full audit on 23 December 2026, when we rebuilt all 270 yearly country totals from their parts. They add up only when the radiation score comes from the questions.',
    fix: 'We now work out every capacity score from its own questions, and check each time that the fifteen add up to WHO’s published total. If they do not, the site says which countries are affected.',
    where: [{ label: 'Readiness', href: '/watch/readiness/' }, { label: 'Country profiles', href: '/watch/countries/' }],
    examples: { caption: 'Radiation emergencies, 2025, out of 100', head: ['Country', 'We showed', 'Correct'], rows: [['Kenya', '20', '80'], ['Nigeria', '20', '80'], ['South Sudan', '100', '20']] },
  },
  {
    id: 'sudan-virus', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Sudan was listed in four outbreak notices about Uganda',
    wrong: 'In early 2025 WHO published four notices about Sudan virus disease, a form of Ebola disease, in Uganda. Our software read the name of the virus as the name of a country, so Sudan appeared on the map and in its own profile for an outbreak it did not have.',
    found: 'In the same audit, by reading every notice of the last two years against the countries we had drawn from it.',
    fix: 'Diseases, places and organisations that contain a country’s name (Sudan virus, Guinea worm, Congo Basin, Papua New Guinea and others) are now set aside before we look for countries. A test with real WHO notices runs before every update of the site.',
    where: [{ label: 'Outbreak signals', href: '/watch/signals/' }, { label: 'Sudan', href: '/watch/countries/sdn/' }],
  },
  {
    id: 'targets-by-country', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Three scorecard targets were not the right ones for a single country in 2026',
    wrong: 'The goal of fewer than 70 maternal deaths per 100,000 live births is for the world as a whole. For any one country the limit is twice the global average, so 140. We had held each country to 70. For tuberculosis and malaria we used milestones for 2025, which have passed; the scorecard now uses the goals for 2030.',
    found: 'In the same audit, by reading each target in the publisher’s own words.',
    fix: 'The scorecard now uses 140 maternal deaths per 100,000 live births, 80% less tuberculosis than in 2015 and 90% less malaria than in 2015. On the new readings, 14 countries meet the maternal target instead of 8, and none yet meets the tuberculosis or malaria goal.',
    where: [{ label: 'Scorecard', href: '/watch/scorecard/' }],
  },
  {
    id: 'wider-notices', fixed: '2026-12-23', origin: 'ours', wrongFrom: '2026-12-05', wrongTo: '2026-12-23',
    title: 'Some WHO notices that name African countries were left out',
    wrong: 'WHO sometimes writes one notice about several parts of the world. If the title named no African country, we did not show it. That left out notices on cholera (August 2025), mpox (December 2025), chikungunya (October 2025), yellow fever (June 2026) and others.',
    found: 'In the same audit, by searching the full text of all 300 recent notices.',
    fix: 'These notices now have their own list, with WHO’s sentence about each country. They are not added to the map or to country totals, because a passing mention is not the same as an outbreak.',
    where: [{ label: 'Wider notices', href: '/watch/signals/#wider' }],
  },
  {
    id: 'unsafe-water', fixed: '2026-12-16', origin: 'both', wrongFrom: '2026-12-07', wrongTo: '2026-12-16',
    title: 'Deaths from unsafe water were wrong in every country for a week',
    wrong: 'On 7 December 2026 WHO split this measure by age group without a change of name. Our software, which expected one figure for each country, kept the last one it read: a single age group instead of everyone. The latest figure was wrong in all 54 countries, often two to four times too high. It came right on 16 December only because WHO changed the file again, and we did not notice at the time. The first copy we hold with the error is from 9 December. No copy was kept on 7 and 8 December, so we give the earlier date.',
    found: 'On 23 December 2026, when we compared each day’s saved copy of our data with the next.',
    fix: 'The measure is now fixed to all ages. More important, any measure that arrives with two different figures for the same country and year is refused, and the last good copy stays, with its date. The same rule now guards all 48 measures.',
    where: [{ label: 'Data explorer', href: '/watch/explorer/?i=wash_mortality' }],
    examples: { caption: 'Deaths per 100,000 people from unsafe water, sanitation and hygiene, latest year', head: ['Country', 'We showed', 'Correct'], rows: [['Zambia', '87.2', '22.7'], ['Tanzania', '55.3', '25.8'], ['Angola', '128.7', '35.6'], ['Guinea-Bissau', '139.9', '46.5']] },
  },
];
