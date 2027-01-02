// A puppy playing with a ball between the bookshelf and the rug. All motion is a pure function of
// time (`playAt`), so it loops without drift, can be tested, and holds still at time 0.
import * as THREE from 'three';

/** Where the ball comes to rest: in front of the bookshelf, and on the rug. */
export const SHELF_SPOT = { x: -1.5, z: 1.6 };
export const RUG_SPOT = { x: 0.85, z: 0.45 };
export const BALL_RADIUS = 0.1;

const GROUND = 0.037; // top of the rug
const LEG = 4.6; // seconds for one throw, chase and celebration
const FLIGHT = 2; // seconds the ball keeps bouncing
const REACH = 0.62; // the puppy stops this far from the ball, nose almost touching
const SWERVE = 0.8; // the first bounce curves around the puppy by this much
/** Ball bounces: share of the flight time, share of the distance, height. */
const BOUNCES = [
  [0.4, 0.52, 0.95],
  [0.27, 0.24, 0.42],
  [0.2, 0.15, 0.17],
  [0.13, 0.09, 0.05],
] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => THREE.MathUtils.smoothstep(v, 0, 1);
/** 0 → 1 → 0 while `s` goes from `a` to `b`. */
const bump = (s: number, a: number, b: number) => Math.sin(Math.PI * clamp01((s - a) / (b - a)));

export interface PlayState {
  ball: { x: number; y: number; z: number; roll: number };
  puppy: {
    x: number;
    z: number;
    /** Height of the hop above the ground. */
    hop: number;
    heading: number;
    /** Nose-up (negative) or nose-down (positive) tilt. */
    pitch: number;
    /** Leg swing, front legs forward when positive. */
    stride: number;
    /** 0..1, chest down and tail up: "throw it again!". */
    bow: number;
  };
}

/** One leg throws the ball to the other spot; it flies past the puppy, which turns and hops after it. */
export function playAt(time: number): PlayState {
  const leg = Math.floor(time / LEG);
  const s = time - leg * LEG;
  const [from, to] = leg % 2 === 0 ? [SHELF_SPOT, RUG_SPOT] : [RUG_SPOT, SHELF_SPOT];
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const dir = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };

  let share = 0;
  let height = 0;
  let start = 0;
  for (const [duration, span, peak] of BOUNCES) {
    const u = clamp01((s / FLIGHT - start) / duration);
    share += u * span;
    height += 4 * peak * u * (1 - u);
    start += duration;
  }

  const swerve = SWERVE * bump(s, 0, FLIGHT * BOUNCES[0][0]);

  const run = smooth(clamp01((s - 0.6) / 2.15));
  const along = REACH + run * (length - 2 * REACH);
  const side = 0.25 * Math.sin(Math.PI * run) ** 2; // a slight curve instead of a straight line
  const sideSlope = (0.25 * Math.PI * Math.sin(2 * Math.PI * run)) / (length - 2 * REACH);
  const moving = Math.sin(Math.PI * run);
  const phase = run * 5 * Math.PI;
  const turn = smooth(clamp01((s - 0.1) / 0.45));
  const cheer = bump(s, 2.85, 3.3) + bump(s, 3.35, 3.8);

  return {
    ball: {
      x: from.x + dir.x * length * share - dir.z * swerve,
      y: GROUND + BALL_RADIUS + height,
      z: from.z + dir.z * length * share + dir.x * swerve,
      roll: (length * share) / BALL_RADIUS,
    },
    puppy: {
      x: from.x + dir.x * along + dir.z * side,
      z: from.z + dir.z * along - dir.x * side,
      hop: 0.2 * bump(s, 0.05, 0.6) + 0.16 * Math.abs(Math.sin(phase)) + 0.15 * cheer,
      heading: Math.atan2(dir.x, dir.z) + Math.atan(sideSlope) - Math.PI * (1 - turn),
      pitch: -0.28 * moving * Math.cos(phase % Math.PI) - 0.25 * cheer,
      stride: moving * Math.cos(phase % Math.PI) + 0.4 * cheer,
      bow: bump(s, 3.85, LEG),
    },
  };
}

export interface Puppy {
  object: THREE.Object3D;
  update(time: number): void;
}

export function buildPuppy(): Puppy {
  const object = new THREE.Group();
  const puppy = new THREE.Group();
  object.add(puppy);
  const paint = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const fur = paint('#e39a4f');
  const cream = paint('#fff3df');
  const dark = paint('#2b211c');
  const pink = paint('#f472b6');
  const sphere = new THREE.SphereGeometry(1, 20, 14);

  type Triple = [number, number, number];
  const blob = (parent: THREE.Object3D, material: THREE.Material, at: Triple, size: Triple) => {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(...at);
    mesh.scale.set(...size);
    parent.add(mesh);
    return mesh;
  };
  const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };

  // The puppy faces +Z. The torso tips around the hips for the play bow; hind legs stay planted.
  const torso = joint(puppy, 0, 0.26, -0.14);
  blob(torso, fur, [0, 0.02, 0.14], [0.17, 0.16, 0.28]);
  blob(torso, cream, [0, -0.02, 0.28], [0.13, 0.13, 0.14]);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 24), pink);
  collar.position.set(0, 0.11, 0.33);
  collar.rotation.x = 1;
  torso.add(collar);

  const head = joint(torso, 0, 0.24, 0.39);
  blob(head, fur, [0, 0, 0], [0.175, 0.16, 0.165]);
  blob(head, cream, [0, -0.05, 0.13], [0.085, 0.065, 0.1]);
  blob(head, cream, [0, 0.06, 0.125], [0.032, 0.09, 0.045]);
  blob(head, dark, [0, -0.015, 0.225], [0.032, 0.025, 0.022]);
  blob(head, pink, [0, -0.112, 0.17], [0.032, 0.014, 0.05]);
  const ear = new THREE.ConeGeometry(0.075, 0.18, 12).scale(1, 1, 0.5);
  const ears = [-1, 1].map((x) => {
    blob(head, dark, [x * 0.085, 0.03, 0.14], [0.024, 0.03, 0.018]);
    const mesh = new THREE.Mesh(ear, fur);
    mesh.position.set(x * 0.11, 0.17, -0.02);
    mesh.rotation.z = -x * 0.3;
    head.add(mesh);
    return mesh;
  });

  const tail = joint(torso, 0, 0.09, -0.1);
  blob(tail, fur, [0, 0.09, -0.06], [0.04, 0.12, 0.045]).rotation.x = -0.5;
  blob(tail, cream, [0, 0.19, -0.115], [0.04, 0.05, 0.04]);

  const leg = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const hip = joint(parent, x, y, z);
    blob(hip, fur, [0, -0.05, 0], [0.055, 0.1, 0.06]);
    blob(hip, cream, [0, -0.15, 0.015], [0.05, 0.045, 0.065]);
    return hip;
  };
  const hind = [leg(puppy, -0.1, 0.2, -0.13), leg(puppy, 0.1, 0.2, -0.13)];
  const front = [leg(torso, -0.095, -0.06, 0.29), leg(torso, 0.095, -0.06, 0.29)];

  const ball = new THREE.Group();
  blob(ball, paint('#ef4444'), [0, 0, 0], [BALL_RADIUS, BALL_RADIUS, BALL_RADIUS]);
  ball.add(new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS, 0.014, 8, 28), cream));
  object.add(ball);

  // The room's shadow map is rendered once, so moving things carry their own soft contact shadow.
  const contact = (radius: number) => {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#0b1020', transparent: true, depthWrite: false }),
    );
    mesh.position.y = GROUND + 0.004;
    object.add(mesh);
    return mesh;
  };
  const puppyShadow = contact(0.2);
  puppyShadow.scale.z = 1.5;
  const ballShadow = contact(BALL_RADIUS);

  return {
    object,
    update(time) {
      const { ball: b, puppy: p } = playAt(time);
      ball.position.set(b.x, b.y, b.z);
      // Roll around the axis across the direction of travel between the two spots.
      ball.rotation.set(0, Math.atan2(RUG_SPOT.x - SHELF_SPOT.x, RUG_SPOT.z - SHELF_SPOT.z), 0);
      ball.rotateX(b.roll);
      ballShadow.position.x = b.x;
      ballShadow.position.z = b.z;
      ballShadow.material.opacity = 0.4 / (1 + 3 * (b.y - GROUND - BALL_RADIUS));

      puppy.position.set(p.x, GROUND + p.hop, p.z);
      puppy.rotation.set(p.pitch, p.heading, 0, 'YXZ');
      puppyShadow.position.x = p.x;
      puppyShadow.position.z = p.z;
      puppyShadow.rotation.y = p.heading;
      puppyShadow.material.opacity = 0.4 / (1 + 3 * p.hop);

      torso.rotation.x = 0.32 * p.bow;
      head.rotation.x = -0.35 * p.bow - p.pitch * 0.6;
      head.rotation.z = 0.06 * Math.sin(time * 2.3);
      tail.rotation.z = (0.35 + 0.3 * p.bow) * Math.sin(time * 16);
      ears.forEach((e) => (e.rotation.x = -1.6 * p.hop));
      front.forEach((l) => (l.rotation.x = -0.9 * p.stride - 1.1 * p.bow));
      hind.forEach((l) => (l.rotation.x = 0.9 * p.stride));
    },
  };
}
