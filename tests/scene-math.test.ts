import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tileAt, tileLayout } from '../src/scene/desktop.ts';
import { BALL_RADIUS, playAt, RUG_SPOT, SHELF_SPOT } from '../src/scene/puppy.ts';
import { createFrameBudget, initialTier, percentile } from '../src/scene/quality.ts';
import { roomView, SCREEN, screenFov } from '../src/scene/room.ts';
import { damp, introProgress, nearestStation, progressFromCenters } from '../src/scroll.ts';

test('progress puts station i at i/(n-1)', () => {
  const centers = [100, 300, 500];
  assert.equal(progressFromCenters(centers, 0), 0);
  assert.equal(progressFromCenters(centers, 100), 0);
  assert.equal(progressFromCenters(centers, 200), 0.25);
  assert.equal(progressFromCenters(centers, 300), 0.5);
  assert.equal(progressFromCenters(centers, 400), 0.75);
  assert.equal(progressFromCenters(centers, 900), 1);
  assert.equal(progressFromCenters([100], 50), 0);
});

test('nearest station rounds and clamps', () => {
  assert.equal(nearestStation(0.24, 5), 1);
  assert.equal(nearestStation(0.26, 5), 1);
  assert.equal(nearestStation(-1, 5), 0);
  assert.equal(nearestStation(2, 5), 4);
});

test('damping converges and is frame-rate independent', () => {
  let a = 0;
  for (let i = 0; i < 60; i++) a = damp(a, 1, 4, 1 / 60);
  const b = damp(0, 1, 4, 1);
  assert.ok(Math.abs(a - b) < 1e-9);
  assert.ok(b > 0.98 && b < 1);
});

test('tiers start low on small or weak devices', () => {
  assert.equal(initialTier({ narrow: false, cores: 8, saveData: false }), 'full');
  assert.equal(initialTier({ narrow: true, cores: 8, saveData: false }), 'low');
  assert.equal(initialTier({ narrow: false, cores: 4, saveData: false }), 'low');
  assert.equal(initialTier({ narrow: false, cores: 8, saveData: true }), 'low');
});

test('frame budget trips once when p95 is over budget', () => {
  assert.equal(percentile([1, 2, 3, 4, 100], 95), 100);
  const budget = createFrameBudget(20, 10);
  let trips = 0;
  for (let i = 0; i < 10; i++) trips += budget.record(16) ? 1 : 0;
  assert.equal(trips, 0);
  for (let i = 0; i < 30; i++) trips += budget.record(i % 2 ? 40 : 16) ? 1 : 0;
  assert.equal(trips, 1);
});

test('the opening scene starts at the top and ends before the first station is centred', () => {
  // Desktop: the hero is exactly one viewport tall.
  assert.equal(introProgress(1000, 0, 1000), 0);
  assert.equal(introProgress(1000, 650, 1000), 1);
  // Phone: a taller hero keeps the room still until the intro text has been scrolled through.
  assert.equal(introProgress(1300, 300, 1000), 0);
  assert.ok(introProgress(1300, 500, 1000) > 0);
});

test('the room camera ends with the monitor exactly covering the viewport', () => {
  for (const aspect of [0.46, 1, 16 / 9, 2.4]) {
    const { position, target, fov, shift } = roomView(1, aspect, aspect > 1);
    const height = 2 * position.distanceTo(target) * Math.tan((fov * Math.PI) / 360);
    assert.ok(height <= SCREEN.height + 1e-9);
    assert.ok(height * aspect <= SCREEN.width + 1e-9);
    assert.ok(target.distanceTo(SCREEN.center) < 1e-9);
    assert.equal(shift.x + shift.y, 0);
    // Starting from the monitor close-up ends in the same place.
    const focused = roomView(1, aspect, aspect > 1, 1);
    assert.ok(focused.position.distanceTo(position) < 1e-9);
    // The visible slice of the panel spans the same angle as the full-screen camera.
    const panelSlope = Math.tan((screenFov(45, aspect) * Math.PI) / 360);
    const shownSlope = (panelSlope * height) / SCREEN.height;
    assert.ok(Math.abs(shownSlope - Math.tan(Math.PI / 8)) < 1e-9);
  }
});

test('the puppy and its ball move smoothly between the bookshelf and the rug', () => {
  const step = 1 / 120;
  let before = playAt(0);
  for (let t = step; t < 20; t += step) {
    const now = playAt(t);
    const { ball, puppy } = now;
    // No teleporting, including where one throw ends and the next begins.
    const ballMove = Math.hypot(
      ball.x - before.ball.x,
      ball.y - before.ball.y,
      ball.z - before.ball.z,
    );
    assert.ok(ballMove < 0.06, `ball jumped ${ballMove} at ${t}`);
    assert.ok(Math.hypot(puppy.x - before.puppy.x, puppy.z - before.puppy.z) < 0.03);
    assert.ok(Math.abs(puppy.hop - before.puppy.hop) < 0.03);
    assert.ok(Math.cos(puppy.heading - before.puppy.heading) > 0.99);
    assert.ok(ball.y >= BALL_RADIUS && puppy.hop >= 0);
    // The ball never passes through the puppy: it only ever touches the nose.
    const gap = Math.hypot(ball.x - puppy.x, ball.z - puppy.z);
    assert.ok(gap > 0.54 || ball.y > puppy.hop + 0.9, `ball inside the puppy at ${t}`);
    before = now;
  }
  const near = (t: number, spot: { x: number; z: number }) =>
    Math.hypot(playAt(t).puppy.x - spot.x, playAt(t).puppy.z - spot.z) < 0.65;
  assert.ok(near(0, SHELF_SPOT) && near(4.5, RUG_SPOT) && near(9.1, SHELF_SPOT));
});

test('every project tile on the monitor can be hit, and the gaps cannot', () => {
  for (const count of [1, 4, 7, 8]) {
    tileLayout(count).forEach((tile, i) => {
      assert.ok(tile.x >= 0 && tile.y >= 0);
      assert.equal(tileAt((tile.x + 140) / 1280, 1 - (tile.y + 140) / 720, count), i);
    });
  }
  assert.equal(tileAt(0.5, 0.99, 7), -1);
  assert.equal(tileAt(0.001, 0.2, 7), -1);
});
