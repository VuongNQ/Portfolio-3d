// OneLoyalty zone: collect points, turn them into vouchers and deliver them to customers while theme
// CSS flies across the street. The Shadow DOM shield blocks it.
import { createEffects } from '../engine/effects.ts';
import { clamp, dist, moveWithWalls, rng, type Rect, type Vec } from '../engine/math.ts';
import {
  PLAYER_RADIUS,
  PLAYER_SPEED,
  playerDrawables,
  type Drawable,
  type Input,
  type Scene,
  type SceneEvent,
} from '../engine/types.ts';

export const GOAL = 6;
export const LOYALTY_TIME = 60;
export const POINTS_PER_COIN = 25;
export const POINTS_PER_VOUCHER = 100;
export const MAX_VOUCHERS = 3;
const SHIELD_TIME = 6;

const W = 24;
const H = 14;
const STREET: Rect = { x: 0.3, y: 0.3, w: W - 0.6, h: 10.2 };
const SHOPS = ['Tea', 'Books', 'Shoes', 'Plants', 'Bakery'];

interface Customer {
  id: number;
  x: number;
  y: number;
  target: Vec;
  wants: boolean;
}

interface Coin {
  id: number;
  x: number;
  y: number;
}

interface Css {
  id: number;
  x: number;
  y: number;
  vx: number;
}

const RULES = ['button { all: … }', 'p { font: serif }', '* { z-index: 9 }', 'ul { margin: 4em }'];

/** Points left over after minting as many vouchers as fit. */
export function mint(points: number, vouchers: number): { points: number; vouchers: number } {
  while (points >= POINTS_PER_VOUCHER && vouchers < MAX_VOUCHERS) {
    points -= POINTS_PER_VOUCHER;
    vouchers++;
  }
  return {
    points: vouchers >= MAX_VOUCHERS ? Math.min(points, POINTS_PER_VOUCHER - 1) : points,
    vouchers,
  };
}

export function createOneLoyalty(seed = Date.now()): Scene {
  const random = rng(seed);
  const fx = createEffects();
  const inStreet = (): Vec => ({ x: 1.5 + random() * (W - 3), y: 1.2 + random() * 8.6 });
  let pos: Vec = { x: W / 2, y: 5 };
  let points = 0;
  let vouchers = 0;
  let delivered = 0;
  let time = LOYALTY_TIME;
  let nextId = 0;
  let coins: Coin[] = [];
  let css: Css[] = [];
  let shieldPickup: Vec | null = null;
  let shieldLeft = 0;
  let shieldIn = 3;
  let stun = 0;
  let invulnerable = 0;
  let coinIn = 0;
  let cssIn = 2.5;
  let wantIn = 0.5;
  const customers: Customer[] = Array.from({ length: 4 }, () => {
    const p = inStreet();
    return { id: nextId++, ...p, target: inStreet(), wants: false };
  });

  return {
    size: { w: W, h: H },
    background: '#2a1b26',
    update(dt: number, input: Input): SceneEvent | null {
      time -= dt;
      fx.update(dt);
      stun = Math.max(0, stun - dt);
      invulnerable = Math.max(0, invulnerable - dt);
      shieldLeft = Math.max(0, shieldLeft - dt);
      const speed = stun > 0 ? 0 : PLAYER_SPEED;
      pos = moveWithWalls(
        pos,
        { x: input.move.x * speed * dt, y: input.move.y * speed * dt },
        PLAYER_RADIUS,
        [],
        STREET,
      );

      coinIn -= dt;
      if (coinIn <= 0 && coins.length < 4) {
        coins.push({ id: nextId++, ...inStreet() });
        coinIn = 1;
      }
      coins = coins.filter((c) => {
        if (dist(c, pos) > 0.8) return true;
        const m = mint(points + POINTS_PER_COIN, vouchers);
        if (m.vouchers > vouchers) fx.add(pos.x, pos.y + 0.9, 'Voucher ready', '#fde047');
        else fx.add(c.x, c.y + 0.5, `+${POINTS_PER_COIN} pts`, '#fbcfe8');
        points = m.points;
        vouchers = m.vouchers;
        return false;
      });

      wantIn -= dt;
      if (wantIn <= 0) {
        const idle = customers.filter((c) => !c.wants);
        if (customers.length - idle.length < 2 && idle.length > 0) {
          idle[Math.floor(random() * idle.length)].wants = true;
        }
        wantIn = 2.5;
      }
      for (const c of customers) {
        const d = dist(c, c.target);
        if (d < 0.2) c.target = inStreet();
        else {
          const step = Math.min(d, 1.4 * dt);
          c.x += ((c.target.x - c.x) / d) * step;
          c.y += ((c.target.y - c.y) / d) * step;
        }
        if (c.wants && vouchers > 0 && dist(c, pos) < 1) {
          c.wants = false;
          vouchers--;
          delivered++;
          fx.add(c.x, c.y + 0.9, 'Voucher applied!', '#86efac');
        }
      }
      if (delivered >= GOAL) return { type: 'win' };

      shieldIn -= dt;
      if (!shieldPickup && shieldLeft === 0 && shieldIn <= 0) {
        shieldPickup = inStreet();
      }
      if (shieldPickup && dist(shieldPickup, pos) < 0.9) {
        shieldPickup = null;
        shieldLeft = SHIELD_TIME;
        shieldIn = 9;
        fx.add(pos.x, pos.y + 0.9, 'Shadow DOM on', '#c7d2fe');
      }

      cssIn -= dt;
      if (cssIn <= 0) {
        const fromLeft = random() < 0.5;
        const speed = 4 + random() * 2 + (LOYALTY_TIME - time) / 40;
        css.push({
          id: nextId++,
          x: fromLeft ? -1 : W + 1,
          y: 1 + random() * 9,
          vx: fromLeft ? speed : -speed,
        });
        cssIn = clamp(1.7 - (LOYALTY_TIME - time) / 120, 0.9, 1.7);
      }
      css = css.filter((b) => {
        b.x += b.vx * dt;
        if (b.x < -2 || b.x > W + 2) return false;
        if (Math.abs(b.x - pos.x) > 1 || Math.abs(b.y - pos.y) > 0.6) return true;
        if (shieldLeft > 0) {
          fx.add(b.x, b.y + 0.6, 'Blocked', '#c7d2fe');
          return false;
        }
        if (invulnerable > 0) return true;
        stun = 0.7;
        invulnerable = 1.6;
        if (vouchers > 0) vouchers--;
        fx.add(pos.x, pos.y + 0.9, vouchers > 0 ? 'Widget broke' : 'Style leak!', '#fca5a5');
        return false;
      });

      if (time <= 0)
        return {
          type: 'lose',
          reason: `Time ran out with ${delivered} of ${GOAL} vouchers delivered.`,
        };
      return null;
    },
    draw(): Drawable[] {
      const out: Drawable[] = [
        { id: 'street', shape: 'rect', x: W / 2, y: 5.4, w: W, h: 10.8, color: '#44323d', z: 0 },
        { id: 'curb', shape: 'rect', x: W / 2, y: 10.8, w: W, h: 0.25, color: '#9f7a8a', z: 1 },
      ];
      SHOPS.forEach((name, i) => {
        const x = 2.6 + i * 4.7;
        out.push(
          { id: `shop-${i}`, shape: 'rect', x, y: 12.4, w: 4, h: 2.6, color: '#f5e8ee', z: 1 },
          {
            id: `shop-sign-${i}`,
            shape: 'label',
            x,
            y: 13.2,
            w: 3.4,
            h: 0.7,
            color: '#be185d',
            text: name,
            textColor: '#fff1f2',
            z: 2,
          },
        );
      });
      for (const c of coins) {
        out.push({
          id: `coin-${c.id}`,
          shape: 'label',
          x: c.x,
          y: c.y,
          w: 0.8,
          h: 0.8,
          color: '#facc15',
          text: 'pts',
          textColor: '#713f12',
          z: 3,
        });
      }
      for (const c of customers) {
        out.push({
          id: `cust-${c.id}`,
          shape: 'circle',
          x: c.x,
          y: c.y,
          w: 0.8,
          h: 0.8,
          color: c.wants ? '#fb7185' : '#e5e7eb',
          z: 5,
        });
        if (c.wants)
          out.push({
            id: `want-${c.id}`,
            shape: 'label',
            x: c.x,
            y: c.y + 0.75,
            w: 0.6,
            h: 0.6,
            color: '#fde047',
            text: '★',
            textColor: '#713f12',
            z: 6,
          });
      }
      if (shieldPickup) {
        out.push({
          id: 'shield',
          shape: 'label',
          x: shieldPickup.x,
          y: shieldPickup.y,
          w: 2.4,
          h: 0.8,
          color: '#6366f1',
          text: 'Shadow DOM',
          textColor: '#ffffff',
          z: 4,
        });
      }
      for (const b of css) {
        out.push({
          id: `css-${b.id}`,
          shape: 'label',
          x: b.x,
          y: b.y,
          w: 2.4,
          h: 0.6,
          color: '#fef3c7',
          text: RULES[b.id % RULES.length],
          textColor: '#92400e',
          z: 7,
        });
      }
      for (let i = 0; i < vouchers; i++) {
        out.push({
          id: `carry-${i}`,
          shape: 'label',
          x: pos.x - 0.5 + i * 0.5,
          y: pos.y + 0.8,
          w: 0.5,
          h: 0.35,
          color: '#f472b6',
          text: '%',
          textColor: '#ffffff',
          z: 12,
        });
      }
      out.push(
        ...fx.draw(),
        ...playerDrawables(pos, {
          blink: invulnerable > 0 && Math.floor(time * 10) % 2 === 0,
          shield: shieldLeft > 0,
        }),
      );
      return out;
    },
    hud() {
      return {
        title: 'OneLoyalty · Deliver the vouchers',
        lines: [
          `Time ${Math.max(0, Math.ceil(time))} s`,
          `Delivered ${delivered} / ${GOAL} · vouchers ${vouchers} · points ${points} / ${POINTS_PER_VOUCHER}`,
          shieldLeft > 0
            ? `Shadow DOM shield ${Math.ceil(shieldLeft)} s`
            : 'Theme CSS breaks the widget: grab the shield',
        ],
        progress: delivered / GOAL,
      };
    },
    hint() {
      const nearest = <T extends Vec>(list: T[]) =>
        list.reduce<T | null>(
          (best, c) => (!best || dist(c, pos) < dist(best, pos) ? c : best),
          null,
        );
      if (shieldPickup && dist(shieldPickup, pos) < 4) return shieldPickup;
      const wanting = nearest(customers.filter((c) => c.wants));
      if (vouchers > 0 && wanting) return wanting;
      return nearest(coins);
    },
  };
}
