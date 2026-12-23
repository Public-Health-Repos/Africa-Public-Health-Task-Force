/** The slider on "The same response, sooner or later". The runs were worked out when the site was built. */
import { mountChart } from './charts';
import type { ChartSpec } from '../lib/linechart';

const near = (v: number) => Number(v.toPrecision(v < 1e5 ? 2 : 3)).toLocaleString('en-GB');
document.querySelectorAll<HTMLElement>('[data-delay]').forEach((root) => {
  const { runs, spec } = JSON.parse(root.querySelector('[data-d-data]')!.textContent!) as { runs: { d: number; i: number[]; n: number }[]; spec: ChartSpec };
  const slider = root.querySelector<HTMLInputElement>('input[type=range]')!;
  const el = root.querySelector<HTMLElement>('.lc')!;
  el.dataset.live = '1';
  const chart = mountChart(el, spec);
  // The links to the full model open it with the start that is chosen here.
  const links = [...root.querySelectorAll<HTMLAnchorElement>('a[href*="start="]')];
  const paint = () => {
    const r = runs[+slider.value];
    chart.update({ ...spec, marks: [{ x: r.d, label: 'Response starts' }], series: [spec.series[0], { ...spec.series[1], values: r.i }] });
    const week = `week ${r.d / 7}`;
    root.querySelector('[data-d-week]')!.textContent = week;
    slider.setAttribute('aria-valuetext', week);
    for (const a of links) a.href = a.href.replace(/([?&]start=)\d+/, `$1${r.d}`);
    const says = root.querySelector('[data-d-says]')!;
    says.innerHTML = '<b></b><span></span>';
    says.querySelector('b')!.textContent = `About ${near(r.n)} people infected`;
    says.querySelector('span')!.textContent = +slider.value === 0 ? ' by the end. That is the earliest start on this slider.' : ` by the end. Started in week ${runs[0].d / 7}: about ${near(runs[0].n)}.`;
  };
  slider.addEventListener('input', paint);
  if (slider.value !== slider.defaultValue) paint();
});
