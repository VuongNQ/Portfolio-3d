// The whole 3D layer. Loaded lazily by main.ts after the content has rendered.
// Lifecycle follows the lab's defineDemo(): every listener takes the AbortSignal,
// every GPU resource is released in dispose(), and losing the WebGL context falls back to the static page.
import * as THREE from 'three';
import type { Station } from '../content/schema.ts';
import { damp, nearestStation, trackScroll } from '../scroll.ts';
import { createFrameBudget, TIERS, type Tier } from './quality.ts';
import { buildRail, buildThread, cameraPath, stationPositions } from './rail.ts';
import { buildRoom, roomView, SCREEN, screenFov } from './room.ts';
import { buildStation, type StationVisual } from './stations.ts';

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  hero: HTMLElement;
  sections: HTMLElement[];
  stations: Station[];
  tier: Tier;
  reducedMotion: boolean;
  /** Called when a project tile on the monitor is chosen. */
  onOpen: (station: number) => void;
  /** Called when the scene can no longer render (context lost); the page should show its static fallback. */
  onFail: () => void;
}

export function startScene(options: SceneOptions): () => void {
  const { canvas, hero, sections, stations, reducedMotion, onOpen, onFail } = options;
  const controller = new AbortController();
  const { signal } = controller;
  let tier = options.tier;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: TIERS[tier].antialias,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor('#0b1020');

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#0b1020', 9, 22);
  scene.add(new THREE.HemisphereLight('#e0f2fe', '#1e1b4b', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.position.set(4, 6, 5);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80);
  const positions = stationPositions(stations.length);
  const visuals: StationVisual[] = stations.map((s, i) => {
    const v = buildStation(s.visual, { particles: TIERS[tier].particles });
    v.object.position.copy(positions[i]);
    scene.add(v.object);
    return v;
  });
  scene.add(
    buildRail(
      positions,
      stations.map((s) => s.ai.level),
    ),
  );
  const threads = stations
    .flatMap((s, i) => stations.slice(i + 1).map((o, k) => [s, o, i, i + 1 + k] as const))
    .filter(([a, b]) => a.visual === 'org-tree' && b.visual === 'org-tree');
  threads.forEach(([, , i, j]) =>
    scene.add(
      buildThread(
        positions[i].clone().add(new THREE.Vector3(0, 1.6, 0)),
        positions[j].clone().add(new THREE.Vector3(0, 1.6, 0)),
      ),
    ),
  );

  // Opening scene. The timeline is drawn into `monitor` while the room is on screen.
  const monitor = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: TIERS[tier].antialias ? 4 : 0,
  });
  const room = buildRoom(monitor.texture, stations);
  const roomCamera = new THREE.PerspectiveCamera(20, 1, 0.1, 120);
  const monitorCamera = new THREE.PerspectiveCamera(45, SCREEN.width / SCREEN.height, 0.1, 80);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // the puppy, the only mover, has its own contact shadow

  const wide = window.matchMedia('(min-width: 900px)');
  const framing = () => (wide.matches ? cameraPath(positions, 2.2) : cameraPath(positions, 0, 1.6));
  let path = framing();
  wide.addEventListener(
    'change',
    () => {
      path = framing();
    },
    { signal },
  );

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[tier].maxPixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    roomCamera.aspect = camera.aspect;
    monitorCamera.fov = screenFov(camera.fov, camera.aspect);
    monitorCamera.updateProjectionMatrix();
    const rows = Math.min(renderer.domElement.height, TIERS[tier].screenHeight);
    monitor.setSize(Math.round(rows * monitorCamera.aspect), rows);
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  const scroll = trackScroll(hero, sections, signal);
  const budget = createFrameBudget();
  const lookAt = new THREE.Vector3();
  let progress = scroll.target;
  let intro = scroll.intro;
  let focusTarget = 0; // 1 = close-up of the monitor, where its tiles can be chosen
  let focus = 0;
  // Reduced motion: what is on screen, -1 for the room or a station index.
  const nearestStop = () =>
    scroll.intro < 0.5 ? -1 : nearestStation(scroll.target, stations.length);
  let shownStop = nearestStop();
  let shownBackdrop = '';
  let last = performance.now();
  let frame = 0;

  // The canvas sits behind the page, so pointer events are read from the document and ignored when
  // they belong to page content. Taps are told apart from scrolling by distance.
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const pick = (event: PointerEvent): number | null => {
    const target = event.target as Element;
    if (intro > 0.35 || document.documentElement.classList.contains('game-open')) return null;
    if (target.closest('a, button, .hero__panel, .station__card')) return null;
    pointer.set(
      (event.clientX / canvas.clientWidth) * 2 - 1,
      1 - (event.clientY / canvas.clientHeight) * 2,
    );
    ray.setFromCamera(pointer, roomCamera);
    return room.pick(ray);
  };
  const hover = (hit: number | null) => {
    document.documentElement.style.cursor =
      hit !== null && (focusTarget === 0 || hit >= 0) ? 'pointer' : '';
    room.highlight(focusTarget === 1 && hit !== null ? hit : -1);
  };
  const setFocus = (value: number) => {
    if (value === focusTarget) return;
    focusTarget = value;
    hover(null);
    if (reducedMotion) {
      focus = value;
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
    }
  };
  let pressed = { x: 0, y: 0 };
  document.addEventListener(
    'pointerdown',
    (event) => {
      pressed = { x: event.clientX, y: event.clientY };
    },
    { signal },
  );
  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'mouse') hover(pick(event));
    },
    { signal },
  );
  document.addEventListener(
    'pointerup',
    (event) => {
      if (event.button !== 0) return;
      if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 10) return;
      const hit = pick(event);
      if (hit === null) setFocus(0);
      else if (focusTarget === 0) setFocus(1);
      else if (hit >= 0) {
        room.highlight(hit);
        onOpen(hit);
      }
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') setFocus(0);
    },
    { signal },
  );

  const renderRoom = (time: number) => {
    const k = THREE.MathUtils.smoothstep(intro, 0, 1);
    const view = roomView(k, camera.aspect, wide.matches, THREE.MathUtils.smoothstep(focus, 0, 1));
    const { clientWidth: w, clientHeight: h } = canvas;
    roomCamera.fov = view.fov;
    roomCamera.setViewOffset(w, h, -view.shift.x * w, view.shift.y * h, w, h);
    roomCamera.position.copy(view.position);
    roomCamera.lookAt(view.target);
    room.update(time, THREE.MathUtils.smoothstep(k, 0.35, 0.8));

    monitorCamera.position.copy(camera.position);
    monitorCamera.quaternion.copy(camera.quaternion);
    renderer.setRenderTarget(monitor);
    renderer.render(scene, monitorCamera);
    renderer.setRenderTarget(null);
    renderer.render(room.scene, roomCamera);
  };

  const render = (now: number) => {
    frame = requestAnimationFrame(render);
    const dt = Math.min(0.1, (now - last) / 1000);
    const frameMs = now - last;
    last = now;

    if (reducedMotion) {
      // No flying: jump between the room and the stations with a short fade of the canvas.
      const next = nearestStop();
      if (next !== shownStop) {
        shownStop = next;
        canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
      }
      progress = Math.max(0, shownStop) / Math.max(1, stations.length - 1);
      intro = shownStop < 0 ? 0 : 1;
    } else {
      progress = damp(progress, scroll.target, 4, dt);
      intro = damp(intro, scroll.intro, 6, dt);
      if (Math.abs(intro - scroll.intro) < 0.001) intro = scroll.intro;
      focus = damp(focus, focusTarget, 5, dt);
    }

    camera.position.copy(path.position.getPoint(progress));
    camera.lookAt(path.target.getPoint(progress, lookAt));
    const time = reducedMotion ? 0 : now / 1000;
    const at = progress * (stations.length - 1);
    visuals.forEach((v, i) => v.update(time, Math.max(0, 1 - Math.abs(at - i))));
    const backdrop = Math.min(1, Math.max(intro * 5, focus)).toFixed(2);
    if (backdrop !== shownBackdrop) {
      shownBackdrop = backdrop;
      hero.style.setProperty('--intro', backdrop);
    }
    if (intro < 1) renderRoom(time);
    else {
      // Inside the timeline: the next visit to the room starts from the overview again.
      focus = focusTarget = 0;
      renderer.render(scene, camera);
    }

    if (tier === 'full' && budget.record(frameMs)) {
      tier = 'low';
      resize();
    }
  };

  const start = () => {
    renderer.shadowMap.needsUpdate = true;
    last = performance.now();
    budget.reset();
    frame = requestAnimationFrame(render);
  };
  const stop = () => cancelAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()), {
    signal,
  });
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault();
      stop();
      onFail();
    },
    { signal },
  );
  start();

  return () => {
    controller.abort();
    document.documentElement.style.cursor = '';
    stop();
    resizeObserver.disconnect();
    scroll.dispose();
    hero.style.removeProperty('--intro');
    const release = (object: THREE.Object3D) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(material) ? material : material ? [material] : []).forEach((m) => {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      });
      if (object instanceof THREE.InstancedMesh || object instanceof THREE.DirectionalLight)
        object.dispose();
    };
    scene.traverse(release);
    room.scene.traverse(release);
    monitor.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
