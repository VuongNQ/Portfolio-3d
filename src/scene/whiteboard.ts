// Marker drawing for the whiteboard, painted once into a 2D canvas: how this page gets on screen.
import * as THREE from 'three';

const W = 1024;
const H = 560;
const INK = '#1e3a8a';
const RED = '#dc2626';
const GREEN = '#15803d';

export const WHITEBOARD_ASPECT = W / H;

export function whiteboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (c) draw(c);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function draw(c: CanvasRenderingContext2D) {
  const line = (color: string, width: number, points: number[][]) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.stroke();
  };
  const text = (value: string, x: number, y: number, size: number, color: string) => {
    c.font = `700 ${size}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`;
    c.fillStyle = color;
    c.fillText(value, x, y);
  };
  const arrow = (x1: number, y: number, x2: number) => {
    line(INK, 7, [[x1, y], [x2, y + 2]]); // prettier-ignore
    line(INK, 7, [[x2 - 18, y - 14], [x2, y + 2], [x2 - 18, y + 16]]); // prettier-ignore
  };

  c.fillStyle = '#f8fafc';
  c.fillRect(0, 0, W, H);
  c.lineCap = c.lineJoin = 'round';

  // Title and the render pipeline: triangle → cube → screen.
  text('Idea → 3D web', 48, 88, 62, INK);
  line(RED, 7, [[48, 112], [250, 106], [470, 114]]); // prettier-ignore
  line(RED, 9, [[70, 290], [135, 170], [200, 290], [70, 290]]); // prettier-ignore
  arrow(230, 235, 310);
  line(INK, 8, [[345, 205], [405, 175], [465, 205], [465, 270], [405, 300], [345, 270], [345, 205], [405, 235], [465, 205]]); // prettier-ignore
  line(INK, 8, [[405, 235], [405, 300]]); // prettier-ignore
  arrow(495, 235, 575);
  line(GREEN, 9, [[610, 175], [770, 175], [770, 275], [610, 275], [610, 175]]); // prettier-ignore
  line(GREEN, 9, [[690, 275], [690, 300], [645, 300], [735, 300]]); // prettier-ignore

  // Checklist.
  ['scene', 'camera', 'light', 'play!'].forEach((item, i) => {
    const y = 375 + i * 48;
    line(INK, 5, [[60, y - 26], [88, y - 26], [88, y + 2], [60, y + 2], [60, y - 26]]); // prettier-ignore
    if (i < 3) line(GREEN, 7, [[64, y - 14], [74, y - 2], [98, y - 34]]); // prettier-ignore
    text(item, 112, y, 40, INK);
  });

  // Frame-time graph settling under its budget.
  line(INK, 7, [[370, 345], [370, 515], [690, 515]]); // prettier-ignore
  c.setLineDash([16, 14]);
  line(GREEN, 5, [[370, 450], [690, 450]]); // prettier-ignore
  c.setLineDash([]);
  line(RED, 8, [[380, 365], [420, 400], [450, 378], [490, 440], [530, 425], [570, 478], [620, 470], [680, 488]]); // prettier-ignore
  text('60 fps', 560, 415, 40, GREEN);

  // Sticky notes.
  const note = (x: number, y: number, tilt: number, color: string, value: string) => {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.fillStyle = color;
    c.fillRect(-70, -65, 140, 130);
    text(value, -52, 14, 40, '#334155');
    c.restore();
  };
  note(905, 110, 0.07, '#fde047', 'build');
  note(880, 280, -0.06, '#f9a8d4', 'learn');
  note(915, 445, 0.05, '#7dd3fc', 'ship');
}
