// Which zones the visitor has cleared, kept in localStorage. Failing storage just means no saving.
import type { ZoneId } from './engine/types.ts';

const KEY = 'portfolio-firegroup-game';
const VALID: readonly ZoneId[] = ['swift', 'onemobile', 'oneloyalty'];

export function parseProgress(raw: string | null): Set<ZoneId> {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    return new Set(Array.isArray(list) ? VALID.filter((z) => list.includes(z)) : []);
  } catch {
    return new Set();
  }
}

export function loadProgress(): Set<ZoneId> {
  try {
    return parseProgress(localStorage.getItem(KEY));
  } catch {
    return new Set();
  }
}

export function saveProgress(done: ReadonlySet<ZoneId>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...done]));
  } catch {
    // Private mode or storage full: progress lasts for this visit only.
  }
}
