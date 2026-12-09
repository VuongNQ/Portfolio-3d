// Swift: toggle the optimizations the app applies to a made-up storefront and watch the lab score,
// Core Web Vitals, a load replay and the search snippet change.
import { h, nextId, replace } from '../dom.ts';
import {
  BASELINE,
  OPTIMIZATIONS,
  applyOptimizations,
  coreWebVitals,
  performanceScore,
  scoreRating,
  type OptimizationId,
  type Rating,
} from './model.ts';

const RATING_TEXT: Record<Rating, string> = {
  good: 'Good',
  'needs-improvement': 'Needs work',
  poor: 'Poor',
};

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export function mountSwift(root: HTMLElement, reducedMotion: boolean): void {
  const enabled = new Set<OptimizationId>();

  const gaugeArc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  const gaugeText = h('span', { class: 'gauge__value' });
  const gauge = h('div', { class: 'gauge', role: 'img' }, gaugeText);
  gauge.prepend(svgGauge(gaugeArc));

  const vitals = h('dl', { class: 'vitals' });
  const verdict = h('p', { class: 'sw-verdict', 'aria-live': 'polite' });
  const serp = h('div', { class: 'serp' });
  const page = h('div', { class: 'mini-page', 'aria-hidden': 'true' });

  const toggles = OPTIMIZATIONS.map((o) => {
    const id = nextId('sw-opt');
    const input = h('input', {
      type: 'checkbox',
      id,
      onchange: () => {
        if (input.checked) enabled.add(o.id);
        else enabled.delete(o.id);
        update(true);
      },
    });
    return {
      input,
      row: h(
        'li',
        {},
        input,
        h('label', { for: id }, h('strong', {}, o.label), h('span', {}, o.detail)),
      ),
    };
  });

  const setAll = (on: boolean) => {
    for (const [i, o] of OPTIMIZATIONS.entries()) {
      toggles[i].input.checked = on;
      if (on) enabled.add(o.id);
      else enabled.delete(o.id);
    }
    update(true);
  };

  replace(
    root,
    h(
      'div',
      { class: 'sim-grid' },
      h(
        'div',
        { class: 'sim-col' },
        h('h3', {}, 'Merchant admin: optimizations'),
        h(
          'div',
          { class: 'sim-actions' },
          h(
            'button',
            { type: 'button', class: 'sim-btn', onclick: () => setAll(true) },
            'Enable all',
          ),
          h(
            'button',
            { type: 'button', class: 'sim-btn sim-btn--ghost', onclick: () => setAll(false) },
            'Reset',
          ),
        ),
        h('ul', { class: 'sw-opts' }, ...toggles.map((t) => t.row)),
        h('h3', {}, 'Search result preview'),
        serp,
      ),
      h(
        'div',
        { class: 'sim-col' },
        h('h3', {}, 'Mobile lab score'),
        h('div', { class: 'sw-score' }, gauge, vitals),
        verdict,
        h(
          'div',
          { class: 'sw-replay-head' },
          h('h3', {}, 'Storefront load'),
          h(
            'button',
            { type: 'button', class: 'sim-btn sim-btn--ghost', onclick: () => replay() },
            'Replay',
          ),
        ),
        page,
      ),
    ),
  );

  function update(animate: boolean) {
    const m = applyOptimizations(BASELINE, enabled);
    const score = performanceScore(m);
    const v = coreWebVitals(m);
    const rating = scoreRating(score);
    gauge.dataset.rating = rating;
    gauge.setAttribute('aria-label', `Performance score ${score} of 100`);
    gaugeText.textContent = String(score);
    gaugeArc.style.strokeDashoffset = String(100 - score);

    replace(
      vitals,
      ...(
        [
          ['LCP', seconds(v.lcp.value), v.lcp.rating],
          ['INP', `${v.inp.value} ms`, v.inp.rating],
          ['CLS', v.cls.value.toFixed(2), v.cls.rating],
        ] as const
      ).flatMap(([name, value, r]) => [
        h('dt', {}, name),
        h('dd', { 'data-rating': r }, value, h('small', {}, RATING_TEXT[r])),
      ]),
    );
    verdict.textContent = v.passed
      ? `Score ${score}: all three Core Web Vitals pass.`
      : `Score ${score}: ${[v.lcp, v.inp, v.cls].filter((x) => x.rating !== 'good').length} of 3 Core Web Vitals need work.`;

    renderSerp(serp, enabled.has('seo-meta'));
    if (animate) replay();
  }

  let timers: number[] = [];
  function replay() {
    timers.forEach(clearTimeout);
    timers = [];
    const m = applyOptimizations(BASELINE, enabled);
    const shifts = m.cls > 0.1;
    replace(
      page,
      h('div', { class: 'mp-bar' }),
      h('div', { class: 'mp-promo' }, 'Free shipping over $50'),
      h('div', { class: 'mp-hero' }),
      h('div', { class: 'mp-row' }, h('i'), h('i'), h('i')),
    );
    page.classList.toggle('reserves', !shifts);
    const show = (sel: string) => page.querySelector(sel)?.classList.add('is-in');
    if (reducedMotion) {
      ['.mp-bar', '.mp-hero', '.mp-row', '.mp-promo'].forEach(show);
      return;
    }
    // 1 simulated second = 0.3 real seconds.
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms * 0.3));
    at(m.fcp, () => show('.mp-bar'));
    at((m.fcp + m.lcp) / 2, () => show('.mp-row'));
    at(m.lcp, () => show('.mp-hero'));
    at(Math.max(m.lcp, m.si) + 300, () => show('.mp-promo'));
  }

  update(false);
  replay();
}

function svgGauge(arc: SVGCircleElement): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(ns, 'circle');
  for (const c of [track, arc]) {
    c.setAttribute('cx', '18');
    c.setAttribute('cy', '18');
    c.setAttribute('r', '15.9155');
    c.setAttribute('pathLength', '100');
  }
  track.setAttribute('class', 'gauge__track');
  arc.setAttribute('class', 'gauge__arc');
  svg.append(track, arc);
  return svg;
}

function renderSerp(el: HTMLElement, seo: boolean) {
  replace(
    el,
    h('p', { class: 'serp__url' }, 'demo-store.example › products › linen-shirt'),
    h('p', { class: 'serp__title' }, seo ? 'Linen Shirt, Relaxed Fit – Demo Store' : 'Demo Store'),
    seo
      ? h(
          'p',
          { class: 'serp__rich' },
          h('span', { 'aria-hidden': 'true' }, '★★★★★ '),
          'Rating 4.7 · 128 reviews · $39.00 · In stock',
        )
      : null,
    h(
      'p',
      { class: 'serp__desc' },
      seo
        ? 'Breathable linen shirt with a relaxed fit. Free shipping over $50 and 30-day returns.'
        : 'Home Shop All Cart Log in Menu Search Home Shop All Cart…',
    ),
  );
}
