// Maps native page scroll to a 0..1 progress along the rail. Never takes over scrolling:
// it only reads positions, so keyboard, touch, find-in-page and anchors keep working.

/**
 * Progress from the viewport centre and the centres of the station sections (page coordinates, ascending).
 * 0 = first station centred, 1 = last station centred; linear between neighbours, so station i sits at i/(n-1).
 */
export function progressFromCenters(centers: readonly number[], viewportCenter: number): number {
  const n = centers.length;
  if (n < 2) return 0;
  if (viewportCenter <= centers[0]) return 0;
  if (viewportCenter >= centers[n - 1]) return 1;
  let i = 0;
  while (viewportCenter > centers[i + 1]) i++;
  const span = centers[i + 1] - centers[i];
  const local = span > 0 ? (viewportCenter - centers[i]) / span : 0;
  return (i + local) / (n - 1);
}

/**
 * Progress of the opening scene, 0..1, from the page coordinate of the hero's bottom edge.
 * It starts once that edge reaches the bottom of the viewport (the intro text has been seen) and ends
 * before the first station is centred, so the card is never read on top of a moving room.
 */
export function introProgress(heroBottom: number, scrollY: number, viewport: number): number {
  const start = Math.max(0, heroBottom - viewport);
  const end = heroBottom - 0.35 * viewport;
  if (end <= start) return scrollY >= end ? 1 : 0;
  return Math.min(1, Math.max(0, (scrollY - start) / (end - start)));
}

/** Index of the station closest to a progress value. */
export function nearestStation(progress: number, count: number): number {
  if (count < 2) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(progress * (count - 1))));
}

/** Frame-rate independent exponential smoothing. `rate` is in 1/second. */
export function damp(current: number, target: number, rate: number, dtSeconds: number): number {
  return target + (current - target) * Math.exp(-rate * dtSeconds);
}

export interface ScrollTracker {
  /** Latest progress target, 0..1. */
  readonly target: number;
  /** Latest opening-scene progress, 0..1. */
  readonly intro: number;
  dispose(): void;
}

export function trackScroll(
  hero: HTMLElement,
  sections: readonly HTMLElement[],
  signal: AbortSignal,
): ScrollTracker {
  let centers: number[] = [];
  let heroBottom = 0;
  const state = { target: 0, intro: 0 };

  const measure = () => {
    heroBottom = hero.getBoundingClientRect().bottom + window.scrollY;
    centers = sections.map((el) => {
      const rect = el.getBoundingClientRect();
      return rect.top + window.scrollY + rect.height / 2;
    });
    update();
  };
  const update = () => {
    state.target = progressFromCenters(centers, window.scrollY + window.innerHeight / 2);
    state.intro = introProgress(heroBottom, window.scrollY, window.innerHeight);
  };

  measure();
  window.addEventListener('scroll', update, { passive: true, signal });
  window.addEventListener('resize', measure, { signal });
  const observer = new ResizeObserver(measure);
  [hero, ...sections].forEach((el) => observer.observe(el));
  signal.addEventListener('abort', () => observer.disconnect());

  return {
    get target() {
      return state.target;
    },
    get intro() {
      return state.intro;
    },
    dispose: () => observer.disconnect(),
  };
}
