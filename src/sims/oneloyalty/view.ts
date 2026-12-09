// OneLoyalty: a rewards widget on a made-up storefront. It is a real Web Component; with Shadow DOM
// on, the store theme's aggressive CSS cannot reach it. Turn isolation off to see the conflict.
import { h, nextId, replace } from '../dom.ts';
import {
  LOCALES,
  PRODUCTS,
  REWARDS,
  addToCart,
  applyVoucher,
  checkout,
  discount,
  initialLoyalty,
  redeem,
  rewardLabel,
  subtotal,
  t,
  total,
  type Locale,
  type LoyaltyState,
} from './model.ts';

/** The kind of global rules merchant themes ship. Scoped to the mock store only. */
const THEME_CSS = `.ol-store button { background: #fde047; color: #1c1917; border: 2px dashed #1c1917;
  border-radius: 0; font: 700 0.85rem/1.2 Georgia, serif; text-transform: uppercase; letter-spacing: .08em;
  padding: .55rem .8rem; }
.ol-store ul { list-style: square; padding-left: 1.6rem; }
.ol-store p { font-family: Georgia, serif; font-style: italic; }`;

// Class selectors stay at (0,1,0): in light DOM the theme's `.ol-store button` (0,1,1) beats them.
function widgetCss(host: string): string {
  return `${host} { all: initial; position: absolute; right: 12px; bottom: 12px; z-index: 2;
  font: 400 13px/1.45 system-ui, sans-serif; color: #0f172a; }
.w-btn { all: unset; box-sizing: border-box; display: inline-block; cursor: pointer;
  padding: 6px 12px; border-radius: 999px; background: #4f46e5; color: #fff; font: 600 12px/1.2 system-ui, sans-serif; }
.w-btn:focus-visible { outline: 2px solid #a5b4fc; outline-offset: 2px; }
.w-btn[disabled] { opacity: .45; cursor: not-allowed; }
.w-launch { padding: 10px 16px; box-shadow: 0 6px 18px rgb(15 23 42 / .25); }
.w-panel { width: 230px; margin-bottom: 8px; padding: 12px; border-radius: 12px; background: #fff;
  box-shadow: 0 10px 30px rgb(15 23 42 / .25); }
.w-panel p { margin: 0 0 8px; }
.w-balance { font-weight: 700; font-size: 15px; }
.w-list { list-style: none; margin: 0 0 10px; padding: 0; display: grid; gap: 6px; }
.w-list li { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.w-code { font-family: ui-monospace, monospace; font-size: 12px; }
.w-muted { color: #64748b; font-size: 12px; }
.w-row { display: flex; justify-content: flex-end; }`;
}

type WidgetAction =
  { kind: 'toggle' } | { kind: 'redeem'; id: string } | { kind: 'apply'; code: string };

interface WidgetModel {
  state: LoyaltyState;
  locale: Locale;
  open: boolean;
}

class RewardsWidget extends HTMLElement {
  isolated = true;
  onAction: (a: WidgetAction) => void = () => {};
  private body: ShadowRoot | HTMLElement = this;

  connectedCallback() {
    this.body = this.isolated ? this.attachShadow({ mode: 'open' }) : this;
    this.body.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!btn || btn.hasAttribute('disabled')) return;
      const [kind, value] = (btn.dataset.action ?? '').split(':');
      if (kind === 'toggle') this.onAction({ kind });
      if (kind === 'redeem') this.onAction({ kind, id: value });
      if (kind === 'apply') this.onAction({ kind, code: value });
    });
  }

  render({ state, locale, open }: WidgetModel) {
    const style = h('style', {}, widgetCss(this.isolated ? ':host' : 'demo-rewards'));
    const btn = (label: string, action: string, disabled = false, extra = '') =>
      h(
        'button',
        { type: 'button', class: `w-btn ${extra}`, 'data-action': action, disabled },
        label,
      );
    const panel = h(
      'div',
      { class: 'w-panel', role: 'dialog', 'aria-label': t(locale, 'launcher') },
      h('p', { class: 'w-balance' }, t(locale, 'balance', { points: state.points })),
      h('p', { class: 'w-muted' }, t(locale, 'earn', { rate: state.pointsPerDollar })),
      h(
        'ul',
        { class: 'w-list' },
        ...REWARDS.map((r) =>
          h(
            'li',
            {},
            h(
              'span',
              {},
              rewardLabel(locale, r),
              h('br'),
              h('span', { class: 'w-muted' }, t(locale, 'needs', { points: r.cost })),
            ),
            btn(t(locale, 'redeem'), `redeem:${r.id}`, state.points < r.cost),
          ),
        ),
      ),
      h('p', {}, h('strong', {}, t(locale, 'vouchers'))),
      state.vouchers.length === 0
        ? h('p', { class: 'w-muted' }, t(locale, 'none'))
        : h(
            'ul',
            { class: 'w-list' },
            ...state.vouchers.map((v) =>
              h(
                'li',
                {},
                h('span', { class: 'w-code' }, v.code),
                v.used
                  ? h('span', { class: 'w-muted' }, t(locale, 'used'))
                  : state.applied === v.code
                    ? h('span', { class: 'w-muted' }, t(locale, 'applied'))
                    : btn(t(locale, 'apply'), `apply:${v.code}`),
              ),
            ),
          ),
    );
    replace(
      this.body,
      style,
      open ? panel : null,
      h(
        'div',
        { class: 'w-row' },
        btn(open ? '×' : `★ ${t(locale, 'launcher')}`, 'toggle', false, 'w-launch'),
      ),
    );
    const launch = this.body.querySelector('.w-launch');
    launch?.setAttribute('aria-expanded', String(open));
  }
}

const money = (n: number) => `$${n.toFixed(2)}`;

export function mountOneLoyalty(root: HTMLElement): void {
  if (!customElements.get('demo-rewards')) customElements.define('demo-rewards', RewardsWidget);

  let state = initialLoyalty();
  let locale: Locale = 'en';
  let open = false;
  let isolated = true;
  let widget: RewardsWidget;

  const status = h('p', { class: 'sim-note', 'aria-live': 'polite' });
  const cart = h('div', { class: 'ol-cart' });
  const store = h(
    'div',
    { class: 'ol-store' },
    h('style', {}, THEME_CSS),
    h(
      'div',
      { class: 'ol-store__bar' },
      h('strong', {}, 'Demo Store'),
      h('span', {}, 'Shop · About · Cart'),
    ),
    h(
      'ul',
      { class: 'ol-products' },
      ...PRODUCTS.map((p) =>
        h(
          'li',
          {},
          h('div', { class: `ol-thumb ol-thumb--${p.id}`, 'aria-hidden': 'true' }),
          h('p', {}, `${p.name} · ${money(p.price)}`),
          h(
            'button',
            { type: 'button', onclick: () => set(addToCart(state, p.id), `${p.name} added.`) },
            'Add to cart',
          ),
        ),
      ),
    ),
    cart,
  );

  const isoId = nextId('ol-iso');
  const iso = h('input', {
    type: 'checkbox',
    id: isoId,
    checked: true,
    onchange: () => {
      isolated = iso.checked;
      mountWidget();
      status.textContent = isolated
        ? 'Shadow DOM on: the theme rules stop at the widget boundary.'
        : 'Shadow DOM off: the theme’s button, list and font rules restyle the widget.';
    },
  });
  const rate = h(
    'select',
    {
      'aria-label': 'Points per dollar',
      onchange: () => set({ ...state, pointsPerDollar: Number(rate.value) }, ''),
    },
    h('option', { value: '1' }, '1 point per $1'),
    h('option', { value: '2' }, '2 points per $1'),
  );
  const lang = h(
    'select',
    {
      'aria-label': 'Widget language',
      onchange: () => {
        locale = lang.value as Locale;
        draw();
      },
    },
    ...LOCALES.map((l) => h('option', { value: l }, l === 'en' ? 'English' : 'Tiếng Việt')),
  );

  replace(
    root,
    h(
      'div',
      { class: 'sim-grid' },
      h(
        'div',
        { class: 'sim-col' },
        h('h3', {}, 'Merchant admin: program settings'),
        h('label', { class: 'om-field' }, 'Earning rule', rate),
        h('label', { class: 'om-field' }, 'Widget language', lang),
        h(
          'div',
          { class: 'ol-iso' },
          iso,
          h(
            'label',
            { for: isoId },
            h('strong', {}, 'Shadow DOM isolation'),
            h('span', {}, 'Render the widget in its own shadow root'),
          ),
        ),
        h('h3', {}, 'Theme CSS on this store'),
        h('pre', { class: 'ol-css' }, THEME_CSS),
        status,
      ),
      h('div', { class: 'sim-col' }, h('h3', {}, 'Storefront: customer view'), store),
    ),
  );

  function mountWidget() {
    widget?.remove();
    widget = document.createElement('demo-rewards') as RewardsWidget;
    widget.isolated = isolated;
    widget.onAction = (a) => {
      if (a.kind === 'toggle') open = !open;
      if (a.kind === 'redeem') set(redeem(state, a.id), 'Voucher issued. Apply it to the cart.');
      if (a.kind === 'apply') set(applyVoucher(state, a.code), 'Voucher applied to the cart.');
      draw();
    };
    store.append(widget);
    draw();
  }

  function set(next: LoyaltyState, message: string) {
    state = next;
    if (message) status.textContent = message;
    draw();
  }

  function draw() {
    widget.render({ state, locale, open });
    const empty = state.cart.length === 0;
    replace(
      cart,
      h('p', {}, empty ? 'Your cart is empty.' : `Cart: ${state.cart.length} item(s)`),
      empty
        ? null
        : h(
            'dl',
            {},
            h('dt', {}, 'Subtotal'),
            h('dd', {}, money(subtotal(state))),
            state.applied ? h('dt', {}, `Voucher ${state.applied}`) : null,
            state.applied ? h('dd', {}, `−${money(discount(state))}`) : null,
            h('dt', {}, 'Total'),
            h('dd', {}, money(total(state))),
          ),
      empty
        ? null
        : h(
            'button',
            {
              type: 'button',
              onclick: () => {
                const { state: next, earned } = checkout(state);
                set(next, `Order paid. +${earned} points.`);
              },
            },
            'Checkout',
          ),
    );
  }

  mountWidget();
}
