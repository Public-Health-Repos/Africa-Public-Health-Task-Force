/**
 * Figures that WHO adjusts for age.
 *
 * Diabetes grows with age, so it looks rare in a young country. To compare fairly, WHO works out what the figure would be
 * if every country had the same mix of ages. The result is made for comparing. It is not the share of people who have the
 * disease, or who died of it: in 2023 air pollution caused 57 deaths for every 100,000 people in Uganda, and the rate
 * adjusted for age is 285. So every sentence about one of these measures says "adjusted for age", and none of them gives
 * the figure as a number or a share of people.
 *
 * tests/adjusted.test.mjs holds the list against WHO's official names (dictionary.ts) and reads the sentences.
 */
export const ADJUSTED: ReadonlySet<string> = new Set(['air_pollution_deaths', 'diabetes', 'hypertension', 'hypertension_diagnosed', 'hypertension_controlled', 'obesity', 'tobacco']);
export const isAdjusted = (key: string): boolean => ADJUSTED.has(key);

/** What it means, to stand once near the figures. The second sentence was checked against WHO's own figures without the adjustment: they are lower in at least 38 of 44 countries for each measure. */
export const WHY_ADJUSTED = '“Adjusted for age” means worked out as if every country had the same mix of young and old people, so that they can be compared. In most African countries the real figure is lower, because many people there are young.';

/** The unit with what WHO's name of the measure adds to it: "% of adults, adjusted for age", and "litres …, three-year average" for alcohol. WHO's own word is "age-standardised". */
export const ageUnit = (key: string, unit: string): string =>
  ADJUSTED.has(key) ? `${unit.replace(/, age-standardised$/, '')}, adjusted for age` : key === 'alcohol' ? `${unit.replace(/, three-year average$/, '')}, three-year average` : unit;
