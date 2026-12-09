// The map: walk to one of three buildings to enter its zone.
import { circleHitsRect, moveWithWalls, type Rect, type Vec } from '../engine/math.ts';
import {
  PLAYER_RADIUS,
  PLAYER_SPEED,
  playerDrawables,
  type Drawable,
  type Input,
  type Scene,
  type SceneEvent,
  type ZoneId,
} from '../engine/types.ts';
import { ZONES } from './zones.ts';

const W = 24;
const H = 14;

interface Building {
  id: ZoneId;
  body: Rect;
  door: Rect;
}

export const BUILDINGS: readonly Building[] = ZONES.map((z, i) => {
  const x = 1.6 + i * 7.7;
  const body = { x, y: 8.4, w: 5.4, h: 4.2 };
  return { id: z.id, body, door: { x: x + 2.7 - 0.8, y: 7.5, w: 1.6, h: 0.9 } };
});

const TREES: readonly Vec[] = [
  { x: 1.2, y: 5.6 },
  { x: 1.4, y: 1.6 },
  { x: 5.6, y: 1.3 },
  { x: 22.8, y: 5.6 },
  { x: 22.6, y: 1.6 },
  { x: 18.4, y: 1.3 },
];

const treeWall = (t: Vec): Rect => ({ x: t.x - 0.45, y: t.y - 0.45, w: 0.9, h: 0.9 });

/** Where the player stands after leaving a zone: just below its door. */
export function spawnAt(zone: ZoneId | null): Vec {
  const b = BUILDINGS.find((x) => x.id === zone);
  return b ? { x: b.door.x + b.door.w / 2, y: b.door.y - 0.9 } : { x: W / 2, y: 2.6 };
}

export function createHub(completed: ReadonlySet<ZoneId>, from: ZoneId | null = null): Scene {
  let pos = spawnAt(from);
  let armed = false;
  let time = 0;
  const walls = [...BUILDINGS.map((b) => b.body), ...TREES.map(treeWall)];
  const bounds = { x: 0, y: 0, w: W, h: H };

  return {
    size: { w: W, h: H },
    background: '#1c3b33',
    update(dt: number, input: Input): SceneEvent | null {
      time += dt;
      pos = moveWithWalls(
        pos,
        { x: input.move.x * PLAYER_SPEED * dt, y: input.move.y * PLAYER_SPEED * dt },
        PLAYER_RADIUS,
        walls,
        bounds,
      );
      const at = BUILDINGS.find((b) => circleHitsRect(pos, PLAYER_RADIUS, b.door));
      if (!at) {
        armed = true;
        return null;
      }
      if (!armed) return null;
      armed = false;
      return { type: 'enter', zone: at.id };
    },
    draw(): Drawable[] {
      const out: Drawable[] = [
        { id: 'path', shape: 'rect', x: W / 2, y: 3.9, w: 19.6, h: 1.4, color: '#3f4f45', z: 1 },
        { id: 'path-up', shape: 'rect', x: W / 2, y: 1.6, w: 1.6, h: 3.2, color: '#3f4f45', z: 1 },
        {
          id: 'sign',
          shape: 'label',
          x: W / 2,
          y: 0.7,
          w: 5.2,
          h: 0.7,
          color: '#0f172a',
          text: 'Firegroup · 2022–2026',
          textColor: '#e2e8f0',
          z: 2,
        },
      ];
      BUILDINGS.forEach((b, i) => {
        const z = ZONES[i];
        const cx = b.body.x + b.body.w / 2;
        const done = completed.has(b.id);
        out.push(
          {
            id: `walk-${b.id}`,
            shape: 'rect',
            x: cx,
            y: 5.9,
            w: 1.4,
            h: 3.4,
            color: '#3f4f45',
            z: 1,
          },
          {
            id: `body-${b.id}`,
            shape: 'rect',
            x: cx,
            y: b.body.y + b.body.h / 2,
            w: b.body.w,
            h: b.body.h,
            color: '#e2e8f0',
            z: 2,
          },
          {
            id: `roof-${b.id}`,
            shape: 'rect',
            x: cx,
            y: b.body.y + b.body.h - 0.5,
            w: b.body.w + 0.4,
            h: 1,
            color: z.color,
            z: 3,
          },
          {
            id: `name-${b.id}`,
            shape: 'label',
            x: cx,
            y: b.body.y + b.body.h - 0.5,
            w: 4,
            h: 0.8,
            color: 'transparent',
            text: z.name,
            textColor: '#0b1020',
            z: 4,
          },
          {
            id: `sub-${b.id}`,
            shape: 'label',
            x: cx,
            y: b.body.y + 2.3,
            w: 4.6,
            h: 0.6,
            color: 'transparent',
            text: z.subtitle,
            textColor: '#334155',
            z: 4,
          },
          {
            id: `door-${b.id}`,
            shape: 'rect',
            x: cx,
            y: b.body.y + 0.6,
            w: 1.3,
            h: 1.2,
            color: '#334155',
            z: 4,
          },
          {
            id: `mat-${b.id}`,
            shape: 'rect',
            x: cx,
            y: b.door.y + b.door.h / 2,
            w: b.door.w,
            h: b.door.h * 0.6,
            color: z.color,
            opacity: 0.45 + 0.25 * Math.sin(time * 3 + i),
            z: 2,
          },
        );
        if (done) {
          out.push({
            id: `done-${b.id}`,
            shape: 'label',
            x: b.body.x + b.body.w - 0.5,
            y: b.body.y + b.body.h + 0.3,
            w: 1.6,
            h: 0.6,
            color: '#22c55e',
            text: '✓ Done',
            textColor: '#052e16',
            z: 5,
          });
        }
      });
      TREES.forEach((t, i) => {
        out.push(
          {
            id: `tree-shadow-${i}`,
            shape: 'circle',
            x: t.x,
            y: t.y - 0.3,
            w: 1,
            h: 0.4,
            color: '#000000',
            opacity: 0.2,
            z: 2,
          },
          {
            id: `tree-${i}`,
            shape: 'circle',
            x: t.x,
            y: t.y,
            w: 1.1,
            h: 1.1,
            color: '#4d7c0f',
            z: 3,
          },
        );
      });
      out.push(...playerDrawables(pos));
      return out;
    },
    hint() {
      const next = BUILDINGS.find((b) => !completed.has(b.id));
      return next ? { x: next.door.x + next.door.w / 2, y: next.door.y + next.door.h / 2 } : null;
    },
    hud() {
      return {
        title: 'Firegroup map',
        lines: [
          `Zones cleared ${completed.size} / ${ZONES.length}`,
          'Walk onto a glowing door to enter',
        ],
        progress: completed.size / ZONES.length,
      };
    },
  };
}
