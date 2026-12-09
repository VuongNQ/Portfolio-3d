// Firegroup game shell: a full-screen overlay with the map, three zones, HUD and screens.
// Loaded on demand when the visitor presses Play; shares the lazy three chunk with the 3D scene.
import './game.css';
import { createInput } from './engine/input.ts';
import type { Drawable, Hud, Scene, SceneEvent, ZoneId } from './engine/types.ts';
import { createView2D, type View2D } from './engine/view2d.ts';
import { loadProgress, saveProgress } from './progress.ts';
import { createHub } from './scenes/hub.ts';
import { createOneLoyalty } from './scenes/oneloyalty.ts';
import { createOneMobile } from './scenes/onemobile.ts';
import { createSwift } from './scenes/swift.ts';
import { ZONES, zone } from './scenes/zones.ts';

const CREATE: Record<ZoneId, () => Scene> = {
  swift: () => createSwift(),
  onemobile: () => createOneMobile(),
  oneloyalty: () => createOneLoyalty(),
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

interface Button {
  label: string;
  primary?: boolean;
  onClick: () => void;
}

let open = false;

export function openGame(opener: HTMLElement): void {
  if (open) return;
  open = true;
  const controller = new AbortController();
  const { signal } = controller;

  const root = el('div', 'game');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Firegroup game');
  const canvas = el('canvas', 'game__canvas');
  canvas.tabIndex = -1;
  const hudEl = el('div', 'game__hud');
  const knob = el('div', 'game__knob');
  knob.hidden = true;
  const close = el('button', 'game__close', 'Close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close game (Esc)');
  const screen = el('div', 'game__screen');
  screen.hidden = true;
  root.append(canvas, hudEl, close, knob, screen);
  document.body.append(root);
  document.documentElement.classList.add('game-open');

  const input = createInput(canvas, knob, signal);
  let view: View2D | undefined;
  try {
    view = createView2D(canvas);
  } catch {
    showScreen(
      'This game needs WebGL',
      ['Your browser could not start WebGL. The rest of the page works without it.'],
      [{ label: 'Close', primary: true, onClick: shut }],
    );
    close.addEventListener('click', shut, { signal });
    return;
  }

  const completed = loadProgress();
  let current: ZoneId | null = null;
  let scene: Scene = createHub(completed);
  let paused = true;
  let hudKey = '';
  let time = 0;

  const active = view;
  const resizeObserver = new ResizeObserver(() => active.resize());
  resizeObserver.observe(canvas);
  signal.addEventListener('abort', () => resizeObserver.disconnect());

  close.addEventListener('click', shut, { signal });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (current && screen.hidden) toHub();
      else shut();
    },
    { signal },
  );

  function showScreen(title: string, body: string[], buttons: Button[], eyebrow = '') {
    paused = true;
    input.clear();
    screen.replaceChildren();
    const card = el('div', 'game__card');
    if (eyebrow) card.append(el('p', 'game__eyebrow', eyebrow));
    card.append(el('h2', '', title));
    const list = el('ul');
    for (const line of body) list.append(el('li', '', line));
    card.append(list);
    const actions = el('div', 'game__actions');
    for (const b of buttons) {
      const btn = el('button', b.primary ? 'game__btn game__btn--primary' : 'game__btn', b.label);
      btn.type = 'button';
      btn.addEventListener('click', b.onClick);
      actions.append(btn);
    }
    card.append(actions);
    screen.append(card);
    screen.hidden = false;
    (actions.querySelector('.game__btn--primary') as HTMLButtonElement | null)?.focus();
  }

  function play() {
    screen.hidden = true;
    paused = false;
    canvas.focus();
  }

  function toHub() {
    scene = createHub(completed, current);
    current = null;
    play();
  }

  function enterZone(id: ZoneId) {
    const z = zone(id);
    showScreen(
      `${z.name}: ${z.subtitle}`,
      z.howTo,
      [
        {
          label: 'Start',
          primary: true,
          onClick: () => {
            current = id;
            scene = CREATE[id]();
            play();
          },
        },
        {
          label: 'Back to map',
          onClick: () => {
            current = id;
            toHub();
          },
        },
      ],
      completed.has(id) ? 'Cleared before · play again' : 'New zone',
    );
  }

  function handle(event: SceneEvent) {
    if (event.type === 'enter') return enterZone(event.zone);
    const id = current as ZoneId;
    const z = zone(id);
    if (event.type === 'win') {
      completed.add(id);
      saveProgress(completed);
      const all = completed.size === ZONES.length;
      showScreen(
        `${z.name} cleared`,
        [...z.achievement, ...(all ? ['All three zones cleared. Thanks for playing!'] : [])],
        [{ label: 'Back to map', primary: true, onClick: toHub }],
        'What I built at Firegroup',
      );
    } else {
      showScreen(
        `${z.name}: not this time`,
        [event.reason],
        [
          {
            label: 'Try again',
            primary: true,
            onClick: () => {
              scene = CREATE[id]();
              play();
            },
          },
          { label: 'Back to map', onClick: toHub },
        ],
      );
    }
  }

  function renderHud(h: Hud) {
    const key = JSON.stringify(h);
    if (key === hudKey) return;
    hudKey = key;
    hudEl.replaceChildren();
    const text = el('div', 'game__hud-text');
    text.append(el('strong', '', h.title));
    for (const line of h.lines) text.append(el('span', '', line));
    hudEl.append(text);
    if (h.meter) {
      const meter = el('div', `game__meter${h.meter.good ? ' is-good' : ''}`);
      meter.append(el('b', '', String(h.meter.value)), el('small', '', h.meter.label));
      hudEl.append(meter);
    }
    if (h.progress !== undefined) {
      const bar = el('div', 'game__bar');
      bar.style.setProperty('--p', String(h.progress));
      hudEl.append(bar);
    }
  }

  /** The scene plus a bobbing pointer over the next target. */
  const withPointer = (s: Scene): Scene => ({
    ...s,
    draw() {
      const out = s.draw();
      const h = s.hint();
      if (h && !paused) {
        const pointer: Drawable = {
          id: 'hint',
          shape: 'label',
          x: h.x,
          y: h.y + 1.2 + Math.sin(time * 5) * 0.15,
          w: 0.6,
          h: 0.6,
          color: 'transparent',
          text: '▼',
          textColor: '#fde047',
          z: 40,
          opacity: 0.85,
        };
        out.push(pointer);
      }
      return out;
    },
  });

  let last = performance.now();
  let frame = 0;
  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    if (!paused) {
      const event = scene.update(dt, input.read());
      if (event) handle(event);
    }
    renderHud(scene.hud());
    active.render(withPointer(scene));
  }
  frame = requestAnimationFrame(loop);

  function shut() {
    cancelAnimationFrame(frame);
    controller.abort();
    view?.dispose();
    root.remove();
    document.documentElement.classList.remove('game-open');
    open = false;
    opener.focus();
  }

  showScreen(
    'Three apps, three zones',
    [
      'From 2022 to 2026 I built front-end architecture for three Shopify apps at Firegroup. Each one is a zone on this map.',
      'Move with the arrow keys or WASD. On a touch screen, drag anywhere to steer.',
      'Clear a zone to unlock what I actually built there. Stores, numbers and customers here are made up.',
      ...(window.matchMedia('(orientation: portrait) and (max-width: 768px)').matches
        ? ['Tip: turn your phone sideways for a bigger map.']
        : []),
    ],
    [{ label: completed.size > 0 ? 'Continue' : 'Start', primary: true, onClick: play }],
    `Zones cleared ${completed.size} / ${ZONES.length}`,
  );
}
