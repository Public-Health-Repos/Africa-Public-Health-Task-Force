/**
 * What the trials of our methods found, as numbers for a picture. Every figure here is already in the text of its
 * method (src/content/breakthroughs/), and tests/trials.test.mjs fails if one is not. So a new result goes into the
 * text first. The published texts give no ranges, and the pictures say so.
 */

/** Outbreaks found out of every 100, by each method on the same reports. */
export interface Race { kind: 'found'; when: string; trial: string; rows: { name: string; found: number; ours?: true }[]; result: string }
/** Outbreaks found with a change, less those found without it, out of every 100. */
export interface Gain { kind: 'gain'; when: string; trial: string; rows: { name: string; points: number }[]; result: string }
export interface Tested {
  /** In plain words: how, against what, and where it did not win. */
  how: string;
  against: string;
  lost: string;
  pictures: (Race | Gain)[];
}

export const TRIALS: Record<string, Tested> = {
  'reading-late-reports': {
    how: 'We ran EpiSphere with and without the rule on the same simulated reports, 10 times over. Both were allowed the same number of false alarms.',
    against: 'EpiSphere itself, without the rule.',
    lost: 'Where no missed case ever arrives late, the rule finds 1.8 points fewer outbreaks. A district can switch it off.',
    pictures: [
      {
        kind: 'gain',
        when: 'Extra outbreaks found with the rule, of every 100',
        trial: 'Trial T1, 10 repeats each. Each row says how many cases from missed weeks arrive late. Three quarters was tested too, but our text gives no figure for it.',
        rows: [
          { name: 'All of them', points: 12.5 },
          { name: 'Half', points: 7.9 },
          { name: 'A quarter', points: 3.0 },
          { name: 'None', points: -1.8 },
        ],
        result: 'The more cases arrive late, the more the rule helps. With none, it finds fewer outbreaks.',
      },
    ],
  },
  'district-season': {
    how: 'In simulated districts of 12 units, four units had reported for only one year. We ran EpiSphere with and without the district’s season, in 10 repeats.',
    against: 'EpiSphere itself, without the district’s season.',
    lost: 'It did not lose in this trial. But all the units shared one season, and in a real district they may not.',
    pictures: [
      {
        kind: 'found',
        when: 'New units, with one year of reports',
        trial: 'Trial T4, 10 repeats. Outbreaks found, of every 100.',
        rows: [
          { name: 'With the season', found: 80.5, ours: true },
          { name: 'Without it', found: 56.1 },
        ],
        result: 'Better, in all 10 repeats.',
      },
    ],
  },
  'episphere-detection': {
    how: 'We built every method from its published paper and gave each the same simulated reports. All were allowed the same number of false alarms.',
    against: 'Improved Farrington, the original Farrington method, seasonal regression and EARS C2.',
    lost: 'With 15% of weeks missing, no late cases and its catch-up rule left on, it was 3.3 points behind seasonal regression.',
    pictures: [
      {
        kind: 'found',
        when: 'Reports missing and late',
        trial: 'Trial T3, 10 repeats. 15% of weeks missing, half of their cases sent late. Outbreaks found, of every 100.',
        rows: [
          { name: 'EpiSphere', found: 84.5, ours: true },
          { name: 'Seasonal regression', found: 65.9 },
          { name: 'Improved Farrington', found: 61.6 },
          { name: 'Original Farrington', found: 54.7 },
          { name: 'EARS C2', found: 49.3 },
        ],
        result: 'Better than all four.',
      },
      {
        kind: 'found',
        when: 'Reports missing, but none late',
        trial: 'Trial T7. 15% of weeks missing, catch-up rule switched off as its own checks advise. Outbreaks found, of every 100.',
        rows: [
          { name: 'Seasonal regression', found: 85.8 },
          { name: 'EpiSphere', found: 85.0, ours: true },
          { name: 'Improved Farrington', found: 83.5 },
        ],
        result: 'As good as both, and no better.',
      },
    ],
  },
};

/** "+12.5" and "−1.8", with a real minus sign. */
export const points = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

/** The figures of a list of evidence that no picture of the same method shows yet, so that nothing is said twice. */
export function notDrawn<T extends { figure: string }>(evidence: T[], t: Tested | undefined): T[] {
  const drawn = new Set((t?.pictures ?? []).flatMap((p) => p.rows.map((r) => Math.abs('found' in r ? r.found : r.points))));
  return evidence.filter((e) => !(e.figure.match(/\d+(?:\.\d+)?/g) ?? []).every((n) => drawn.has(Number(n))));
}
