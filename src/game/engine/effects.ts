// Short-lived floating labels ("Fixed!", "+40 pts").
import type { Drawable } from './types.ts';

interface Effect {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
}

const LIFE = 0.9;

export function createEffects() {
  let list: Effect[] = [];
  let next = 0;
  return {
    add(x: number, y: number, text: string, color = '#fef08a') {
      list.push({ id: next++, x, y, text, color, age: 0 });
    },
    update(dt: number) {
      for (const e of list) e.age += dt;
      list = list.filter((e) => e.age < LIFE);
    },
    draw(): Drawable[] {
      return list.map((e) => ({
        id: `fx-${e.id}`,
        shape: 'label',
        x: e.x,
        y: e.y + e.age * 1.4,
        w: Math.max(1.6, e.text.length * 0.28),
        h: 0.6,
        color: 'transparent',
        text: e.text,
        textColor: e.color,
        z: 30,
        opacity: 1 - e.age / LIFE,
      }));
    },
  };
}
