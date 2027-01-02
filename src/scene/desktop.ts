// The desktop shown on the workspace monitor: one tile per timeline entry, painted to a 2D canvas.
// The same links exist as real anchors in the page's table of contents, so this is only a shortcut.
import * as THREE from 'three';
import type { Station, Visual } from '../content/schema.ts';

const W = 1280;
const H = 720;
const COLUMNS = 4;
const TILE = { width: 292, height: 282, gap: 18, top: 112 };

export interface Tile {
  x: number;
  y: number;
}

/** Top-left corners of the tiles in canvas pixels: rows of four, each row centred. */
export function tileLayout(count: number): Tile[] {
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / COLUMNS);
    const inRow = Math.min(COLUMNS, count - row * COLUMNS);
    const rowWidth = inRow * TILE.width + (inRow - 1) * TILE.gap;
    return {
      x: (W - rowWidth) / 2 + (i % COLUMNS) * (TILE.width + TILE.gap),
      y: TILE.top + row * (TILE.height + TILE.gap),
    };
  });
}

/** Tile under a texture coordinate (v points up), or -1. */
export function tileAt(u: number, v: number, count: number): number {
  const x = u * W;
  const y = (1 - v) * H;
  return tileLayout(count).findIndex(
    (t) => x >= t.x && x <= t.x + TILE.width && y >= t.y && y <= t.y + TILE.height,
  );
}

export interface Desktop {
  texture: THREE.CanvasTexture;
  /** Highlights one tile; -1 for none. */
  highlight(index: number): void;
}

export function buildDesktop(stations: readonly Station[]): Desktop {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let shown = -1;
  const paint = () => {
    if (c) draw(c, stations, shown);
    texture.needsUpdate = true;
  };
  paint();
  return {
    texture,
    highlight(index) {
      if (index === shown) return;
      shown = index;
      paint();
    },
  };
}

function draw(c: CanvasRenderingContext2D, stations: readonly Station[], active: number) {
  const text = (value: string, x: number, y: number, size: number, color: string) => {
    c.font = `600 ${size}px system-ui, sans-serif`;
    c.fillStyle = color;
    c.fillText(value, x, y);
  };
  const sky = c.createLinearGradient(0, 0, W, H);
  sky.addColorStop(0, '#1e3a8a');
  sky.addColorStop(1, '#581c87');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  c.textAlign = 'center';
  text('My work', W / 2, 74, 52, '#f8fafc');

  tileLayout(stations.length).forEach(({ x, y }, i) => {
    const station = stations[i];
    c.fillStyle = i === active ? 'rgb(125 211 252 / 0.4)' : 'rgb(11 16 32 / 0.5)';
    c.beginPath();
    c.roundRect(x, y, TILE.width, TILE.height, 26);
    c.fill();

    const middle = x + TILE.width / 2;
    c.fillStyle = station.kind === 'career' ? '#0369a1' : '#be185d';
    c.beginPath();
    c.roundRect(middle - 56, y + 20, 112, 112, 28);
    c.fill();
    c.save();
    c.translate(middle, y + 76);
    glyph(c, station.visual);
    c.restore();

    // Title on up to two lines.
    const lines = [''];
    for (const word of station.title.split(' ')) {
      const last = lines.length - 1;
      if (lines[last] && `${lines[last]} ${word}`.length > 13) lines.push(word);
      else lines[last] = `${lines[last]} ${word}`.trim();
    }
    lines.forEach((l, n) => text(l, middle, y + 176 + n * 40, 37, '#f8fafc'));
    text(station.from.slice(0, 4), middle, y + 264, 30, '#bae6fd');
  });
}

/** White line icon in a box of about 70 x 70 around the origin, matching the station's 3D visual. */
function glyph(c: CanvasRenderingContext2D, visual: Visual) {
  c.strokeStyle = c.fillStyle = '#fff';
  c.lineWidth = 7;
  c.lineCap = c.lineJoin = 'round';
  const line = (...points: number[]) => {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
  };
  const dot = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  switch (visual) {
    case 'org-tree':
      line(-26, 24, 0, -24, 26, 24);
      dot(0, -24, 12);
      dot(-26, 24, 11);
      dot(26, 24, 11);
      break;
    case 'stream':
      line(-34, -26, 34, -26, 34, 26, -34, 26, -34, -26);
      line(-8, -12, 14, 0, -8, 12, -8, -12);
      break;
    case 'gauge':
      c.beginPath();
      c.arc(0, 10, 34, Math.PI, 0);
      c.stroke();
      line(0, 10, 18, -12);
      dot(0, 10, 7);
      break;
    case 'handheld':
      line(-36, -20, 36, -20, 36, 20, -36, 20, -36, -20);
      line(-16, -20, -16, 20);
      line(16, -20, 16, 20);
      dot(26, 0, 4);
      dot(-26, 0, 4);
      break;
    case 'stairs':
      line(-34, 28, -34, 10, -11, 10, -11, -8, 12, -8, 12, -26, 34, -26);
      break;
    case 'triangle':
      line(0, -30, 34, 26, -34, 26, 0, -30);
      break;
  }
}
