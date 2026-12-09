// OneMobile simulation model: a merchant builds a mobile app screen from blocks. Feature modules
// owned by two teams talk only through one shared store, like the micro front-end admin.
// Pure TypeScript, no DOM.

export type Team = 'A' | 'B';

export interface Module {
  id: 'layout' | 'catalog' | 'branding';
  name: string;
  team: Team;
}

export const MODULES: readonly Module[] = [
  { id: 'layout', name: 'Layout module', team: 'A' },
  { id: 'branding', name: 'Branding module', team: 'A' },
  { id: 'catalog', name: 'Catalog module', team: 'B' },
];

export type BlockType = 'banner' | 'countdown' | 'products' | 'collections';

export interface BlockDef {
  type: BlockType;
  label: string;
  owner: Module['id'];
}

export const BLOCKS: readonly BlockDef[] = [
  { type: 'banner', label: 'Image banner', owner: 'layout' },
  { type: 'countdown', label: 'Sale countdown', owner: 'layout' },
  { type: 'products', label: 'Product grid', owner: 'catalog' },
  { type: 'collections', label: 'Collection list', owner: 'catalog' },
];

export const blockDef = (type: BlockType) => BLOCKS.find((b) => b.type === type) as BlockDef;

export interface Block {
  id: number;
  type: BlockType;
}

export interface BuilderState {
  appName: string;
  primary: string;
  blocks: Block[];
  nextId: number;
}

export type Action =
  | { type: 'add'; block: BlockType; index?: number }
  | { type: 'move'; id: number; to: number }
  | { type: 'remove'; id: number }
  | { type: 'theme'; primary: string }
  | { type: 'rename'; appName: string };

export const MAX_BLOCKS = 6;

export const PALETTE_COLORS = ['#2563eb', '#db2777', '#059669', '#ea580c'] as const;

export function initialState(): BuilderState {
  return {
    appName: 'Demo Store',
    primary: PALETTE_COLORS[0],
    blocks: [
      { id: 1, type: 'banner' },
      { id: 2, type: 'products' },
    ],
    nextId: 3,
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function reduce(state: BuilderState, action: Action): BuilderState {
  switch (action.type) {
    case 'add': {
      if (state.blocks.length >= MAX_BLOCKS) return state;
      const blocks = [...state.blocks];
      const at = clamp(action.index ?? blocks.length, 0, blocks.length);
      blocks.splice(at, 0, { id: state.nextId, type: action.block });
      return { ...state, blocks, nextId: state.nextId + 1 };
    }
    case 'move': {
      const from = state.blocks.findIndex((b) => b.id === action.id);
      const to = clamp(action.to, 0, state.blocks.length - 1);
      if (from < 0 || to === from) return state;
      const blocks = [...state.blocks];
      const [block] = blocks.splice(from, 1);
      blocks.splice(to, 0, block);
      return { ...state, blocks };
    }
    case 'remove': {
      const blocks = state.blocks.filter((b) => b.id !== action.id);
      return blocks.length === state.blocks.length ? state : { ...state, blocks };
    }
    case 'theme':
      return action.primary === state.primary ? state : { ...state, primary: action.primary };
    case 'rename': {
      const appName = action.appName.slice(0, 24);
      return appName === state.appName ? state : { ...state, appName };
    }
  }
}

/** Which module dispatches an action (the one that owns the UI it came from). */
export function sourceOf(action: Action): Module['id'] {
  switch (action.type) {
    case 'theme':
    case 'rename':
      return 'branding';
    case 'add':
      return blockDef(action.block).owner;
    default:
      // Reordering and removing happen on the canvas, which the layout module owns.
      return 'layout';
  }
}

/** Modules that must re-render after a change: every module whose blocks read the changed keys. */
export function affectedModules(prev: BuilderState, next: BuilderState): Module['id'][] {
  const out = new Set<Module['id']>();
  if (prev.primary !== next.primary || prev.appName !== next.appName) {
    out.add('branding');
    for (const b of next.blocks) out.add(blockDef(b.type).owner);
  }
  if (prev.blocks !== next.blocks) {
    // Order belongs to the layout module; owners only hear about blocks added or removed.
    out.add('layout');
    const before = new Set(prev.blocks.map((b) => b.id));
    const after = new Set(next.blocks.map((b) => b.id));
    for (const b of prev.blocks) if (!after.has(b.id)) out.add(blockDef(b.type).owner);
    for (const b of next.blocks) if (!before.has(b.id)) out.add(blockDef(b.type).owner);
  }
  return MODULES.map((m) => m.id).filter((id) => out.has(id));
}

export interface LogEntry {
  from: Module['id'];
  action: Action['type'];
  notified: Module['id'][];
}

/** Minimal shared store: dispatch, subscribe, and a log of who changed what. */
export function createStore(state = initialState()) {
  const listeners = new Set<(s: BuilderState, entry: LogEntry | null) => void>();
  return {
    get state() {
      return state;
    },
    dispatch(action: Action) {
      const prev = state;
      const next = reduce(prev, action);
      if (next === prev) return;
      state = next;
      const entry = {
        from: sourceOf(action),
        action: action.type,
        notified: affectedModules(prev, next),
      };
      listeners.forEach((l) => l(state, entry));
    },
    subscribe(listener: (s: BuilderState, entry: LogEntry | null) => void) {
      listeners.add(listener);
      listener(state, null);
      return () => listeners.delete(listener);
    },
  };
}
