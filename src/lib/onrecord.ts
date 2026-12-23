/** Every saved projection (src/data/generated/forecasts/), read once for the methods page and the downloads. The rules are in record.ts. */
import { indicators } from './data';
import { fitted } from './outlooks';
import { sameAs, standing, toSave, type Saved } from './record';

const files = import.meta.glob<{ default: Saved }>('../data/generated/forecasts/*.json', { eager: true });
/** Newest first. */
export const saved: Saved[] = Object.values(files).map((f) => f.default).sort((a, b) => b.saved.localeCompare(a.saved) || a.goal.localeCompare(b.goal));
export const seriesNow = (goal: string) => indicators[goal]?.series ?? {};
export const record = standing(saved, seriesNow);
/** Goals whose projections on the site today differ from the newest saved copy. Saving can fail, and then the page has to say so. */
export const unsaved = fitted.filter((f) => !sameAs(saved.find((s) => s.goal === f.m.key), toSave(f.m, seriesNow(f.m.key), '', null, f.light))).map((f) => f.m);
