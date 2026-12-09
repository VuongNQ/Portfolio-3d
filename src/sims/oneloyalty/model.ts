// OneLoyalty simulation model: a customer earns points on a made-up storefront, redeems them for a
// voucher and applies it at the cart. Pure TypeScript, no DOM.

export interface Product {
  id: string;
  name: string;
  price: number;
}

export const PRODUCTS: readonly Product[] = [
  { id: 'mug', name: 'Ceramic mug', price: 18 },
  { id: 'tote', name: 'Canvas tote', price: 24 },
  { id: 'lamp', name: 'Desk lamp', price: 59 },
];

export interface Reward {
  id: string;
  cost: number;
  /** Fixed amount off, in dollars, or a percentage off the subtotal. */
  off: { amount: number } | { percent: number };
}

export const REWARDS: readonly Reward[] = [
  { id: 'off5', cost: 100, off: { amount: 5 } },
  { id: 'off10', cost: 180, off: { amount: 10 } },
  { id: 'pct15', cost: 300, off: { percent: 15 } },
];

export interface Voucher {
  code: string;
  rewardId: string;
  used: boolean;
}

export interface LoyaltyState {
  points: number;
  /** Points earned per whole dollar spent; set by the merchant. */
  pointsPerDollar: number;
  cart: string[];
  vouchers: Voucher[];
  applied: string | null;
  issued: number;
}

export function initialLoyalty(): LoyaltyState {
  return { points: 120, pointsPerDollar: 1, cart: [], vouchers: [], applied: null, issued: 0 };
}

const reward = (id: string) => REWARDS.find((r) => r.id === id);
const product = (id: string) => PRODUCTS.find((p) => p.id === id);

export function subtotal(s: LoyaltyState): number {
  return s.cart.reduce((sum, id) => sum + (product(id)?.price ?? 0), 0);
}

export function discount(s: LoyaltyState): number {
  const v = s.vouchers.find((x) => x.code === s.applied);
  const r = v && reward(v.rewardId);
  if (!r) return 0;
  const sub = subtotal(s);
  const off = 'amount' in r.off ? r.off.amount : Math.round(sub * r.off.percent) / 100;
  return Math.min(sub, off);
}

export const total = (s: LoyaltyState) => subtotal(s) - discount(s);

export function addToCart(s: LoyaltyState, productId: string): LoyaltyState {
  return product(productId) ? { ...s, cart: [...s.cart, productId] } : s;
}

export function redeem(s: LoyaltyState, rewardId: string): LoyaltyState {
  const r = reward(rewardId);
  if (!r || s.points < r.cost) return s;
  const issued = s.issued + 1;
  const code = `${r.id.toUpperCase()}-${String(1000 + issued * 37).slice(-4)}`;
  return {
    ...s,
    points: s.points - r.cost,
    issued,
    vouchers: [...s.vouchers, { code, rewardId, used: false }],
  };
}

export function applyVoucher(s: LoyaltyState, code: string | null): LoyaltyState {
  if (code === null) return { ...s, applied: null };
  const v = s.vouchers.find((x) => x.code === code && !x.used);
  return v ? { ...s, applied: code } : s;
}

/** Pays for the cart: marks the applied voucher used and earns points on the amount paid. */
export function checkout(s: LoyaltyState): { state: LoyaltyState; earned: number } {
  if (s.cart.length === 0) return { state: s, earned: 0 };
  const earned = Math.floor(total(s)) * s.pointsPerDollar;
  return {
    earned,
    state: {
      ...s,
      points: s.points + earned,
      cart: [],
      applied: null,
      vouchers: s.vouchers.map((v) => (v.code === s.applied ? { ...v, used: true } : v)),
    },
  };
}

export const LOCALES = ['en', 'vi'] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * Widget strings. In the real app, scripts compiled translations into the bundle at build time;
 * here both locales are inlined the same way, so switching needs no request.
 */
const STRINGS = {
  en: {
    launcher: 'Rewards',
    balance: 'You have {points} points',
    redeem: 'Redeem',
    needs: '{points} pts',
    amountOff: '${value} off',
    percentOff: '{value}% off',
    vouchers: 'Your vouchers',
    none: 'Redeem points to get a voucher.',
    apply: 'Apply',
    applied: 'Applied',
    used: 'Used',
    earn: 'Earn {rate} point per $1',
  },
  vi: {
    launcher: 'Ưu đãi',
    balance: 'Bạn có {points} điểm',
    redeem: 'Đổi',
    needs: '{points} điểm',
    amountOff: 'Giảm ${value}',
    percentOff: 'Giảm {value}%',
    vouchers: 'Voucher của bạn',
    none: 'Đổi điểm để nhận voucher.',
    apply: 'Dùng',
    applied: 'Đã áp dụng',
    used: 'Đã dùng',
    earn: 'Tích {rate} điểm cho mỗi $1',
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type StringKey = keyof (typeof STRINGS)['en'];

export function t(locale: Locale, key: StringKey, vars: Record<string, string | number> = {}) {
  return STRINGS[locale][key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''));
}

export function rewardLabel(locale: Locale, r: Reward): string {
  return 'amount' in r.off
    ? t(locale, 'amountOff', { value: r.off.amount })
    : t(locale, 'percentOff', { value: r.off.percent });
}

/** Same key set in every locale; checked by tests the way the build script would. */
export function missingKeys(): string[] {
  const en = Object.keys(STRINGS.en);
  return LOCALES.flatMap((l) => en.filter((k) => !(k in STRINGS[l])).map((k) => `${l}.${k}`));
}
