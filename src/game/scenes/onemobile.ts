// OneMobile zone: pick blocks off two teams' conveyors and assemble the app screen in order.
import { createEffects } from '../engine/effects.ts';
import { circleHitsRect, dist, moveWithWalls, rng, type Rect, type Vec } from '../engine/math.ts';
import {
  PLAYER_RADIUS,
  PLAYER_SPEED,
  playerDrawables,
  type Drawable,
  type Input,
  type Scene,
  type SceneEvent,
} from '../engine/types.ts';

export type BlockKind = 'banner' | 'countdown' | 'products' | 'collections';
type Team = 'A' | 'B';

const BLOCKS: Record<BlockKind, { team: Team; text: string; color: string }> = {
  banner: { team: 'A', text: 'Banner', color: '#38bdf8' },
  countdown: { team: 'A', text: 'Countdown', color: '#7dd3fc' },
  products: { team: 'B', text: 'Product grid', color: '#c084fc' },
  collections: { team: 'B', text: 'Collections', color: '#d8b4fe' },
};
const KINDS = Object.keys(BLOCKS) as BlockKind[];

export const ORDERS = 3;
export const MOBILE_TIME = 80;
export const CONFLICT_PENALTY = 4;

const W = 24;
const H = 14;
const LANE_END = 15.6;
const LANE_SPEED = 2.2;
const LANE_Y: Record<Team, number> = { A: 11.4, B: 2.2 };
export const PHONE: Rect = { x: 18, y: 1.2, w: 4.6, h: 11.6 };
/** Drop a block here to throw it away without a conflict. */
export const BIN: Rect = { x: 15.8, y: 5.9, w: 1.4, h: 1.8 };

interface Item {
  id: number;
  kind: BlockKind;
  x: number;
  y: number;
}

/** A screen order: the four blocks in a random order. */
export function makeOrder(random: () => number): BlockKind[] {
  const out = [...KINDS];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function createOneMobile(seed = Date.now()): Scene {
  const random = rng(seed);
  const fx = createEffects();
  let pos: Vec = { x: 9, y: 6.8 };
  let items: Item[] = [];
  let carrying: BlockKind | null = null;
  let order = makeOrder(random);
  let placed = 0;
  let done = 0;
  let time = MOBILE_TIME;
  let nextId = 0;
  const spawnIn: Record<Team, number> = { A: 0, B: 0.9 };
  const bounds = { x: 0.3, y: 0.3, w: W - 0.6, h: H - 0.6 };

  const needed = () => order[placed];

  function spawn(team: Team) {
    const own = KINDS.filter((k) => BLOCKS[k].team === team);
    const want = needed();
    const kind =
      BLOCKS[want].team === team && random() < 0.55 ? want : own[Math.floor(random() * own.length)];
    items.push({ id: nextId++, kind, x: -0.8, y: LANE_Y[team] });
  }

  return {
    size: { w: W, h: H },
    background: '#1e1b2e',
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
      for (const team of ['A', 'B'] as Team[]) {
        spawnIn[team] -= dt;
        if (spawnIn[team] <= 0) {
          spawn(team);
          spawnIn[team] = 1.8;
        }
      }
      for (const it of items) it.x += LANE_SPEED * dt;
      items = items.filter((it) => it.x < LANE_END);

      if (!carrying) {
        const hit = items.find((it) => Math.abs(it.x - pos.x) < 1.3 && Math.abs(it.y - pos.y) < 1);
        if (hit) {
          carrying = hit.kind;
          items = items.filter((it) => it !== hit);
        }
      } else if (circleHitsRect(pos, PLAYER_RADIUS, BIN)) {
        fx.add(pos.x, pos.y + 0.8, 'Discarded', '#cbd5e1');
        carrying = null;
      } else if (circleHitsRect(pos, PLAYER_RADIUS, PHONE)) {
        if (carrying === needed()) {
          placed++;
          fx.add(PHONE.x + PHONE.w / 2, 11, 'Merged', '#86efac');
          if (placed === order.length) {
            done++;
            fx.add(PHONE.x + PHONE.w / 2, 8, 'Screen shipped!', '#fde047');
            if (done === ORDERS) return { type: 'win' };
            order = makeOrder(random);
            placed = 0;
          }
        } else {
          time -= CONFLICT_PENALTY;
          fx.add(pos.x, pos.y + 0.8, `Merge conflict −${CONFLICT_PENALTY}s`, '#fca5a5');
        }
        carrying = null;
      }
      if (time <= 0)
        return { type: 'lose', reason: `Time ran out after ${done} of ${ORDERS} screens.` };
      return null;
    },
    draw(): Drawable[] {
      const out: Drawable[] = [];
      for (const team of ['A', 'B'] as Team[]) {
        const y = LANE_Y[team];
        out.push(
          {
            id: `lane-${team}`,
            shape: 'rect',
            x: LANE_END / 2 - 0.4,
            y,
            w: LANE_END + 0.8,
            h: 1.6,
            color: '#334155',
            z: 1,
          },
          {
            id: `lane-label-${team}`,
            shape: 'label',
            x: 3.4,
            y: team === 'A' ? y - 1.25 : y + 1.25,
            w: 5.6,
            h: 0.6,
            color: 'transparent',
            text: team === 'A' ? 'Team A · layout module' : 'Team B · catalog module',
            textColor: team === 'A' ? '#7dd3fc' : '#d8b4fe',
            z: 2,
          },
        );
      }
      out.push({
        id: 'bin',
        shape: 'label',
        x: BIN.x + BIN.w / 2,
        y: BIN.y + BIN.h / 2,
        w: BIN.w,
        h: BIN.h,
        color: '#475569',
        text: 'Bin',
        textColor: '#e2e8f0',
        z: 2,
      });
      out.push({
        id: 'store',
        shape: 'label',
        x: 8.8,
        y: 6.8,
        w: 5,
        h: 0.8,
        color: '#0f172a',
        text: 'Shared state layer',
        textColor: '#94a3b8',
        z: 1,
      });
      for (const it of items) {
        const b = BLOCKS[it.kind];
        out.push({
          id: `item-${it.id}`,
          shape: 'label',
          x: it.x,
          y: it.y,
          w: 2.2,
          h: 1.1,
          color: b.color,
          text: b.text,
          textColor: '#0b1020',
          z: 4,
        });
      }
      const cx = PHONE.x + PHONE.w / 2;
      out.push(
        {
          id: 'phone',
          shape: 'rect',
          x: cx,
          y: PHONE.y + PHONE.h / 2,
          w: PHONE.w,
          h: PHONE.h,
          color: '#0f172a',
          z: 2,
        },
        {
          id: 'screen',
          shape: 'rect',
          x: cx,
          y: PHONE.y + PHONE.h / 2,
          w: PHONE.w - 0.5,
          h: PHONE.h - 0.9,
          color: '#f1f5f9',
          z: 3,
        },
        {
          id: 'phone-bar',
          shape: 'label',
          x: cx,
          y: PHONE.y + PHONE.h - 1.1,
          w: PHONE.w - 0.7,
          h: 0.8,
          color: '#7c3aed',
          text: `Order ${Math.min(done + 1, ORDERS)} / ${ORDERS}`,
          textColor: '#ffffff',
          z: 4,
        },
      );
      order.forEach((k, i) => {
        const b = BLOCKS[k];
        const filled = i < placed;
        out.push({
          id: `slot-${i}`,
          shape: 'label',
          x: cx,
          y: PHONE.y + PHONE.h - 2.6 - i * 2.2,
          w: PHONE.w - 0.9,
          h: 1.7,
          color: filled ? b.color : '#e2e8f0',
          text: filled ? b.text : `${i === placed ? '▶ ' : ''}${b.text}`,
          textColor: filled ? '#0b1020' : '#64748b',
          z: 4,
        });
      });
      if (carrying) {
        const b = BLOCKS[carrying];
        out.push({
          id: 'carry',
          shape: 'label',
          x: pos.x,
          y: pos.y + 0.95,
          w: 2,
          h: 0.9,
          color: b.color,
          text: b.text,
          textColor: '#0b1020',
          z: 12,
        });
      }
      out.push(...fx.draw(), ...playerDrawables(pos));
      return out;
    },
    hud() {
      return {
        title: 'OneMobile · Assemble the app',
        lines: [
          `Time ${Math.max(0, Math.ceil(time))} s`,
          `Screens ${done} / ${ORDERS} · next block: ${BLOCKS[needed()].text} (Team ${BLOCKS[needed()].team})`,
          carrying
            ? `Carrying ${BLOCKS[carrying].text}: phone, or the bin if it is not next`
            : 'Walk into a block to pick it up',
        ],
        progress: (done * KINDS.length + placed) / (ORDERS * KINDS.length),
      };
    },
    hint() {
      if (carrying && carrying !== needed()) return { x: BIN.x + BIN.w / 2, y: BIN.y + BIN.h / 2 };
      if (carrying)
        return {
          x: PHONE.x + 0.6,
          y: pos.y < PHONE.y + 1 ? PHONE.y + 1 : Math.min(pos.y, PHONE.y + PHONE.h - 1),
        };
      let best: Item | null = null;
      for (const it of items) {
        if (it.kind !== needed()) continue;
        if (!best || dist(it, pos) < dist(best, pos)) best = it;
      }
      return best ? { x: best.x + 1.2, y: best.y } : null;
    },
  };
}
