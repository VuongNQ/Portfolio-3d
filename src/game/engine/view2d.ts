// Draws a scene's drawables with Three.js: an orthographic camera looking straight down at flat
// meshes. Moving to 3D means tilting this camera and swapping meshes per drawable kind.
import * as THREE from 'three';
import type { Drawable, Scene } from './types.ts';

export interface View2D {
  render(scene: Scene): void;
  resize(): void;
  dispose(): void;
}

export function createView2D(canvas: HTMLCanvasElement): View2D {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const root = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 100);
  camera.position.z = 50;

  const plane = new THREE.PlaneGeometry(1, 1);
  const disc = new THREE.CircleGeometry(0.5, 32);
  const colorMaterials = new Map<string, THREE.MeshBasicMaterial>();
  const labelMaterials = new Map<string, THREE.MeshBasicMaterial>();
  const meshes = new Map<string, { mesh: THREE.Mesh; key: string }>();
  let world = { w: 1, h: 1 };

  const material = (color: string, opacity: number) => {
    const key = `${color}|${opacity}`;
    let m = colorMaterials.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        depthTest: false,
        depthWrite: false,
      });
      colorMaterials.set(key, m);
    }
    return m;
  };

  const label = (d: Drawable) => {
    const key = `${d.text}|${d.color}|${d.textColor}|${d.w.toFixed(2)}x${d.h.toFixed(2)}`;
    let m = labelMaterials.get(key);
    if (!m) {
      const px = 96;
      const c = document.createElement('canvas');
      c.width = Math.max(8, Math.round(d.w * px));
      c.height = Math.max(8, Math.round(d.h * px));
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      if (d.color !== 'transparent') {
        g.fillStyle = d.color;
        g.beginPath();
        g.roundRect(0, 0, c.width, c.height, Math.min(c.height, c.width) * 0.2);
        g.fill();
      }
      g.fillStyle = d.textColor ?? '#0f172a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      // Same type size for every label of a given height range, capped so big boxes keep normal text.
      let size = Math.min(c.height * 0.62, px * 0.42);
      g.font = `700 ${size}px system-ui, sans-serif`;
      while (g.measureText(d.text ?? '').width > c.width * 0.9 && size > 8) {
        size -= 2;
        g.font = `700 ${size}px system-ui, sans-serif`;
      }
      g.fillText(d.text ?? '', c.width / 2, c.height / 2 + size * 0.04);
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      m = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      labelMaterials.set(key, m);
    }
    return { m, key };
  };

  function resize() {
    const { clientWidth: cw, clientHeight: ch } = canvas;
    if (cw === 0 || ch === 0) return;
    renderer.setSize(cw, ch, false);
    // Fit the whole world, letterboxed with a small margin, below a strip kept free for the HUD.
    const margin = 0.4;
    const hudPx = Math.min(96, ch * 0.18);
    const ww = world.w + margin * 2;
    const wh = world.h + margin * 2;
    const aspect = cw / (ch - hudPx);
    const viewW = Math.max(ww, wh * aspect);
    const viewH = viewW / aspect;
    const unitsPerPx = viewH / (ch - hudPx);
    camera.left = world.w / 2 - viewW / 2;
    camera.right = world.w / 2 + viewW / 2;
    camera.bottom = world.h / 2 - viewH / 2;
    camera.top = camera.bottom + viewH + hudPx * unitsPerPx;
    camera.updateProjectionMatrix();
  }

  function render(scene: Scene) {
    if (scene.size.w !== world.w || scene.size.h !== world.h) {
      world = { ...scene.size };
      resize();
    }
    renderer.setClearColor(scene.background);
    const seen = new Set<string>();
    for (const d of scene.draw()) {
      seen.add(d.id);
      const opacity = d.opacity ?? 1;
      let mat: THREE.MeshBasicMaterial;
      let key: string;
      if (d.shape === 'label') {
        const l = label(d);
        mat = l.m;
        key = `label|${l.key}`;
        mat.opacity = opacity;
      } else {
        mat = material(d.color, opacity);
        key = `${d.shape}|${d.color}|${opacity}`;
      }
      let entry = meshes.get(d.id);
      const geometry = d.shape === 'circle' ? disc : plane;
      if (!entry) {
        entry = { mesh: new THREE.Mesh(geometry, mat), key };
        meshes.set(d.id, entry);
        root.add(entry.mesh);
      } else if (entry.key !== key) {
        entry.mesh.geometry = geometry;
        entry.mesh.material = mat;
        entry.key = key;
      }
      entry.mesh.position.set(d.x, d.y, 0);
      entry.mesh.scale.set(d.w, d.h, 1);
      entry.mesh.renderOrder = d.z ?? 0;
    }
    for (const [id, entry] of meshes) {
      if (seen.has(id)) continue;
      root.remove(entry.mesh);
      meshes.delete(id);
    }
    renderer.render(root, camera);
  }

  return {
    render,
    resize,
    dispose() {
      plane.dispose();
      disc.dispose();
      colorMaterials.forEach((m) => m.dispose());
      labelMaterials.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
      renderer.dispose();
    },
  };
}
