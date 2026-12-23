/**
 * Who made each interactive tool and answers for it. /standards/ promises this for every model and method:
 * a stamp, the authors, their interests, and whether anyone has reviewed it. Shown by components/Made.astro.
 * Add a reviewer here and the review status on the page changes by itself (src/lib/review.ts).
 */
import type { ReviewFields } from '../lib/review';

export interface Tool extends ReviewFields {
  title: string;
  updated: Date;
  status: 'On trial' | 'Confirmed';
  confirmedBy?: { body: string; date: Date; url: string };
  funding?: string;
  /** What the stamp says about this tool, in one or two sentences. */
  says: string;
}
export const tools = {
  outlook: {
    title: 'Road to 2030', authors: ['moses-chisunka'], reviewers: [], externalReviewers: [], updated: new Date('2026-12-23'), status: 'On trial',
    says: 'Our own projection, not WHO’s. We tested it on past years and publish how often it was right. Nobody outside the task force has checked it yet.',
  },
  school: {
    title: 'Measles in one school', authors: ['moses-chisunka'], reviewers: [], externalReviewers: [], updated: new Date('2026-12-23'), status: 'On trial',
    says: 'A simulation, not a forecast for a real school. We compared it with one real outbreak. Nobody outside the task force has checked it yet.',
  },
} satisfies Record<string, Tool>;
