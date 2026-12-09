// Small 2D helpers shared by the game scenes. World units: x to the right, y up.

export interface Vec {
  x: number;
  y: number;
}

/** Axis-aligned rectangle by its lower-left corner. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** Does a circle (centre, radius) overlap a rectangle? */
export function circleHitsRect(c: Vec, r: number, rect: Rect): boolean {
  const nx = clamp(c.x, rect.x, rect.x + rect.w);
  const ny = clamp(c.y, rect.y, rect.y + rect.h);
  return (c.x - nx) ** 2 + (c.y - ny) ** 2 < r * r;
}

/**
 * Moves a circle by `delta`, one axis at a time, so it slides along walls instead of sticking.
 * Stays inside `bounds`.
 */
export function moveWithWalls(
  pos: Vec,
  delta: Vec,
  r: number,
  walls: readonly Rect[],
  bounds: Rect,
): Vec {
  let { x, y } = pos;
  const blocked = (p: Vec) => walls.some((w) => circleHitsRect(p, r, w));
  const nx = clamp(x + delta.x, bounds.x + r, bounds.x + bounds.w - r);
  if (!blocked({ x: nx, y })) x = nx;
  const ny = clamp(y + delta.y, bounds.y + r, bounds.y + bounds.h - r);
  if (!blocked({ x, y: ny })) y = ny;
  return { x, y };
}

/** Deterministic PRNG (mulberry32), so tests can replay a level. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(random: () => number, items: readonly T[]): T =>
  items[Math.floor(random() * items.length) % items.length];
