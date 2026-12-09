import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BASELINE,
  OPTIMIZATIONS,
  applyOptimizations,
  coreWebVitals,
  logNormalScore,
  performanceScore,
  type OptimizationId,
} from '../src/sims/swift/model.ts';
import {
  MAX_BLOCKS,
  affectedModules,
  createStore,
  initialState,
  reduce,
  type LogEntry,
} from '../src/sims/onemobile/model.ts';
import {
  addToCart,
  applyVoucher,
  checkout,
  discount,
  initialLoyalty,
  missingKeys,
  redeem,
  t,
  total,
} from '../src/sims/oneloyalty/model.ts';

const all = new Set<OptimizationId>(OPTIMIZATIONS.map((o) => o.id));

test('swift: log-normal curve hits its control points', () => {
  assert.ok(Math.abs(logNormalScore(2500, 2500, 4000) - 0.9) < 0.001);
  assert.ok(Math.abs(logNormalScore(4000, 2500, 4000) - 0.5) < 0.001);
  assert.equal(logNormalScore(0, 2500, 4000), 1);
});

test('swift: baseline fails, all optimizations score above 80 and pass Core Web Vitals', () => {
  assert.ok(performanceScore(BASELINE) < 50);
  assert.equal(coreWebVitals(BASELINE).passed, false);
  const optimized = applyOptimizations(BASELINE, all);
  assert.ok(performanceScore(optimized) > 80);
  assert.equal(coreWebVitals(optimized).passed, true);
});

test('swift: every performance optimization matters, SEO meta does not change the lab score', () => {
  const full = performanceScore(applyOptimizations(BASELINE, all));
  for (const o of OPTIMIZATIONS) {
    const without = new Set(all);
    without.delete(o.id);
    const score = performanceScore(applyOptimizations(BASELINE, without));
    if (o.id === 'seo-meta') assert.equal(score, full);
    else assert.ok(score < full, o.id);
  }
});

test('onemobile: add, move, remove and the block limit', () => {
  let s = initialState();
  s = reduce(s, { type: 'add', block: 'countdown', index: 0 });
  assert.deepEqual(
    s.blocks.map((b) => b.type),
    ['countdown', 'banner', 'products'],
  );
  s = reduce(s, { type: 'move', id: s.blocks[0].id, to: 2 });
  assert.deepEqual(
    s.blocks.map((b) => b.type),
    ['banner', 'products', 'countdown'],
  );
  s = reduce(s, { type: 'remove', id: s.blocks[1].id });
  assert.equal(s.blocks.length, 2);
  for (let i = 0; i < 10; i++) s = reduce(s, { type: 'add', block: 'collections' });
  assert.equal(s.blocks.length, MAX_BLOCKS);
});

test('onemobile: a theme change from Team A reaches Team B blocks through the store', () => {
  const store = createStore();
  const entries: LogEntry[] = [];
  store.subscribe((_, entry) => entry && entries.push(entry));
  store.dispatch({ type: 'theme', primary: '#db2777' });
  assert.equal(store.state.primary, '#db2777');
  assert.equal(entries[0].from, 'branding');
  assert.ok(entries[0].notified.includes('catalog'));
  store.dispatch({ type: 'theme', primary: '#db2777' });
  assert.equal(entries.length, 1, 'no-op changes notify nobody');
});

test('onemobile: reordering layout-only blocks does not wake the catalog module', () => {
  let s = initialState();
  s = reduce(s, { type: 'add', block: 'countdown' });
  const next = reduce(s, { type: 'move', id: s.blocks[2].id, to: 0 });
  assert.deepEqual(affectedModules(s, next), ['layout']);
});

test('oneloyalty: redeem, apply, checkout', () => {
  let s = initialLoyalty();
  s = addToCart(addToCart(s, 'mug'), 'tote');
  assert.equal(redeem(s, 'off10'), s, 'not enough points');
  s = redeem(s, 'off5');
  assert.equal(s.points, 20);
  const code = s.vouchers[0].code;
  s = applyVoucher(s, code);
  assert.equal(discount(s), 5);
  assert.equal(total(s), 37);
  const { state, earned } = checkout(s);
  assert.equal(earned, 37);
  assert.equal(state.points, 57);
  assert.equal(state.vouchers[0].used, true);
  assert.equal(applyVoucher(state, code).applied, null, 'used vouchers cannot be applied again');
});

test('oneloyalty: discount never exceeds the subtotal', () => {
  let s = { ...initialLoyalty(), points: 500 };
  s = redeem(addToCart(s, 'mug'), 'off10');
  s = applyVoucher(s, s.vouchers[0].code);
  assert.equal(discount(s), 10);
  s = redeem(s, 'pct15');
  s = applyVoucher(s, s.vouchers[1].code);
  assert.equal(discount(s), 2.7);
});

test('oneloyalty: every locale has every string', () => {
  assert.deepEqual(missingKeys(), []);
  assert.equal(t('vi', 'balance', { points: 120 }), 'Bạn có 120 điểm');
});
