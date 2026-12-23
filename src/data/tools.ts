/**
 * Who made each interactive tool and answers for it. /standards/ promises this for every model and method:
 * a stamp, the authors, their interests, and whether anyone has reviewed it. Shown by components/Made.astro.
 * Add a reviewer here and the review status on the page changes by itself (src/lib/review.ts).
 */
import type { ReviewFields } from '../lib/review';

export interface Tool extends ReviewFields {
  title: string;
  /** What it is, for the register on /research/ and the counts. */
  kind: 'Simulation' | 'Comparison';
  updated: Date;
  status: 'On trial' | 'Confirmed';
  confirmedBy?: { body: string; date: Date; url: string };
  funding?: string;
  /** What the stamp says about this tool, in one or two sentences. */
  says: string;
}
export const tools = {
  outlook: {
    title: 'Road to 2030', kind: 'Simulation', authors: ['moses-chisunka'], reviewers: [], externalReviewers: [], updated: new Date('2026-12-23'), status: 'On trial',
    says: 'Our own projection, not WHO’s. We tested it on past years and publish how often it was right. Nobody outside the task force has checked it yet.',
  },
  school: {
    title: 'Measles in one school', kind: 'Simulation', authors: ['moses-chisunka'], reviewers: [], externalReviewers: [], updated: new Date('2026-12-23'), status: 'On trial',
    says: 'A simulation, not a forecast for a real school. We compared it with one real outbreak. Nobody outside the task force has checked it yet.',
  },
  compare: {
    title: 'Compare two measures', kind: 'Comparison', authors: ['moses-chisunka'], reviewers: [], externalReviewers: [], updated: new Date('2026-12-23'), status: 'On trial',
    says: 'The figures are WHO’s, the calculation is ours. A second program gave the same answers for four pairs. Nobody outside the task force has checked it yet.',
  },
} satisfies Record<string, Tool>;
