// OneMobile: build a mobile app screen by dragging blocks into a phone preview. Each admin panel is
// a separate feature module owned by one of two teams; they share state only through the store.
import { h, replace } from '../dom.ts';
import {
  BLOCKS,
  MAX_BLOCKS,
  MODULES,
  PALETTE_COLORS,
  blockDef,
  createStore,
  type Block,
  type BlockType,
  type BuilderState,
  type LogEntry,
  type Module,
} from './model.ts';

const moduleName = (id: Module['id']) => MODULES.find((m) => m.id === id)?.name ?? id;
const moduleTeam = (id: Module['id']) => MODULES.find((m) => m.id === id)?.team ?? 'A';
const DRAG_TYPE = 'text/plain';

export function mountOneMobile(root: HTMLElement): void {
  const store = createStore();
  const log: LogEntry[] = [];

  const nameInput = h('input', {
    type: 'text',
    maxlength: 24,
    value: store.state.appName,
    'aria-label': 'App name',
    oninput: () => store.dispatch({ type: 'rename', appName: nameInput.value }),
  });
  const swatches = PALETTE_COLORS.map((color) =>
    h('button', {
      type: 'button',
      class: 'om-swatch',
      style: `--swatch:${color}`,
      'aria-label': `Primary color ${color}`,
      onclick: () => store.dispatch({ type: 'theme', primary: color }),
    }),
  );

  const paletteFor = (owner: Module['id']) =>
    h(
      'ul',
      { class: 'om-palette' },
      ...BLOCKS.filter((b) => b.owner === owner).map((b) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: 'om-chip',
              draggable: 'true',
              ondragstart: (e: Event) =>
                (e as DragEvent).dataTransfer?.setData(DRAG_TYPE, `new:${b.type}`),
              onclick: () => store.dispatch({ type: 'add', block: b.type }),
            },
            h('span', { 'aria-hidden': 'true' }, '+ '),
            b.label,
          ),
        ),
      ),
    );

  const panel = (id: Module['id'], ...body: (Node | string)[]) =>
    h(
      'section',
      { class: `om-module om-module--team${moduleTeam(id)}`, 'data-module': id },
      h(
        'header',
        {},
        h('strong', {}, moduleName(id)),
        h('span', { class: 'om-team' }, `Team ${moduleTeam(id)}`),
      ),
      ...body,
    );

  const screen = h('ol', { class: 'om-screen', 'aria-label': 'App screen blocks' });
  const appBar = h('div', { class: 'om-appbar' });
  const count = h('p', { class: 'om-count' });
  const logList = h('ol', { class: 'om-log', 'aria-live': 'polite' });

  screen.addEventListener('dragover', (e) => e.preventDefault());
  screen.addEventListener('drop', (e) => {
    e.preventDefault();
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-block]');
    let index = store.state.blocks.length;
    if (target) {
      const rect = target.getBoundingClientRect();
      index = Number(target.dataset.index) + (e.clientY > rect.top + rect.height / 2 ? 1 : 0);
    }
    drop(e.dataTransfer?.getData(DRAG_TYPE) ?? '', index);
  });

  function drop(data: string, index: number) {
    const [kind, value] = data.split(':');
    if (kind === 'new') store.dispatch({ type: 'add', block: value as BlockType, index });
    if (kind === 'move') {
      const id = Number(value);
      const from = store.state.blocks.findIndex((b) => b.id === id);
      store.dispatch({ type: 'move', id, to: from < index ? index - 1 : index });
    }
  }

  replace(
    root,
    h(
      'div',
      { class: 'sim-grid om' },
      h(
        'div',
        { class: 'sim-col' },
        h('h3', {}, 'Merchant admin: feature modules'),
        panel(
          'branding',
          h('label', { class: 'om-field' }, 'App name', nameInput),
          h(
            'div',
            { class: 'om-swatches', role: 'group', 'aria-label': 'Primary color' },
            ...swatches,
          ),
        ),
        panel('layout', paletteFor('layout')),
        panel('catalog', paletteFor('catalog')),
        h('p', { class: 'sim-note' }, 'Click a block to add it, or drag it into the phone.'),
      ),
      h(
        'div',
        { class: 'sim-col om-preview' },
        h('h3', {}, 'App preview'),
        h(
          'div',
          { class: 'om-phone' },
          h('div', { class: 'om-notch', 'aria-hidden': 'true' }),
          appBar,
          screen,
        ),
        count,
        h('h3', {}, 'Shared store'),
        logList,
      ),
    ),
  );

  store.subscribe((state, entry) => {
    root.style.setProperty('--om-primary', state.primary);
    appBar.textContent = state.appName || 'Untitled app';
    swatches.forEach((s, i) =>
      s.setAttribute('aria-pressed', String(PALETTE_COLORS[i] === state.primary)),
    );
    renderScreen(state);
    count.textContent = `${state.blocks.length} of ${MAX_BLOCKS} blocks`;
    if (entry) {
      log.unshift(entry);
      log.length = Math.min(log.length, 4);
      flash(entry.notified);
    }
    renderLog();
  });

  function renderScreen(state: BuilderState) {
    replace(
      screen,
      ...state.blocks.map((b, i) => blockItem(b, i, state.blocks.length)),
      state.blocks.length === 0 ? h('li', { class: 'om-empty' }, 'Drop blocks here') : null,
    );
  }

  function blockItem(b: Block, index: number, total: number) {
    const def = blockDef(b.type);
    const li = h(
      'li',
      {
        class: `om-block om-block--${b.type} om-module--team${moduleTeam(def.owner)}`,
        'data-block': b.id,
        'data-index': index,
        draggable: 'true',
        ondragstart: (e: Event) =>
          (e as DragEvent).dataTransfer?.setData(DRAG_TYPE, `move:${b.id}`),
      },
      preview(b.type),
      h(
        'div',
        { class: 'om-tools' },
        h('span', { class: 'om-tag' }, `${def.label} · Team ${moduleTeam(def.owner)}`),
        h(
          'button',
          {
            type: 'button',
            'aria-label': `Move ${def.label} up`,
            disabled: index === 0,
            onclick: () => store.dispatch({ type: 'move', id: b.id, to: index - 1 }),
          },
          '↑',
        ),
        h(
          'button',
          {
            type: 'button',
            'aria-label': `Move ${def.label} down`,
            disabled: index === total - 1,
            onclick: () => store.dispatch({ type: 'move', id: b.id, to: index + 1 }),
          },
          '↓',
        ),
        h(
          'button',
          {
            type: 'button',
            'aria-label': `Remove ${def.label}`,
            onclick: () => store.dispatch({ type: 'remove', id: b.id }),
          },
          '×',
        ),
      ),
    );
    return li;
  }

  function renderLog() {
    if (log.length === 0) {
      replace(logList, h('li', { class: 'sim-note' }, 'Changes from any module show up here.'));
      return;
    }
    replace(
      logList,
      ...log.map((e) =>
        h(
          'li',
          {},
          h('strong', {}, `${moduleName(e.from)} (Team ${moduleTeam(e.from)})`),
          ` dispatched ${e.action} → store notified ${e.notified.map(moduleName).join(', ')}`,
        ),
      ),
    );
  }

  function flash(ids: Module['id'][]) {
    for (const id of ids) {
      const el = root.querySelector<HTMLElement>(`[data-module="${id}"]`);
      if (!el) continue;
      el.classList.remove('is-notified');
      void el.offsetWidth;
      el.classList.add('is-notified');
    }
  }
}

function preview(type: BlockType): HTMLElement {
  switch (type) {
    case 'banner':
      return h('div', { class: 'om-p-banner' }, h('span', {}, 'New season'));
    case 'countdown':
      return h('div', { class: 'om-p-count' }, 'Sale ends in 02:14:09');
    case 'products':
      return h('div', { class: 'om-p-grid' }, h('i'), h('i'), h('i'), h('i'));
    case 'collections':
      return h('div', { class: 'om-p-list' }, h('i'), h('i'), h('i'));
  }
}
