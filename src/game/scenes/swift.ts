// Swift zone: fix performance bugs on a slow store page until the lab score clears 80.
import { createEffects } from '../engine/effects.ts';
import { dist, moveWithWalls, rng, type Vec } from '../engine/math.ts';
import {
  PLAYER_RADIUS,
  PLAYER_SPEED,
  playerDrawables,
  type Drawable,
  type Input,
  type Scene,
  type SceneEvent,
} from '../engine/types.ts';
import {
  BASELINE,
  applyProgress,
  coreWebVitals,
  performanceScore,
  type Metrics,
} from '../swift-score.ts';

export type BugKind = 'image' | 'script' | 'shift';

export const QUOTA: Record<BugKind, number> = { image: 4, script: 4, shift: 3 };
export const SWIFT_TIME = 40;

const BUG_STYLE: Record<BugKind, { color: string; text: string; fix: string }> = {
  image: { color: '#fb923c', text: 'IMG 3.2 MB', fix: 'srcset + preload' },
  script: { color: '#f87171', text: 'Blocking JS', fix: 'deferred' },
  shift: { color: '#c084fc', text: 'Layout shift', fix: 'space reserved' },
};

const W = 24;
const H = 14;
const SLOTS: Vec[] = [3.2, 6.4, 9.6].flatMap((y) =>
  [3, 6.6, 10.2, 13.8, 17.4, 21].map((x) => ({ x, y })),
);

interface Bug {
  id: number;
  kind: BugKind;
  slot: number;
  age: number;
}

/** Live metrics: finished fixes help, bugs still on the page hurt. */
export function swiftMetrics(
  fixed: Record<BugKind, number>,
  active: Record<BugKind, number>,
): Metrics {
  const m = applyProgress(BASELINE, {
    'liquid-images': fixed.image / QUOTA.image,
    'defer-scripts': fixed.script / QUOTA.script,
    'reserve-space': fixed.shift / QUOTA.shift,
  });
  return {
    ...m,
    lcp: m.lcp + active.image * 250,
    tbt: m.tbt + active.script * 60,
    cls: Math.round((m.cls + active.shift * 0.03) * 1000) / 1000,
  };
}

export function createSwift(seed = Date.now()): Scene {
  const random = rng(seed);
  const fx = createEffects();
  let pos: Vec = { x: W / 2, y: 1.2 };
  let bugs: Bug[] = [];
  let nextId = 0;
  let spawnIn = 0;
  let time = SWIFT_TIME;
  const fixed: Record<BugKind, number> = { image: 0, script: 0, shift: 0 };
  const bounds = { x: 0.6, y: 0.4, w: W - 1.2, h: 11.2 };

  const count = (kind: BugKind) => bugs.filter((b) => b.kind === kind).length;
  const activeCounts = () => ({
    image: count('image'),
    script: count('script'),
    shift: count('shift'),
  });
  const left = (kind: BugKind) => QUOTA[kind] - fixed[kind];
  const bugPos = (b: Bug): Vec => {
    const s = SLOTS[b.slot];
    return b.kind === 'shift' ? { x: s.x + Math.sin(b.age * 2.2) * 0.9, y: s.y } : s;
  };

  function spawn() {
    const kinds = (Object.keys(QUOTA) as BugKind[]).filter((k) => left(k) - count(k) > 0);
    const free = SLOTS.map((_, i) => i).filter(
      (i) => !bugs.some((b) => b.slot === i) && dist(SLOTS[i], pos) > 2.5,
    );
    if (kinds.length === 0 || free.length === 0) return;
    const kind = kinds[Math.floor(random() * kinds.length)];
    const slot = free[Math.floor(random() * free.length)];
    bugs.push({ id: nextId++, kind, slot, age: 0 });
  }

  const score = () => performanceScore(swiftMetrics(fixed, activeCounts()));

  return {
    size: { w: W, h: H },
    background: '#0f172a',
    update(dt: number, input: Input): SceneEvent | null {
      time -= dt;
      fx.update(dt);
      pos = moveWithWalls(
        pos,
        { x: input.move.x * PLAYER_SPEED * dt, y: input.move.y * PLAYER_SPEED * dt },
        PLAYER_RADIUS,
        [],
        bounds,
      );
      spawnIn -= dt;
      if (spawnIn <= 0 && bugs.length < 4) {
        spawn();
        spawnIn = bugs.length < 2 ? 0.4 : 1.4;
      }
      for (const b of bugs) b.age += dt;
      bugs = bugs.filter((b) => {
        const p = bugPos(b);
        if (
          Math.abs(p.x - pos.x) > 1.2 + PLAYER_RADIUS ||
          Math.abs(p.y - pos.y) > 0.8 + PLAYER_RADIUS
        )
          return true;
        fixed[b.kind]++;
        fx.add(p.x, p.y + 0.6, BUG_STYLE[b.kind].fix, '#86efac');
        return false;
      });
      if ((Object.keys(QUOTA) as BugKind[]).every((k) => left(k) === 0)) return { type: 'win' };
      if (time <= 0) {
        const remaining = (Object.keys(QUOTA) as BugKind[]).reduce((n, k) => n + left(k), 0);
        return { type: 'lose', reason: `Time ran out with ${remaining} fixes left.` };
      }
      return null;
    },
    draw(): Drawable[] {
      const out: Drawable[] = [
        {
          id: 'window',
          shape: 'rect',
          x: W / 2,
          y: 6.2,
          w: W - 1,
          h: 11.8,
          color: '#f8fafc',
          z: 1,
        },
        {
          id: 'chrome',
          shape: 'rect',
          x: W / 2,
          y: 12.6,
          w: W - 1,
          h: 0.9,
          color: '#cbd5e1',
          z: 2,
        },
        {
          id: 'url',
          shape: 'label',
          x: W / 2,
          y: 12.6,
          w: 9,
          h: 0.6,
          color: '#ffffff',
          text: 'demo-store.example',
          textColor: '#475569',
          z: 3,
        },
        {
          id: 'store',
          shape: 'label',
          x: 3.2,
          y: 11.5,
          w: 4,
          h: 0.7,
          color: 'transparent',
          text: 'Demo Store',
          textColor: '#0f172a',
          z: 3,
        },
      ];
      SLOTS.forEach((s, i) =>
        out.push({
          id: `slot-${i}`,
          shape: 'rect',
          x: s.x,
          y: s.y,
          w: 2.8,
          h: 2.2,
          color: '#e2e8f0',
          z: 2,
        }),
      );
      for (const b of bugs) {
        const p = bugPos(b);
        const st = BUG_STYLE[b.kind];
        const pulse = 1 + Math.sin(b.age * 6) * 0.04;
        out.push({
          id: `bug-${b.id}`,
          shape: 'label',
          x: p.x,
          y: p.y,
          w: 2.4 * pulse,
          h: 1.4 * pulse,
          color: st.color,
          text: st.text,
          textColor: '#1c1917',
          z: 5,
        });
      }
      out.push(...fx.draw(), ...playerDrawables(pos));
      return out;
    },
    hud() {
      const m = swiftMetrics(fixed, activeCounts());
      const v = coreWebVitals(m);
      const s = score();
      return {
        title: 'Swift · Speed up the store',
        lines: [
          `Time ${Math.max(0, Math.ceil(time))} s`,
          `LCP ${(v.lcp.value / 1000).toFixed(1)} s · INP ${v.inp.value} ms · CLS ${v.cls.value.toFixed(2)}`,
          `Fixes left: images ${left('image')} · scripts ${left('script')} · shifts ${left('shift')}`,
        ],
        meter: { label: 'PageSpeed', value: s, good: s >= 80 },
        progress:
          (fixed.image + fixed.script + fixed.shift) / (QUOTA.image + QUOTA.script + QUOTA.shift),
      };
    },
    hint() {
      let best: Vec | null = null;
      for (const b of bugs) {
        const p = bugPos(b);
        if (!best || dist(p, pos) < dist(best, pos)) best = p;
      }
      return best;
    },
  };
}
