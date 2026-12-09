// Keyboard (arrows / WASD) and a touch joystick, merged into one movement vector.
import type { Input } from './types.ts';

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, 1],
  KeyW: [0, 1],
  ArrowDown: [0, -1],
  KeyS: [0, -1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

/** Normalises a raw direction so diagonals are not faster. */
export function normalise(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}

export function createInput(surface: HTMLElement, knob: HTMLElement, signal: AbortSignal) {
  const held = new Set<string>();
  const stick = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
  const RADIUS = 48;

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code in KEYS) {
        held.add(e.code);
        e.preventDefault();
      }
    },
    { signal },
  );
  window.addEventListener('keyup', (e) => held.delete(e.code), { signal });
  window.addEventListener('blur', () => held.clear(), { signal });

  surface.addEventListener(
    'pointerdown',
    (e) => {
      if (stick.id !== -1) return;
      stick.id = e.pointerId;
      stick.ox = e.clientX;
      stick.oy = e.clientY;
      surface.setPointerCapture(e.pointerId);
      knob.hidden = false;
      knob.style.left = `${e.clientX}px`;
      knob.style.top = `${e.clientY}px`;
      knob.style.setProperty('--dx', '0px');
      knob.style.setProperty('--dy', '0px');
    },
    { signal },
  );
  surface.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== stick.id) return;
      const v = normalise((e.clientX - stick.ox) / RADIUS, (stick.oy - e.clientY) / RADIUS);
      stick.x = v.x;
      stick.y = v.y;
      knob.style.setProperty('--dx', `${v.x * RADIUS}px`);
      knob.style.setProperty('--dy', `${-v.y * RADIUS}px`);
    },
    { signal },
  );
  const release = (e: PointerEvent) => {
    if (e.pointerId !== stick.id) return;
    stick.id = -1;
    stick.x = stick.y = 0;
    knob.hidden = true;
  };
  surface.addEventListener('pointerup', release, { signal });
  surface.addEventListener('pointercancel', release, { signal });

  return {
    read(): Input {
      let x = stick.x;
      let y = stick.y;
      for (const code of held) {
        x += KEYS[code][0];
        y += KEYS[code][1];
      }
      return { move: normalise(x, y) };
    },
    clear() {
      held.clear();
      stick.id = -1;
      stick.x = stick.y = 0;
      knob.hidden = true;
    },
  };
}
