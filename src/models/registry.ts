/**
 * Model Lab engines.
 *
 * Every model is a pure function from parameters to a chart and a few read-outs,
 * so the same code runs at build time (the default scenario is visible without
 * JavaScript) and in the browser (sliders). To add a model: write a ModelDef
 * here, register it in `models`, and add a page under src/content/models/.
 *
 * These are teaching and exploration tools. They are deliberately simple and
 * are NOT calibrated to any real outbreak.
 */
import type { ChartSpec } from '../lib/linechart';

export interface Param {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  help?: string;
  group?: string;
}
export interface Readout {
  label: string;
  value: string;
  note?: string;
}
export interface ModelResult {
  spec: ChartSpec;
  readouts: Readout[];
}
export interface ModelDef {
  id: string;
  chartTitle: string;
  chartSub: string;
  params: Param[];
  presets: { label: string; values: Record<string, number> }[];
  /** A short line under the scenario buttons, when one is needed to use them well. */
  presetNote?: string;
  equations: string;
  run(p: Record<string, number>): ModelResult;
}
type P = Record<string, number>;

const int = (v: number) => Math.round(v).toLocaleString('en-GB');
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

/** Classic fourth-order Runge-Kutta step for a system of ODEs. */
function rk4(f: (t: number, y: number[]) => number[], t: number, y: number[], h: number): number[] {
  const add = (a: number[], b: number[], s: number) => a.map((v, i) => v + b[i] * s);
  const k1 = f(t, y);
  const k2 = f(t + h / 2, add(y, k1, h / 2));
  const k3 = f(t + h / 2, add(y, k2, h / 2));
  const k4 = f(t + h, add(y, k3, h));
  return y.map((v, i) => Math.max(0, v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
}

// ---------------------------------------------------------------------------
// 1. SEIR with a timed response
// ---------------------------------------------------------------------------
function seirRun(p: P, withResponse: boolean) {
  const N = p.population;
  const sigma = 1 / p.latent;
  const gamma = 1 / p.infectious;
  const beta0 = p.r0 * gamma;
  const days = 365;
  const h = 0.25;
  let y = [N * (1 - p.immune / 100) - p.seed, 0, p.seed, N * (p.immune / 100), 0]; // S E I R, cumulative infections
  const I: number[] = [];
  const cum: number[] = [];
  const f = (t: number, [S, E, Inf]: number[]) => {
    const on = withResponse && t >= p.start;
    const beta = beta0 * (on ? 1 - p.contact / 100 : 1);
    const vax = on ? (p.vaccination / 100) * S : 0;
    const inc = (beta * S * Inf) / N;
    return [-inc - vax, inc - sigma * E, sigma * E - gamma * Inf, gamma * Inf + vax, inc];
  };
  for (let d = 0; d <= days; d++) {
    I.push(y[2]);
    cum.push(y[4] + p.seed);
    for (let k = 0; k < 1 / h; k++) y = rk4(f, d + k * h, y, h);
  }
  return { I, cum, total: cum.at(-1)! };
}

const seir: ModelDef = {
  id: 'seir',
  chartTitle: 'People infectious at the same time',
  chartSub: 'With the response you set, against no response at all',
  params: [
    { id: 'population', label: 'Population', min: 10_000, max: 2_000_000, step: 10_000, value: 500_000, group: 'Setting' },
    { id: 'immune', label: 'Already immune', min: 0, max: 90, step: 1, value: 0, unit: '%', help: 'From past infection or vaccination, before the outbreak.' },
    { id: 'seed', label: 'Infectious people on day 0', min: 1, max: 200, step: 1, value: 10 },
    { id: 'r0', label: 'Basic reproduction number (R0)', min: 0.5, max: 18, step: 0.1, value: 2.5, group: 'Disease', help: 'New infections caused by one case in a fully susceptible population.' },
    { id: 'latent', label: 'Latent period', min: 1, max: 14, step: 0.5, value: 5, unit: ' days', help: 'Infected but not yet infectious.' },
    { id: 'infectious', label: 'Infectious period', min: 1, max: 14, step: 0.5, value: 6, unit: ' days' },
    { id: 'ifr', label: 'Deaths per 100 people infected', min: 0, max: 90, step: 0.5, value: 1 },
    { id: 'start', label: 'Response starts on day', min: 0, max: 200, step: 1, value: 40, group: 'Response' },
    { id: 'contact', label: 'Reduction in transmission', min: 0, max: 90, step: 1, value: 60, unit: '%', help: 'Combined effect of isolation, contact tracing, distancing and hygiene.' },
    { id: 'vaccination', label: 'Vaccination pace', min: 0, max: 3, step: 0.05, value: 0, unit: '% of susceptibles per day', help: 'Assumes an all-or-nothing vaccine that works immediately.' },
  ],
  presets: [
    // Each disease sets everything it depends on, so no setting is left over from the one before.
    { label: 'Respiratory virus', values: { r0: 2.5, latent: 5, infectious: 6, ifr: 1, immune: 0, contact: 60, vaccination: 0, start: 40 } },
    { label: 'Measles-like', values: { r0: 15, latent: 10, infectious: 8, ifr: 1, immune: 70, contact: 0, vaccination: 2, start: 21 } },
    { label: 'Ebola-like', values: { r0: 1.8, latent: 9, infectious: 7, ifr: 50, immune: 0, contact: 50, vaccination: 0.5, start: 60 } },
    { label: 'Late response', values: { start: 120 } },
    { label: 'Early response', values: { start: 14 } },
  ],
  presetNote: '“Late” and “Early” change only the day the response starts.',
  equations: `dS/dt = -β(t)·S·I/N - v(t)·S
dE/dt =  β(t)·S·I/N - σ·E
dI/dt =  σ·E - γ·I
dR/dt =  γ·I + v(t)·S

β = R0·γ before the response, R0·γ·(1 - reduction) after
σ = 1 / latent period      γ = 1 / infectious period`,
  run(p) {
    const base = seirRun(p, false);
    const resp = seirRun(p, true);
    const x = base.I.map((_, i) => i);
    const peak = Math.max(...resp.I);
    const peakDay = resp.I.indexOf(peak);
    const averted = Math.max(0, base.total - resp.total);
    const s0 = 1 - p.immune / 100;
    return {
      spec: {
        x,
        xFmt: 'day',
        xLabel: 'Days since first cases',
        yLabel: 'People infectious',
        marks: [{ x: p.start, label: 'Response starts' }],
        series: [
          { name: 'No response', values: base.I.map(Math.round), slot: 'muted', dashed: true },
          { name: 'With response', values: resp.I.map(Math.round), slot: 2 },
        ],
      },
      readouts: [
        { label: 'Peak infectious', value: int(peak), note: `on day ${peakDay}` },
        { label: 'Total infected', value: int(resp.total), note: `${pct(resp.total / p.population)} of the population` },
        { label: 'Infections averted', value: int(averted), note: 'against no response, in one year' },
        { label: 'Deaths averted', value: int((averted * p.ifr) / 100), note: `at ${p.ifr} ${p.ifr === 1 ? 'death' : 'deaths'} per 100 infected` },
        { label: 'Effective R at start', value: (p.r0 * s0).toFixed(2), note: p.r0 * s0 > 1 ? 'above 1: the outbreak grows' : 'below 1: it fades out' },
        { label: 'Herd immunity threshold', value: p.r0 > 1 ? pct(1 - 1 / p.r0) : 'n/a', note: 'share immune needed to stop spread' },
      ],
    };
  },
};

// ---------------------------------------------------------------------------
// 2. Cholera: SIWR (person-to-person plus a water reservoir)
// ---------------------------------------------------------------------------
function siwrRun(p: P, withResponse: boolean) {
  const N = p.population;
  const gamma = 1 / p.infectious;
  const xi = 1 / p.decay;
  const bI = p.rPerson * gamma;
  const bW0 = p.rWater * gamma;
  const days = 365;
  const h = 0.25;
  const veff = (p.coverage / 100) * (p.effectiveness / 100);
  // Fractions of the population: S, I, R, W (scaled water contamination), cumulative incidence.
  let y = [1 - p.seed / N, p.seed / N, 0, 0, 0];
  const inc: number[] = [];
  const f = (t: number, [S, I, , W]: number[]) => {
    const on = withResponse && t >= p.start;
    const flood = p.floodDay > 0 && t >= p.floodDay && t < p.floodDay + 30 ? p.floodBoost : 1;
    const bW = bW0 * flood * (on ? 1 - p.wash / 100 : 1);
    // A two-week vaccination campaign moves people from S to R.
    const vax = on && t < p.start + 14 ? (veff / 14) * (S > 0 ? 1 : 0) : 0;
    const force = bI * S * I + bW * S * W;
    return [-force - Math.min(vax, S), force - gamma * I, gamma * I + Math.min(vax, S), xi * (I - W), force];
  };
  let prev = 0;
  for (let d = 0; d <= days; d++) {
    for (let k = 0; k < 1 / h; k++) y = rk4(f, d + k * h, y, h);
    inc.push((y[4] - prev) * N);
    prev = y[4];
  }
  return { inc, total: y[4] * N };
}

const cholera: ModelDef = {
  id: 'cholera',
  chartTitle: 'New cholera cases per day',
  chartSub: 'With the response you set, against no response at all',
  params: [
    { id: 'population', label: 'Population at risk', min: 5_000, max: 1_000_000, step: 5_000, value: 200_000, group: 'Setting' },
    { id: 'seed', label: 'Cases on day 0', min: 1, max: 100, step: 1, value: 10 },
    { id: 'rWater', label: 'Waterborne transmission (R0 share)', min: 0, max: 4, step: 0.05, value: 2, group: 'Disease', help: 'Infections each case causes through contaminated water.' },
    { id: 'rPerson', label: 'Person-to-person transmission (R0 share)', min: 0, max: 2, step: 0.05, value: 0.5, help: 'Infections each case causes through direct contact, food and households.' },
    { id: 'infectious', label: 'Infectious period', min: 2, max: 10, step: 0.5, value: 5, unit: ' days' },
    { id: 'decay', label: 'Vibrio survival in water', min: 2, max: 60, step: 1, value: 10, unit: ' days', help: 'Longer survival means a slower, longer outbreak.' },
    { id: 'floodDay', label: 'Flood begins on day (0 = no flood)', min: 0, max: 200, step: 5, value: 0, group: 'Climate shock' },
    { id: 'floodBoost', label: 'Waterborne spread during flood', min: 1, max: 3, step: 0.1, value: 1.8, unit: '× normal', help: 'Applied for 30 days from the flood.' },
    { id: 'start', label: 'Response starts on day', min: 0, max: 200, step: 1, value: 60, group: 'Response' },
    { id: 'wash', label: 'WASH: cut in waterborne exposure', min: 0, max: 90, step: 1, value: 50, unit: '%', help: 'Chlorination, safe water points, sanitation.' },
    { id: 'coverage', label: 'Oral vaccine campaign coverage', min: 0, max: 90, step: 1, value: 0, unit: '%', help: 'Delivered over two weeks from the start of the response.' },
    { id: 'effectiveness', label: 'Vaccine effectiveness', min: 0, max: 100, step: 1, value: 60, unit: '%' },
  ],
  presets: [
    { label: 'WASH only', values: { wash: 50, coverage: 0, start: 60, floodDay: 0 } },
    { label: 'WASH and vaccine', values: { wash: 50, coverage: 60, start: 60, floodDay: 0 } },
    { label: 'Flood at day 40', values: { floodDay: 40, floodBoost: 1.8 } },
    { label: 'Response before the rains', values: { start: 20, wash: 50, coverage: 60, floodDay: 40 } },
  ],
  equations: `dS/dt = -βI·S·I - βW(t)·S·W - campaign
dI/dt =  βI·S·I + βW(t)·S·W - γ·I
dR/dt =  γ·I + campaign
dW/dt =  ξ·(I - W)

R0 = (βI + βW) / γ        ξ = 1 / survival time in water
βW is multiplied by the flood factor for 30 days, and cut by WASH after the response starts`,
  run(p) {
    const base = siwrRun(p, false);
    const resp = siwrRun(p, true);
    const x = base.inc.map((_, i) => i);
    const peak = Math.max(...resp.inc);
    const marks = [{ x: p.start, label: 'Response' }];
    if (p.floodDay > 0) marks.push({ x: p.floodDay, label: 'Flood' });
    const averted = Math.max(0, base.total - resp.total);
    return {
      spec: {
        x,
        xFmt: 'day',
        xLabel: 'Days since first cases',
        yLabel: 'New cases per day',
        marks,
        series: [
          { name: 'No response', values: base.inc.map((v) => Math.round(v)), slot: 'muted', dashed: true },
          { name: 'With response', values: resp.inc.map((v) => Math.round(v)), slot: 1 },
        ],
      },
      readouts: [
        { label: 'R0 (both routes)', value: (p.rWater + p.rPerson).toFixed(2), note: `${pct(p.rWater / Math.max(0.01, p.rWater + p.rPerson))} through water` },
        { label: 'Total cases', value: int(resp.total), note: `attack rate ${pct(resp.total / p.population, 1)}` },
        { label: 'Peak cases per day', value: int(peak), note: `on day ${resp.inc.indexOf(peak)}` },
        { label: 'Cases averted', value: int(averted), note: base.total > 0 ? `${pct(averted / base.total)} of the no-response total` : '' },
      ],
    };
  },
};

// ---------------------------------------------------------------------------
// 3. Malaria: Ross-Macdonald with reported versus effective net coverage
// ---------------------------------------------------------------------------
function malariaRun(p: P, coverage: number) {
  const a0 = p.biting;
  const b = 0.3; // mosquito-to-human transmission probability per infectious bite
  const c = 0.3; // human-to-mosquito transmission probability per bite
  const r = 1 / p.recovery;
  const mu0 = 1 / p.lifespan;
  const tau = 10; // days for the parasite to develop in the mosquito
  const R = (a: number, mu: number) => (p.density * a * a * b * c * Math.exp(-mu * tau)) / (r * mu);
  const R0 = R(a0, mu0);
  // Start at the no-net equilibrium.
  let x = R0 > 1 ? (R0 - 1) / (R0 + (a0 * c) / mu0) : 0.001;
  let yv = (a0 * c * x) / (a0 * c * x + mu0);
  const a = a0 * (1 - (p.indoor / 100) * coverage);
  const mu = mu0 * (1 + (p.kill / 100) * coverage);
  const f = (_t: number, [X, Y]: number[]) => [p.density * a * b * Math.exp(-mu * tau) * Y * (1 - X) - r * X, a * c * X * (1 - Y) - mu * Y];
  const months = 36;
  const prev: number[] = [];
  let y = [x, yv];
  for (let m = 0; m <= months; m++) {
    prev.push(y[0] * 100);
    for (let k = 0; k < 60; k++) y = rk4(f, 0, y, 0.5); // 30 days in half-day steps
  }
  return { prev, R0, Rc: R(a, mu) };
}

const malaria: ModelDef = {
  id: 'malaria-nets',
  chartTitle: 'Share of people carrying malaria parasites',
  chartSub: 'Three years after a net distribution, starting from the no-net equilibrium',
  params: [
    { id: 'usage', label: 'People sleeping under a net', min: 0, max: 100, step: 1, value: 80, unit: '%', group: 'Nets', help: 'What a coverage survey usually reports.' },
    { id: 'intact', label: 'Nets still intact', min: 0, max: 100, step: 1, value: 50, unit: '%', help: 'A torn net lets some mosquitoes through, but it is still better than no net. Effective coverage = usage × intact.' },
    { id: 'indoor', label: 'Bites that nets can block', min: 30, max: 100, step: 1, value: 80, unit: '%', help: 'Share of bites taken indoors during sleeping hours.' },
    { id: 'kill', label: 'Added mosquito mortality at full coverage', min: 0, max: 100, step: 5, value: 30, unit: '%', help: 'Insecticide effect; lower where resistance is common.' },
    { id: 'density', label: 'Mosquitoes per person', min: 1, max: 60, step: 1, value: 2, group: 'Transmission setting' },
    { id: 'biting', label: 'Bites per mosquito per day', min: 0.05, max: 0.5, step: 0.01, value: 0.3 },
    { id: 'lifespan', label: 'Mosquito lifespan', min: 4, max: 20, step: 0.5, value: 8, unit: ' days' },
    { id: 'recovery', label: 'Time to clear infection', min: 30, max: 300, step: 5, value: 100, unit: ' days' },
  ],
  presets: [
    { label: 'Nets look fine on paper', values: { usage: 80, intact: 50 } },
    { label: 'Nets repaired or replaced', values: { usage: 80, intact: 95 } },
    { label: 'Insecticide resistance', values: { kill: 5 } },
    { label: 'Intense transmission', values: { density: 10 } },
  ],
  equations: `dx/dt = m·a·b·e^(-μτ)·y·(1 - x) - r·x      x = share of people infected
dy/dt = a·c·x·(1 - y) - μ·y                y = share of mosquitoes infectious

R0 = m·a²·b·c·e^(-μτ) / (r·μ)
Nets:  a → a·(1 - blockable × coverage)     μ → μ·(1 + kill × coverage)
Effective coverage = usage × share of nets intact`,
  run(p) {
    const reported = p.usage / 100;
    const effective = reported * (p.intact / 100);
    const none = malariaRun(p, 0);
    const rep = malariaRun(p, reported);
    const eff = malariaRun(p, effective);
    const x = none.prev.map((_, i) => i);
    const end = (s: number[]) => `${s.at(-1)!.toFixed(1)}%`;
    return {
      spec: {
        x,
        xFmt: 'num',
        xLabel: 'Months since distribution',
        yLabel: 'Prevalence (%)',
        decimals: 1,
        yMax: Math.max(10, Math.ceil(none.prev[0] / 10) * 10),
        series: [
          { name: 'No nets', values: none.prev, slot: 'muted', dashed: true },
          { name: 'Reported coverage (all nets assumed intact)', values: rep.prev, slot: 3 },
          { name: 'Effective coverage (damaged nets counted out)', values: eff.prev, slot: 2 },
        ],
      },
      readouts: [
        { label: 'Reported coverage', value: pct(reported), note: 'what the survey says' },
        { label: 'Effective coverage', value: pct(effective), note: 'usage × intact nets' },
        { label: 'R0 without nets', value: none.R0.toFixed(1) },
        { label: 'Rc, reported', value: rep.Rc.toFixed(2), note: rep.Rc < 1 ? 'below 1: elimination possible' : 'above 1: malaria persists' },
        { label: 'Rc, effective', value: eff.Rc.toFixed(2), note: eff.Rc < 1 ? 'below 1: elimination possible' : 'above 1: malaria persists' },
        { label: 'Prevalence at 3 years', value: end(eff.prev), note: `${end(rep.prev)} if every net were intact` },
      ],
    };
  },
};

// ---------------------------------------------------------------------------
// 4. Aberration detection sandbox (EARS C2-style rule on weekly counts)
// ---------------------------------------------------------------------------
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function poisson(lambda: number, rand: () => number): number {
  if (lambda > 60) {
    // Normal approximation for large means.
    const u = Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
    return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * u));
  }
  const L = Math.exp(-lambda);
  let k = 0;
  let prod = 1;
  do {
    k++;
    prod *= rand();
  } while (prod > L);
  return k - 1;
}

const detection: ModelDef = {
  id: 'detection',
  chartTitle: 'Weekly reported cases and the alert threshold',
  chartSub: 'Simulated data. Ringed weeks are the ones the rule would flag.',
  params: [
    { id: 'baseline', label: 'Usual cases per week', min: 2, max: 100, step: 1, value: 20, group: 'Background' },
    { id: 'season', label: 'Seasonal swing', min: 0, max: 80, step: 5, value: 30, unit: '%', help: 'Peak-to-mean variation over a 52-week cycle.' },
    { id: 'seed', label: 'Random draw', min: 1, max: 50, step: 1, value: 7, help: 'Change this to see how much is luck.' },
    { id: 'onset', label: 'Outbreak starts in week', min: 20, max: 95, step: 1, value: 70, group: 'Outbreak' },
    { id: 'size', label: 'Peak size', min: 1, max: 5, step: 0.1, value: 2.2, unit: '× usual' },
    { id: 'duration', label: 'Outbreak length', min: 2, max: 16, step: 1, value: 8, unit: ' weeks' },
    { id: 'k', label: 'Threshold', min: 1, max: 4, step: 0.25, value: 3, unit: ' SD above baseline', group: 'Detection rule', help: 'Lower catches more outbreaks and raises more false alarms.' },
    { id: 'window', label: 'Baseline window', min: 4, max: 12, step: 1, value: 7, unit: ' weeks', help: 'Weeks used to learn what "normal" looks like, after a 2-week gap.' },
  ],
  presets: [
    { label: 'Standard rule (3 SD)', values: { k: 3, window: 7 } },
    { label: 'Sensitive rule (2 SD)', values: { k: 2, window: 7 } },
    { label: 'Small, slow outbreak', values: { size: 1.5, duration: 14 } },
    { label: 'Sharp outbreak', values: { size: 4, duration: 4 } },
    { label: 'Strong seasonality', values: { season: 70 } },
  ],
  equations: `For each week t:
  baseline = counts in weeks t-2-w … t-3   (w = window, 2-week guard band)
  threshold(t) = mean(baseline) + k · SD(baseline)
  flag week t if count(t) > threshold(t)

Counts are Poisson draws around a seasonal mean, with a bell-shaped outbreak added.`,
  run(p) {
    const weeks = 104;
    const rand = rng(Math.round(p.seed) * 7919);
    const counts: number[] = [];
    const inOutbreak: boolean[] = [];
    for (let w = 1; w <= weeks; w++) {
      const seasonal = p.baseline * (1 + (p.season / 100) * Math.sin((2 * Math.PI * (w - 10)) / 52));
      const rel = (w - p.onset) / p.duration;
      const active = rel >= 0 && rel <= 1;
      const bump = active ? p.baseline * (p.size - 1) * Math.sin(Math.PI * rel) : 0;
      inOutbreak.push(active);
      counts.push(poisson(Math.max(0.1, seasonal + bump), rand));
    }
    const threshold: (number | null)[] = [];
    const flags: number[] = [];
    for (let i = 0; i < weeks; i++) {
      const from = i - 2 - p.window;
      if (from < 0) {
        threshold.push(null);
        continue;
      }
      const base = counts.slice(from, i - 2);
      const mean = base.reduce((a, b) => a + b, 0) / base.length;
      const sd = Math.sqrt(base.reduce((a, b) => a + (b - mean) ** 2, 0) / (base.length - 1));
      const th = mean + p.k * Math.max(sd, 0.5);
      threshold.push(Math.round(th * 10) / 10);
      if (counts[i] > th) flags.push(i);
    }
    const hits = flags.filter((i) => inOutbreak[i]);
    const falseAlarms = flags.filter((i) => !inOutbreak[i]).length;
    const delay = hits.length ? hits[0] + 1 - p.onset : null;
    const outbreakWeeks = inOutbreak.filter(Boolean).length;
    return {
      spec: {
        x: counts.map((_, i) => i + 1),
        xFmt: 'week',
        xLabel: 'Week',
        yLabel: 'Cases',
        marks: [{ x: p.onset, label: 'Outbreak starts' }],
        series: [
          { name: 'Weekly cases', values: counts, kind: 'bar', slot: 'muted', flags },
          { name: 'Alert threshold', values: threshold, slot: 'alert' },
        ],
      },
      readouts: [
        { label: 'Detected?', value: hits.length ? 'Yes' : 'Missed', note: hits.length ? `first flag in week ${hits[0] + 1}` : 'no outbreak week crossed the threshold' },
        { label: 'Detection delay', value: delay == null ? 'n/a' : `${delay} wk`, note: 'from true start to first flag' },
        { label: 'Outbreak weeks flagged', value: `${hits.length} of ${outbreakWeeks}` },
        { label: 'False alarms', value: String(falseAlarms), note: `in ${weeks - outbreakWeeks} ordinary weeks` },
      ],
    };
  },
};

export const models: Record<string, ModelDef> = { seir, cholera, 'malaria-nets': malaria, detection };

export function defaults(def: ModelDef): Record<string, number> {
  return Object.fromEntries(def.params.map((p) => [p.id, p.value]));
}

export function fmtParam(p: Param, v: number): string {
  const n = Number.isInteger(p.step) ? Math.round(v).toLocaleString('en-GB') : String(+v.toFixed(2));
  return `${n}${p.unit ?? ''}`;
}
