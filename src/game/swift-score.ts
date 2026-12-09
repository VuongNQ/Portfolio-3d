// Swift zone scoring: a made-up storefront's lab metrics, the fixes the player applies, and a
// Lighthouse-style score. Pure functions, no rendering.

export interface Metrics {
  /** First Contentful Paint, ms. */
  fcp: number;
  /** Speed Index, ms. */
  si: number;
  /** Largest Contentful Paint, ms. */
  lcp: number;
  /** Total Blocking Time, ms. */
  tbt: number;
  /** Cumulative Layout Shift, unitless. */
  cls: number;
}

export type OptimizationId = 'liquid-images' | 'reserve-space' | 'defer-scripts' | 'seo-meta';

export interface Optimization {
  id: OptimizationId;
  label: string;
  detail: string;
  delta: Partial<Metrics>;
}

/** Illustrative numbers for an unoptimized theme with several app scripts. Not a real store. */
export const BASELINE: Metrics = { fcp: 3300, si: 6400, lcp: 5600, tbt: 900, cls: 0.32 };

export const OPTIMIZATIONS: readonly Optimization[] = [
  {
    id: 'liquid-images',
    label: 'Responsive images in Liquid',
    detail: 'srcset and sizes per breakpoint, preload the hero image, lazy-load below the fold',
    delta: { lcp: -2700, si: -1400, fcp: -200 },
  },
  {
    id: 'reserve-space',
    label: 'Reserve space for media and banners',
    detail: 'width, height and aspect-ratio on images; app blocks render into fixed slots',
    delta: { cls: -0.27 },
  },
  {
    id: 'defer-scripts',
    label: 'Defer non-critical scripts',
    detail: 'storefront extensions load after first paint or on interaction',
    delta: { tbt: -600, fcp: -800, si: -1100, lcp: -500 },
  },
  {
    id: 'seo-meta',
    label: 'Server-rendered SEO meta',
    detail: 'Liquid outputs meta tags and product rating structured data',
    delta: {},
  },
];

const KEYS: (keyof Metrics)[] = ['fcp', 'si', 'lcp', 'tbt', 'cls'];

/** Applies each optimization scaled by its progress, 0 (not started) to 1 (done). */
export function applyProgress(
  base: Metrics,
  progress: Partial<Record<OptimizationId, number>>,
): Metrics {
  const out = { ...base };
  for (const o of OPTIMIZATIONS) {
    const p = Math.min(1, Math.max(0, progress[o.id] ?? 0));
    for (const k of KEYS) out[k] += (o.delta[k] ?? 0) * p;
  }
  for (const k of KEYS) out[k] = Math.max(0, Math.round(out[k] * 1000) / 1000);
  return out;
}

export function applyOptimizations(base: Metrics, enabled: ReadonlySet<OptimizationId>): Metrics {
  return applyProgress(base, Object.fromEntries([...enabled].map((id) => [id, 1])));
}

/** Abramowitz–Stegun 7.1.26, max error 1.5e-7. */
function erf(x: number): number {
  const sign = Math.sign(x);
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return sign * y;
}

/** Lighthouse's log-normal curve: `p10` scores 0.9, `median` scores 0.5. */
export function logNormalScore(value: number, p10: number, median: number): number {
  if (value <= 0) return 1;
  const sigma = Math.log(median / p10) / 1.2815515655;
  const z = Math.log(value / median) / (sigma * Math.SQRT2);
  return Math.min(1, Math.max(0, 0.5 * (1 - erf(z))));
}

/** Mobile control points and weights in the style of Lighthouse 10+. */
const CURVES: Record<keyof Metrics, { p10: number; median: number; weight: number }> = {
  fcp: { p10: 1800, median: 3000, weight: 0.1 },
  si: { p10: 3387, median: 5800, weight: 0.1 },
  lcp: { p10: 2500, median: 4000, weight: 0.25 },
  tbt: { p10: 200, median: 600, weight: 0.3 },
  cls: { p10: 0.1, median: 0.25, weight: 0.25 },
};

export function performanceScore(m: Metrics): number {
  let total = 0;
  for (const k of KEYS) {
    const c = CURVES[k];
    total += logNormalScore(m[k], c.p10, c.median) * c.weight;
  }
  return Math.round(total * 100);
}

/** Interaction to Next Paint is a field metric; the demo estimates it from blocking time. */
export const estimateInp = (m: Metrics) => Math.round(60 + m.tbt * 0.45);

export type Rating = 'good' | 'needs-improvement' | 'poor';

const THRESHOLDS = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] } as const;

export function rate(metric: keyof typeof THRESHOLDS, value: number): Rating {
  const [good, poor] = THRESHOLDS[metric];
  return value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor';
}

export function scoreRating(score: number): Rating {
  return score >= 90 ? 'good' : score >= 50 ? 'needs-improvement' : 'poor';
}

export interface Vitals {
  lcp: { value: number; rating: Rating };
  inp: { value: number; rating: Rating };
  cls: { value: number; rating: Rating };
  passed: boolean;
}

export function coreWebVitals(m: Metrics): Vitals {
  const inp = estimateInp(m);
  const v = {
    lcp: { value: m.lcp, rating: rate('lcp', m.lcp) },
    inp: { value: inp, rating: rate('inp', inp) },
    cls: { value: m.cls, rating: rate('cls', m.cls) },
  };
  return { ...v, passed: Object.values(v).every((x) => x.rating === 'good') };
}
