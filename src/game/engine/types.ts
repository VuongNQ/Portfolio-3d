// Contract between the pure game scenes and whatever draws them. A scene only describes what is on
// screen (drawables) and what the HUD says; the 2D Three.js view today, a 3D view later.
import type { Vec } from './math.ts';

export type ZoneId = 'swift' | 'onemobile' | 'oneloyalty';

export interface Drawable {
  /** Stable across frames, so the view can reuse its object. */
  id: string;
  shape: 'rect' | 'circle' | 'label';
  /** Centre, world units. */
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** For labels: text drawn on top of `color` (use 'transparent' for no background). */
  text?: string;
  textColor?: string;
  /** Draw order, higher on top. */
  z?: number;
  opacity?: number;
}

export interface Hud {
  title: string;
  /** Short status lines, e.g. "Time 42 s". */
  lines: string[];
  /** 0..1 progress towards the goal. */
  progress?: number;
  /** Optional meter shown as a big number, e.g. a PageSpeed score. */
  meter?: { label: string; value: number; good: boolean };
}

export interface Input {
  /** Movement, length 0..1. */
  move: Vec;
}

export type SceneEvent =
  { type: 'enter'; zone: ZoneId } | { type: 'win' } | { type: 'lose'; reason: string };

export interface Scene {
  readonly size: { w: number; h: number };
  readonly background: string;
  update(dt: number, input: Input): SceneEvent | null;
  draw(): Drawable[];
  hud(): Hud;
  /** Where the player should head next; drives the on-screen pointer and the test bot. */
  hint(): Vec | null;
}

export const PLAYER_RADIUS = 0.42;
export const PLAYER_SPEED = 6.5;

/** The player avatar, drawn the same way in every scene. */
export function playerDrawables(p: Vec, opts: { blink?: boolean; shield?: boolean } = {}) {
  const out: Drawable[] = [];
  if (opts.shield) {
    out.push({
      id: 'player-shield',
      shape: 'circle',
      x: p.x,
      y: p.y,
      w: 1.5,
      h: 1.5,
      color: '#a5b4fc',
      opacity: 0.35,
      z: 9,
    });
  }
  out.push(
    {
      id: 'player-shadow',
      shape: 'circle',
      x: p.x,
      y: p.y - 0.35,
      w: 0.8,
      h: 0.3,
      color: '#000000',
      opacity: 0.25,
      z: 8,
    },
    {
      id: 'player',
      shape: 'circle',
      x: p.x,
      y: p.y,
      w: 0.84,
      h: 0.84,
      color: '#38bdf8',
      opacity: opts.blink ? 0.35 : 1,
      z: 10,
    },
    {
      id: 'player-face',
      shape: 'label',
      x: p.x,
      y: p.y + 0.02,
      w: 0.6,
      h: 0.4,
      color: 'transparent',
      text: '</>',
      textColor: '#0b1020',
      z: 11,
      opacity: opts.blink ? 0.35 : 1,
    },
  );
  return out;
}
