/** The small trend line in a table or a card. No data in here, so the tests can run it (tests/spark.test.mjs). */
import { bare } from './atmost.ts';

/**
 * An SVG path for a tiny trend line. No line is drawn into `breakAt`, the first year of a new method.
 * With `zero` the scale starts at nought, so the slope matches a percentage printed beside it.
 */
export function sparkPath(points: [number, number][], w = 120, h = 30, breakAt?: number, zero = false): string {
  if (points.length < 2) return '';
  const xs = points.map((p) => p[0]);
  // "Under 0.1" and a plain 0.1 stand level here: a line this small has no room for a sign.
  const ys = points.map((p) => bare(p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = zero ? Math.min(0, ...ys) : Math.min(...ys), y1 = Math.max(...ys);
  const px = (x: number) => 2 + ((x - x0) / (x1 - x0 || 1)) * (w - 4);
  const py = (y: number) => h - 3 - ((y - y0) / (y1 - y0 || 1)) * (h - 6);
  return points.map(([x], i) => `${i && !(breakAt != null && points[i - 1][0] < breakAt && x >= breakAt) ? 'L' : 'M'}${px(x).toFixed(1)} ${py(ys[i]).toFixed(1)}`).join('');
}
