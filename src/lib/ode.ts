/**
 * The solver behind every model in the Model Lab that runs in time.
 *
 * Fourth-order Runge-Kutta with a fixed step. It works in place and creates nothing
 * while it runs, so hundreds of outbreaks fit in a moment on a cheap phone.
 *
 * A response, a flood or a vaccine campaign starts and stops at the edge of a day.
 * The caller decides what is switched on before each step, so no step ever straddles
 * the moment something changes. That keeps the full accuracy of the method.
 */

/** Writes the rate of change of each quantity in `y` into `out`. */
export type Rates = (y: Float64Array, out: Float64Array) => void;

/** Makes a stepper for a system of `n` quantities. Call it with the rates, the state (changed in place) and the step. */
export function stepper(n: number): (f: Rates, y: Float64Array, h: number) => void {
  const k1 = new Float64Array(n);
  const k2 = new Float64Array(n);
  const k3 = new Float64Array(n);
  const k4 = new Float64Array(n);
  const mid = new Float64Array(n);
  return (f, y, h) => {
    f(y, k1);
    for (let i = 0; i < n; i++) mid[i] = y[i] + (h / 2) * k1[i];
    f(mid, k2);
    for (let i = 0; i < n; i++) mid[i] = y[i] + (h / 2) * k2[i];
    f(mid, k3);
    for (let i = 0; i < n; i++) mid[i] = y[i] + h * k3[i];
    f(mid, k4);
    for (let i = 0; i < n; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  };
}

/**
 * Steps in a day, given the fastest rate in the system (per day). Slow diseases need two;
 * a very fast one needs more, or the answer drifts. Checked in tests/models.test.mjs:
 * twice as many steps change no printed number.
 */
export const stepsPerDay = (fastest: number): number => Math.max(2, Math.ceil(fastest * 2));

/**
 * The share of the people at risk who are never infected when an outbreak runs its course
 * with nothing done: the exact answer, from the final-size equation
 *   ln(S∞ / S0) = -R0 · (S0 - S∞ + I0)
 * with S0 and I0 as shares of the population. Used to test the engines.
 */
export function finalSusceptible(r0: number, s0: number, i0: number): number {
  let lo = 0;
  let hi = s0;
  // The left side falls and the right side rises as S∞ grows, so halving the gap always finds the one answer below S0.
  for (let k = 0; k < 200; k++) {
    const s = (lo + hi) / 2;
    if (Math.log(s / s0) + r0 * (s0 - s + i0) < 0) lo = s;
    else hi = s;
  }
  return (lo + hi) / 2;
}
