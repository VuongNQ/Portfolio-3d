// Interactive 2D simulations of the Firegroup apps. Loaded as a lazy chunk when the Firegroup
// station nears the viewport. Each app is a pure model (./<app>/model.ts) plus a DOM view, so a
// later 3D view can drive the same model.
import './sims.css';
import { h, replace } from './dom.ts';
import { mountOneLoyalty } from './oneloyalty/view.ts';
import { mountOneMobile } from './onemobile/view.ts';
import { mountSwift } from './swift/view.ts';

interface Sim {
  id: string;
  name: string;
  tagline: string;
  mount(root: HTMLElement, reducedMotion: boolean): void;
}

const SIMS: readonly Sim[] = [
  {
    id: 'swift',
    name: 'Swift',
    tagline: 'PageSpeed and SEO for merchant stores',
    mount: mountSwift,
  },
  {
    id: 'onemobile',
    name: 'OneMobile',
    tagline: 'Mobile app builder for merchants',
    mount: mountOneMobile,
  },
  {
    id: 'oneloyalty',
    name: 'OneLoyalty',
    tagline: 'Loyalty points and vouchers on the storefront',
    mount: mountOneLoyalty,
  },
];

export function mountSims(container: HTMLElement): void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base = container.id || 'sims';
  const tabs = SIMS.map((s, i) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        id: `${base}-tab-${s.id}`,
        'aria-controls': `${base}-panel-${s.id}`,
        'aria-selected': String(i === 0),
        tabindex: i === 0 ? 0 : -1,
        class: 'sim-tab',
        onclick: () => select(i),
      },
      h('strong', {}, s.name),
      h('span', {}, s.tagline),
    ),
  );
  const panels = SIMS.map((s, i) =>
    h('div', {
      role: 'tabpanel',
      id: `${base}-panel-${s.id}`,
      'aria-labelledby': `${base}-tab-${s.id}`,
      class: 'sim-panel',
      hidden: i !== 0,
    }),
  );
  const mounted = new Set<number>();

  const list = h(
    'div',
    { role: 'tablist', 'aria-label': 'Firegroup apps', class: 'sim-tabs' },
    ...tabs,
  );
  list.addEventListener('keydown', (e) => {
    const current = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (current + step + SIMS.length) % SIMS.length;
    select(next);
    tabs[next].focus();
  });

  function select(index: number) {
    tabs.forEach((t, i) => {
      t.setAttribute('aria-selected', String(i === index));
      t.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (!mounted.has(index)) {
      mounted.add(index);
      SIMS[index].mount(panels[index], reducedMotion);
    }
  }

  replace(
    container,
    h(
      'div',
      { class: 'sim__head' },
      h('h3', {}, 'Try the apps'),
      h(
        'p',
        {},
        'Simplified 2D simulations with made-up stores and numbers. They show what each app did for merchants and their customers, not the real product UI.',
      ),
    ),
    list,
    ...panels,
  );
  select(0);
}
