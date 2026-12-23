/** Every saved projection (src/data/generated/forecasts/), read once for the methods page and the downloads. The rules are in record.ts. */
import { indicators } from './data';
import { standing, type Saved } from './record';

const files = import.meta.glob<{ default: Saved }>('../data/generated/forecasts/*.json', { eager: true });
/** Newest first. */
export const saved: Saved[] = Object.values(files).map((f) => f.default).sort((a, b) => b.saved.localeCompare(a.saved) || a.goal.localeCompare(b.goal));
export const seriesNow = (goal: string) => indicators[goal]?.series ?? {};
export const record = standing(saved, seriesNow);
