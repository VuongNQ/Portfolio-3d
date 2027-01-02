// The opening scene: a cutaway workspace seen from an isometric angle (two walls, no ceiling).
// The desk monitor shows a desktop with one tile per project, which fades into the live timeline
// scene as the camera gets close. Scrolling flies the camera into that screen until
// it fills the viewport, at which point stage.ts switches to rendering the timeline directly.
import * as THREE from 'three';
import type { Station } from '../content/schema.ts';
import { buildDesktop, tileAt } from './desktop.ts';
import { buildPuppy } from './puppy.ts';
import { WHITEBOARD_ASPECT, whiteboardTexture } from './whiteboard.ts';

/** Desk monitor panel: centre and size in room units. It faces +Z. */
export const SCREEN = {
  center: new THREE.Vector3(0.1, 1.78, -2.02),
  width: 1.76,
  height: 0.99,
};
const SCREEN_ASPECT = SCREEN.width / SCREEN.height;

const FOV_START = 20; // narrow lens from far away: close to isometric, with a little depth left
const FOV_END = 45;
const AZIMUTH = Math.PI / 4;
const ELEVATION = THREE.MathUtils.degToRad(32);
const ROOM_CENTER = new THREE.Vector3(0, 1.15, 0);
const ROOM_WIDTH = 7.6; // the 5 x 5 floor seen corner-on, plus a margin
const ROOM_HEIGHT = 7.2;

export interface RoomView {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  /** Shift of the picture as a fraction of the viewport: +x moves the room right, +y moves it up. */
  shift: { x: number; y: number };
}

/**
 * Camera for the room. k = 0 is the isometric overview, k = 1 faces the monitor so that its panel
 * exactly covers the viewport. `wide` leaves room for the intro text on the left; otherwise the
 * room sits in the upper part of the screen with the text below. `focus` (0..1) moves the starting
 * point from the overview to a readable close-up of the monitor, in the same part of the viewport.
 */
export function roomView(k: number, aspect: number, wide: boolean, focus = 0): RoomView {
  const { lerp, degToRad } = THREE.MathUtils;
  const overview = wide
    ? Math.max(ROOM_HEIGHT / 0.9, ROOM_WIDTH / (0.58 * aspect))
    : Math.max(ROOM_HEIGHT / 0.46, ROOM_WIDTH / aspect);
  const closeUp = wide
    ? Math.max(SCREEN.height / 0.75, SCREEN.width / (0.5 * aspect))
    : Math.max(SCREEN.height / 0.42, SCREEN.width / (0.94 * aspect));
  const startHeight = overview * (closeUp / overview) ** focus;
  const endHeight = Math.min(SCREEN.height, SCREEN.width / aspect);
  // Interpolate the visible height geometrically so the zoom feels even from start to end.
  const visible = startHeight * (endHeight / startHeight) ** k;
  const fov = lerp(FOV_START, FOV_END, k);
  const distance = visible / (2 * Math.tan(degToRad(fov) / 2));
  const azimuth = AZIMUTH * (1 - k) * (1 - focus);
  const elevation = ELEVATION * (1 - k) * (1 - focus);
  // The target closes in faster than the zoom, so the monitor is centred before it gets large.
  const target = ROOM_CENTER.clone().lerp(SCREEN.center, 1 - (1 - k) ** 3 * (1 - focus) ** 2);
  const position = new THREE.Vector3(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation),
  )
    .multiplyScalar(distance)
    .add(target);
  const shift = wide ? { x: 0.21 * (1 - k), y: 0 } : { x: 0, y: 0.26 * (1 - k) };
  return { position, target, fov, shift };
}

/**
 * Vertical field of view for drawing the timeline onto the monitor, such that the part of the panel
 * left visible at k = 1 is the same picture the full-screen camera (`fov`, `aspect`) would draw.
 */
export function screenFov(fov: number, aspect: number): number {
  const { degToRad, radToDeg } = THREE.MathUtils;
  const half = Math.tan(degToRad(fov) / 2) * Math.max(1, aspect / SCREEN_ASPECT);
  return radToDeg(2 * Math.atan(half));
}

type Box = [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
  turnY?: number,
];

/** Whiteboard drawing area on the left wall, between the corner and the bookshelf. */
const BOARD = { y: 2.12, z: -1.2, width: 2.2, height: 2.2 / WHITEBOARD_ASPECT };

const WALL = '#33436b';
const TRIM = '#e2e8f0';
const WOOD = '#b98152';
const DARK_WOOD = '#8a5a3a';
const METAL = '#1e293b';
const CONSOLE_TINT = new THREE.Color('#7dd3fc');

/** Every static box in the room; drawn as one instanced mesh. y is the centre of the box. */
function boxes(): Box[] {
  const list: Box[] = [
    // Shell: floor slab, planks and two walls with skirting.
    [0, -0.1, 0, 5.2, 0.2, 5.2, '#6b4630'],
    [-2.55, 1.45, 0, 0.1, 3.1, 5.2, WALL],
    [0, 1.45, -2.55, 5.2, 3.1, 0.1, WALL],
    [-2.47, 0.07, 0, 0.05, 0.14, 5, TRIM],
    [0, 0.07, -2.47, 5, 0.14, 0.05, TRIM],
    // Desk with a drawer unit and a PC tower.
    [0.1, 1.02, -1.95, 2.9, 0.08, 1, WOOD],
    [-1.28, 0.49, -1.95, 0.08, 0.98, 0.9, TRIM],
    [1.2, 0.49, -1.95, 0.6, 0.98, 0.85, TRIM],
    ...[0.2, 0.5, 0.8].map((y): Box => [1.2, y, -1.51, 0.26, 0.04, 0.04, METAL]),
    [-0.95, 0.34, -2, 0.3, 0.66, 0.65, METAL],
    // Monitor: bezel, stand, foot.
    [
      SCREEN.center.x,
      SCREEN.center.y,
      -2.08,
      SCREEN.width + 0.08,
      SCREEN.height + 0.08,
      0.1,
      METAL,
    ],
    [0.1, 1.2, -2.14, 0.12, 0.3, 0.06, METAL],
    [0.1, 1.07, -2.1, 0.6, 0.03, 0.3, METAL],
    // Keyboard and mouse on a mat.
    [0.15, 1.065, -1.64, 1.2, 0.012, 0.34, '#475569'],
    [0, 1.09, -1.64, 0.68, 0.04, 0.22, TRIM],
    [0.55, 1.09, -1.64, 0.09, 0.05, 0.14, TRIM],
    // Window on the back wall (glass is a separate glowing mesh).
    [1.8, 1.95, -2.48, 0.05, 1.2, 0.06, TRIM],
    [1.8, 1.95, -2.48, 1, 0.05, 0.06, TRIM],
    [1.8, 2.55, -2.48, 1.1, 0.08, 0.08, TRIM],
    [1.8, 1.35, -2.46, 1.16, 0.08, 0.16, TRIM],
    [1.28, 1.95, -2.48, 0.08, 1.2, 0.08, TRIM],
    [2.32, 1.95, -2.48, 0.08, 1.2, 0.08, TRIM],
    // Whiteboard on the left wall: frame, pen tray, markers and eraser.
    [-2.475, BOARD.y, BOARD.z, 0.05, BOARD.height + 0.1, BOARD.width + 0.1, '#cbd5e1'],
    [-2.4, BOARD.y - BOARD.height / 2 - 0.06, BOARD.z, 0.16, 0.03, BOARD.width * 0.7, '#94a3b8'],
    ...['#dc2626', '#1e3a8a', '#15803d'].map((color, i): Box => [
      -2.38,
      BOARD.y - BOARD.height / 2 - 0.03,
      BOARD.z - 0.4 + i * 0.24,
      0.04,
      0.035,
      0.17,
      color,
    ]),
    [-2.38, BOARD.y - BOARD.height / 2 - 0.015, BOARD.z + 0.55, 0.08, 0.06, 0.22, METAL],
    // Bookshelf on the left wall.
    [-2.25, 1.1, 0.42, 0.45, 2.2, 0.06, DARK_WOOD],
    [-2.25, 1.1, 1.98, 0.45, 2.2, 0.06, DARK_WOOD],
    [-2.47, 1.1, 1.2, 0.03, 2.2, 1.56, DARK_WOOD],
    ...[0.06, 0.74, 1.42, 2.17].map((y): Box => [-2.25, y, 1.2, 0.45, 0.06, 1.56, DARK_WOOD]),
    // Side table.
    [1.75, 0.47, 0.95, 0.8, 0.06, 0.8, WOOD],
    ...[-1, 1].flatMap((x) =>
      [-1, 1].map((z): Box => [1.75 + x * 0.32, 0.22, 0.95 + z * 0.32, 0.06, 0.44, 0.06, WOOD]),
    ),
    // Handheld console, as in the save-sync station.
    [1.75, 0.53, 1, 0.56, 0.05, 0.25, METAL, 0.5],
    // Chair seat, back and post.
    [0.75, 0.56, -0.55, 0.62, 0.12, 0.6, '#4f6bb0', 0.55],
    [0.9, 0.98, -0.3, 0.58, 0.66, 0.1, '#4f6bb0', 0.55],
    [0.75, 0.3, -0.55, 0.08, 0.44, 0.08, METAL],
    [0.75, 0.07, -0.55, 0.62, 0.05, 0.08, METAL, 0.5],
    [0.75, 0.07, -0.55, 0.62, 0.05, 0.08, METAL, 0.5 + Math.PI / 2],
  ];
  // Floor planks.
  for (let i = 0; i < 10; i++) {
    const shade = ['#a87350', '#b07a55', '#a06c4a'][(i * 7) % 3];
    list.push([-2.25 + i * 0.5, 0.005, 0, 0.485, 0.012, 5, shade]);
  }
  // Books on two shelves. The sizes come from a fixed pattern, so every visit looks the same.
  const spines = ['#7dd3fc', '#f472b6', '#fde68a', '#a5b4fc', '#4ade80', '#f8fafc', '#fb923c'];
  [0.77, 1.45].forEach((shelf, row) => {
    for (let i = 0; i < 11; i++) {
      const h = 0.34 + ((i * 5 + row * 3) % 4) * 0.05;
      list.push([-2.22, shelf + h / 2, 0.53 + i * 0.085, 0.3, h, 0.07, spines[(i * 3 + row) % 7]]);
    }
  });
  // Storage bins on the bottom shelf.
  list.push([-2.22, 0.3, 0.82, 0.36, 0.42, 0.62, '#4f6bb0']);
  list.push([-2.22, 0.3, 1.57, 0.36, 0.42, 0.62, '#b0567f']);
  return list;
}

function boxMesh(list: Box[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    list.length,
  );
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  list.forEach(([x, y, z, w, h, d, color, turnY = 0], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.y = turnY;
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, tint.set(color));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export interface Room {
  scene: THREE.Scene;
  /** `live` (0..1) fades the monitor from the project desktop to the live timeline. */
  update(time: number, live: number): void;
  /** What a ray hits on the monitor: a station index, -1 for the rest of the screen, null for a miss. */
  pick(ray: THREE.Raycaster): number | null;
  highlight(index: number): void;
}

/** Builds the room. `screen` is the live timeline picture for the desk monitor. */
export function buildRoom(screen: THREE.Texture, stations: readonly Station[]): Room {
  const scene = new THREE.Scene();
  const add = (
    geometry: THREE.BufferGeometry,
    color: string,
    position: [number, number, number],
    extra: THREE.MeshStandardMaterialParameters = {},
  ) => {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra }),
    );
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const glow = (w: number, h: number, color: string, position: [number, number, number]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color }),
    );
    mesh.position.set(...position);
    scene.add(mesh);
    return mesh;
  };

  scene.add(boxMesh(boxes()));

  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
    new THREE.MeshBasicMaterial({ map: screen }),
  );
  panel.position.copy(SCREEN.center);
  scene.add(panel);
  const desktop = buildDesktop(stations);
  const cover = new THREE.Mesh(
    panel.geometry,
    new THREE.MeshBasicMaterial({ map: desktop.texture, transparent: true }),
  );
  cover.position.copy(SCREEN.center);
  cover.position.z += 0.004;
  scene.add(cover);

  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD.width, BOARD.height),
    new THREE.MeshStandardMaterial({ map: whiteboardTexture(), roughness: 0.4 }),
  );
  board.position.set(-2.445, BOARD.y, BOARD.z);
  board.rotation.y = Math.PI / 2;
  board.receiveShadow = true;
  scene.add(board);

  // Night sky behind the window, with a moon.
  glow(1, 1.2, '#1d3a73', [1.8, 1.95, -2.495]);
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 24),
    new THREE.MeshBasicMaterial({ color: '#fef3c7' }),
  );
  moon.position.set(2.06, 2.26, -2.49);
  scene.add(moon);

  const handheld = glow(0.3, 0.19, '#7dd3fc', [1.75, 0.557, 1]);
  handheld.rotation.set(-Math.PI / 2, 0, 0.5);

  // Rug, desk lamp, mug, plant.
  add(new THREE.CylinderGeometry(1.25, 1.25, 0.02, 48), '#5b5fa8', [0.3, 0.02, 0.55]);
  add(new THREE.CylinderGeometry(1.05, 1.05, 0.02, 48), '#7f86cf', [0.3, 0.026, 0.55]);
  add(new THREE.CylinderGeometry(0.11, 0.13, 0.03, 20), METAL, [1.3, 1.075, -2.1]);
  add(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 8), METAL, [1.3, 1.32, -2.1]);
  add(new THREE.CylinderGeometry(0.1, 0.19, 0.22, 20), '#fde68a', [1.3, 1.62, -2.1], {
    emissive: '#f59e0b',
    emissiveIntensity: 0.7,
  }).castShadow = false;
  add(new THREE.CylinderGeometry(0.055, 0.05, 0.13, 16), '#f472b6', [-0.85, 1.125, -1.7]);
  add(new THREE.CylinderGeometry(0.24, 0.17, 0.4, 20), '#e2e8f0', [2.05, 0.2, -2]);
  const leaf = new THREE.SphereGeometry(0.16, 10, 8).scale(0.45, 2, 0.2).translate(0, 0.3, 0);
  for (let i = 0; i < 9; i++) {
    const blade = add(leaf, i % 2 ? '#3f9d63' : '#57b87b', [2.05, 0.38, -2]);
    blade.rotation.set(0.25 + (i % 3) * 0.24, (i / 9) * Math.PI * 2, 0, 'YXZ');
  }

  const puppy = buildPuppy();
  scene.add(puppy.object);

  // The icosahedron from the lab station, on top of the shelf.
  const gem = add(new THREE.IcosahedronGeometry(0.22, 0), '#7dd3fc', [-2.22, 2.5, 1.2], {
    flatShading: true,
    roughness: 0.3,
  });
  gem.castShadow = false; // it spins, and the shadow map is rendered only once

  scene.add(new THREE.HemisphereLight('#dbeafe', '#4c3a5e', 1.5));
  const key = new THREE.DirectionalLight('#fff1dc', 2.2);
  key.position.set(3.5, 6, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.03;
  const frustum = key.shadow.camera;
  frustum.left = frustum.bottom = -4.2;
  frustum.right = frustum.top = 4.2;
  frustum.near = 1;
  frustum.far = 14;
  const lamp = new THREE.PointLight('#ffb454', 3, 3.5);
  lamp.position.set(1.3, 1.5, -1.85);
  const monitor = new THREE.PointLight('#7dd3fc', 2, 3);
  monitor.position.set(0.1, 1.7, -1.5);
  scene.add(key, lamp, monitor);

  return {
    scene,
    pick(ray) {
      const uv = ray.intersectObject(panel)[0]?.uv;
      return uv ? tileAt(uv.x, uv.y, stations.length) : null;
    },
    highlight: desktop.highlight,
    update(time, live) {
      cover.material.opacity = 1 - live;
      cover.visible = live < 1;
      puppy.update(time);
      gem.rotation.set(time * 0.3, time * 0.5, 0);
      handheld.material.color.setScalar(0.85 + 0.15 * Math.sin(time * 2)).multiply(CONSOLE_TINT);
    },
  };
}
