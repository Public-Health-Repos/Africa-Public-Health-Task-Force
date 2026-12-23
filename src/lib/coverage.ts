import { byIso, findArea, subnational, type Country } from './data';
import { OLDEST } from './survey.ts';

export interface Coverage {
  africa: boolean;
  countries: Country[];
  /** Areas as written by the author, matched to the atlas where the name is recognised. */
  areas: { name: string; iso3?: string; id?: string }[];
}

/** Read the scope, countries and areas an author set on a briefing or note. */
export function coverageOf(d: { scope: string; countries: string[]; areas: string[] }): Coverage {
  const cs = d.countries.map((i) => byIso.get(i)).filter(Boolean) as Country[];
  const africa = d.scope !== 'Country-specific' || cs.length === 0;
  const areas = d.areas.map((name) => {
    for (const c of cs) {
      const a = findArea(c.iso3, name);
      if (a) return { name: a.name, iso3: c.iso3, id: a.id };
    }
    return { name };
  });
  return { africa, countries: africa ? [] : cs, areas: africa ? [] : areas };
}

export const atlasHref = (slug: string, area?: string) => `/watch/countries/?c=${slug}${area ? `&a=${area}` : ''}`;

/**
 * Does the atlas have survey results for the provinces of this country? One rule for the atlas, the profiles and the
 * list of limits: a survey from 2010 or later. Older ones say little about today.
 */
export const hasSurvey = (iso: string): boolean => Object.values(subnational.countries[iso]?.surveys ?? {}).some((s) => s.year >= OLDEST);
