import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalise } from '../src/game/engine/input.ts';
import { moveWithWalls, rng } from '../src/game/engine/math.ts';
import type { Scene, SceneEvent } from '../src/game/engine/types.ts';
import { parseProgress } from '../src/game/progress.ts';
import { BUILDINGS, createHub, spawnAt } from '../src/game/scenes/hub.ts';
import { createOneLoyalty, mint } from '../src/game/scenes/oneloyalty.ts';
import { createOneMobile, makeOrder } from '../src/game/scenes/onemobile.ts';
import { QUOTA, createSwift, swiftMetrics } from '../src/game/scenes/swift.ts';
import { ZONES } from '../src/game/scenes/zones.ts';
import { coreWebVitals, logNormalScore, performanceScore } from '../src/game/swift-score.ts';

const DT = 1 / 60;

/** Plays a scene by walking towards its hint. Returns the first event and the seconds it took. */
function bot(scene: Scene, maxSeconds = 200, idle = false) {
  for (let t = 0; t < maxSeconds; t += DT) {
    const h = idle ? null : scene.hint();
    const move = { x: 0, y: 0 };
    // The bot needs the player position; the last drawable named "player" has it.
    const me = scene.draw().find((d) => d.id === 'player');
    if (h && me) Object.assign(move, normalise((h.x - me.x) * 3, (h.y - me.y) * 3));
    const event: SceneEvent | null = scene.update(DT, { move });
    if (event) return { event, seconds: t };
  }
  return { event: null, seconds: maxSeconds };
}

test('score curve hits its control points', () => {
  assert.ok(Math.abs(logNormalScore(2500, 2500, 4000) - 0.9) < 0.001);
  assert.ok(Math.abs(logNormalScore(4000, 2500, 4000) - 0.5) < 0.001);
});

test('swift: all fixes clear 80 and pass Core Web Vitals; open bugs drag the score down', () => {
  const none = { image: 0, script: 0, shift: 0 };
  assert.ok(performanceScore(swiftMetrics(none, none)) < 50);
  const done = swiftMetrics(QUOTA, none);
  assert.ok(performanceScore(done) > 80);
  assert.equal(coreWebVitals(done).passed, true);
  assert.ok(
    performanceScore(swiftMetrics(QUOTA, { image: 1, script: 1, shift: 1 })) <
      performanceScore(done),
  );
});

test('walls block movement but let the player slide along them', () => {
  const wall = { x: 1, y: 0, w: 1, h: 10 };
  const bounds = { x: 0, y: 0, w: 10, h: 10 };
  const p = moveWithWalls({ x: 0.5, y: 5 }, { x: 1, y: 1 }, 0.4, [wall], bounds);
  assert.equal(p.x, 0.5);
  assert.equal(p.y, 6);
  assert.deepEqual(moveWithWalls({ x: 0.5, y: 5 }, { x: -5, y: 0 }, 0.4, [], bounds), {
    x: 0.4,
    y: 5,
  });
});

test('hub: walking onto a door enters that zone, once', () => {
  const hub = createHub(new Set());
  const { event } = bot(hub, 20);
  assert.deepEqual(event, { type: 'enter', zone: 'swift' });
  const back = createHub(new Set(['swift']), 'swift');
  assert.deepEqual(bot(back, 30).event, { type: 'enter', zone: 'onemobile' });
  const p = spawnAt('oneloyalty');
  assert.ok(p.y < BUILDINGS[2].door.y, 'returning players stand below the door');
});

for (const [name, make] of [
  ['swift', createSwift],
  ['onemobile', createOneMobile],
  ['oneloyalty', createOneLoyalty],
] as const) {
  test(`${name}: a player heading for each target wins in time (5 seeds)`, () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { event } = bot(make(seed));
      assert.deepEqual(event, { type: 'win' }, `seed ${seed}`);
    }
  });

  test(`${name}: standing still loses when time runs out`, () => {
    const { event } = bot(make(7), 200, true);
    assert.equal(event?.type, 'lose');
  });
}

test('onemobile: every order uses each block once', () => {
  const r = rng(3);
  for (let i = 0; i < 10; i++) {
    assert.deepEqual([...makeOrder(r)].sort(), ['banner', 'collections', 'countdown', 'products']);
  }
});

test('oneloyalty: points mint vouchers up to the carry limit', () => {
  assert.deepEqual(mint(120, 0), { points: 20, vouchers: 1 });
  assert.deepEqual(mint(80, 3), { points: 80, vouchers: 3 });
  assert.deepEqual(mint(240, 2), { points: 99, vouchers: 3 });
});

test('progress: only known zones survive parsing', () => {
  assert.deepEqual([...parseProgress('["swift","nope","oneloyalty"]')], ['swift', 'oneloyalty']);
  assert.equal(parseProgress('not json').size, 0);
  assert.equal(parseProgress(null).size, 0);
});

test('every zone states how to play and what it unlocks', () => {
  for (const z of ZONES) {
    assert.ok(z.howTo.length > 0 && z.achievement.length > 0, z.id);
  }
});
