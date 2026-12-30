import * as THREE from 'three';
import { capsule, ellipsoid, meshFromSdf, smax, smin } from './sdf.js';
import { noise, texture } from './textures.js';

const FAWN = new THREE.Color('#c4915c');
const FAWN_DARK = new THREE.Color('#94633a');
const FAWN_LIGHT = new THREE.Color('#e3c094');
const WHITE = new THREE.Color('#f1e8da');
const MASK = new THREE.Color('#2b211d');

const step = THREE.MathUtils.smoothstep;
const grain = (x, y, z) => {
  const s = Math.sin(x * 913.1 + y * 717.7 + z * 519.3) * 43758.5453;
  return s - Math.floor(s);
};

// The dog faces +z and lies on y = 0. Units are metres.

function bodySdf(px, y, z) {
  const x = Math.abs(px);
  let d = ellipsoid(px, y, z, 0, 0.112, -0.12, 0.118, 0.108, 0.2);
  d = smin(d, ellipsoid(px, y, z, 0, 0.125, 0.05, 0.108, 0.112, 0.1), 0.06);
  d = smin(d, ellipsoid(px, y, z, 0, 0.1, -0.25, 0.118, 0.1, 0.1), 0.05);
  d = smin(d, capsule(px, y, z, 0, 0.15, 0.06, 0, 0.175, 0.15, 0.078), 0.06);
  d = smin(d, ellipsoid(x, y, z, 0.108, 0.078, -0.2, 0.062, 0.078, 0.1), 0.03);
  d = smin(d, ellipsoid(x, y, z, 0.093, 0.092, 0.05, 0.05, 0.078, 0.068), 0.035);
  d = smin(d, capsule(x, y, z, 0.155, 0.024, -0.16, 0.165, 0.022, -0.05, 0.024), 0.03);
  d = smin(d, capsule(x, y, z, 0.108, 0.036, 0.05, 0.098, 0.03, 0.22, 0.029), 0.03);
  d = smin(d, ellipsoid(px, y, z, 0, 0.09, -0.355, 0.024, 0.022, 0.022), 0.03);
  for (let i = 0; i < 4; i++) {
    const tx = 0.098 + (i - 1.5) * 0.017;
    const forward = i === 1 || i === 2 ? 0.262 : 0.254;
    d = smin(d, ellipsoid(x, y, z, tx, 0.023, forward, 0.0115, 0.019, 0.022), 0.006);
  }
  return d;
}

function bodyColor(c, x, y, z) {
  c.copy(FAWN);
  c.lerp(FAWN_DARK, step(y, 0.16, 0.23) * 0.55 * (1 - step(Math.abs(x), 0.02, 0.09)));
  c.lerp(FAWN_LIGHT, (1 - step(y, 0.02, 0.09)) * 0.6);
  const chest = step(z, 0.09, 0.15) * (1 - step(Math.abs(x) + (y - 0.1) * 0.15, 0.045, 0.075));
  c.lerp(WHITE, chest);
  c.lerp(WHITE, step(z, 0.205, 0.24) * (1 - step(y, 0.05, 0.08)) * 0.85);
  c.multiplyScalar(0.9 + grain(x, y, z) * 0.2);
}

function headSdf(px, y, z) {
  const x = Math.abs(px);
  let d = ellipsoid(px, y, z, 0, 0.004, 0, 0.1, 0.08, 0.084);
  d = smin(d, ellipsoid(x, y, z, 0.06, -0.034, 0.018, 0.05, 0.05, 0.056), 0.03);
  d = smin(d, ellipsoid(x, y, z, 0.042, 0.034, 0.055, 0.034, 0.022, 0.024), 0.022);
  // Folds above the nose.
  d = smin(d, ellipsoid(px, y, z, 0, 0.006, 0.083, 0.036, 0.011, 0.016), 0.01);
  // Flews: two pads that hang either side of the mouth.
  d = smin(d, ellipsoid(x, y, z, 0.029, -0.04, 0.08, 0.036, 0.031, 0.034), 0.014);
  d = smin(d, ellipsoid(x, y, z, 0.045, -0.06, 0.066, 0.028, 0.031, 0.032), 0.018);
  d = smin(d, ellipsoid(px, y, z, 0, -0.077, 0.07, 0.034, 0.018, 0.031), 0.008);
  d = smax(d, -ellipsoid(x, y, z, 0.055, 0.001, 0.09, 0.021, 0.018, 0.016), 0.014);
  return d;
}

function headColor(c, x, y, z) {
  const ax = Math.abs(x);
  c.copy(FAWN);
  c.lerp(FAWN_LIGHT, step(y, 0.02, 0.06) * (1 - step(ax, 0.008, 0.03)) * step(z, 0.02, 0.06) * 0.7);
  const muzzle = Math.hypot(ax * 0.9, (y + 0.047) * 1.15, z - 0.1);
  c.lerp(MASK, (1 - step(muzzle, 0.045, 0.082)) * 0.94);
  const eye = Math.hypot(ax - 0.055, y - 0.001, z - 0.082);
  c.lerp(MASK, (1 - step(eye, 0.016, 0.027)) * 0.6);
  c.multiplyScalar(0.9 + grain(x, y, z) * 0.2);
}

/** A cupped bat ear: wide base, rounded tip, open to the front. */
function earGeometry(back) {
  const U = 18;
  const V = 20;
  const positions = [];
  const colors = [];
  const index = [];
  const c = new THREE.Color();
  const pink = new THREE.Color('#b9806c');
  for (let j = 0; j <= V; j++) {
    const v = j / V;
    const w = 0.04 * (v < 0.25 ? 0.86 + 0.56 * v : Math.sqrt(Math.max(0, 1 - ((v - 0.25) / 0.75) ** 2)));
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * 2 - 1;
      const cup = Math.cos((u * Math.PI) / 2);
      const thickness = back ? 0.009 * (1 - u * u) : 0;
      positions.push(w * u, 0.122 * v, -0.026 * (1 - v * 0.45) * cup - thickness);
      if (back) c.copy(FAWN).lerp(FAWN_DARK, 0.35 + v * 0.3);
      else c.copy(pink).lerp(FAWN_DARK, step(Math.abs(u), 0.6, 1) * 0.8).lerp(MASK, (1 - v) * 0.35);
      colors.push(c.r, c.g, c.b);
    }
  }
  const row = U + 1;
  for (let j = 0; j < V; j++)
    for (let i = 0; i < U; i++) {
      const a = j * row + i;
      if (back) index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      else index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function buildBed() {
  const bed = new THREE.Group();
  const weave = texture(noise(256, 5), { repeat: [14, 4], color: false });
  const outer = new THREE.MeshStandardMaterial({
    color: '#4b5f70', roughness: 1, bumpMap: weave, bumpScale: 1.5,
  });
  const inner = new THREE.MeshStandardMaterial({
    color: '#d8c7a9', roughness: 1, bumpMap: weave, bumpScale: 2,
  });

  // Bolster, dipped at the front where the dog climbs in.
  const ring = new THREE.TorusGeometry(0.43, 0.1, 24, 96);
  ring.rotateX(Math.PI / 2);
  const p = ring.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const front = step(z / Math.hypot(x, z), 0.35, 0.95);
    const pucker = 1 + Math.sin(Math.atan2(z, x) * 22) * 0.012;
    p.setXYZ(i, x * 1.08 * pucker, (p.getY(i) + 0.1) * (1.05 - front * 0.5), z * 0.94 * pucker);
  }
  ring.computeVertexNormals();
  const bolster = new THREE.Mesh(ring, outer);

  const pad = new THREE.SphereGeometry(0.42, 48, 16);
  pad.scale(1.08, 0.13, 0.94);
  const cushion = new THREE.Mesh(pad, inner);
  cushion.position.y = 0.03;

  for (const m of [bolster, cushion]) {
    m.castShadow = m.receiveShadow = true;
    bed.add(m);
  }
  return bed;
}

function add(parent, geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

let headGeometry;

/** The bulldog's head, with eyelids and ears to pose. The tree ornament uses it too. */
export function buildHead(coat) {
  const head = new THREE.Group();
  headGeometry ??= meshFromSdf(headSdf, [-0.13, -0.12, -0.1], [0.13, 0.1, 0.13], 0.0036, headColor);
  add(head, headGeometry, coat);

  const wet = new THREE.MeshPhysicalMaterial({ color: '#15100f', roughness: 0.35, clearcoat: 0.6 });
  const nose = add(head, new THREE.SphereGeometry(1, 24, 16), wet);
  nose.scale.set(0.0225, 0.0145, 0.012);
  nose.position.set(0, -0.016, 0.108);
  for (const s of [-1, 1]) {
    const nostril = add(head, new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#050303' }));
    nostril.scale.set(0.005, 0.0036, 0.004);
    nostril.position.set(s * 0.0095, -0.018, 0.1175);
  }

  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: '#2a1409', roughness: 0.08, clearcoat: 1,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  });
  const glint = new THREE.MeshBasicMaterial({ color: '#ffe9cf', depthTest: true });
  const lidMat = new THREE.MeshLambertMaterial({ color: '#6b4a30', envMapIntensity: 0, side: THREE.DoubleSide });
  const lids = [];
  const sparks = [];
  const ears = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.054, 0.001, 0.0665);
    eye.rotation.y = s * 0.28;
    head.add(eye);
    add(eye, new THREE.SphereGeometry(0.019, 24, 16), eyeMat);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 10, 8), glint);
    spark.position.set(-s * 0.004, 0.0045, 0.0155);
    eye.add(spark);
    sparks.push(spark);
    const lid = add(eye, new THREE.SphereGeometry(0.0235, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
    lid.renderOrder = 1;
    lids.push(lid);

    const ear = new THREE.Group();
    ear.position.set(s * 0.064, 0.05, -0.004);
    head.add(ear);
    add(ear, earGeometry(false), coat);
    add(ear, earGeometry(true), coat);
    ears.push(ear);
  }
  return { head, lids, sparks, ears };
}

export function createDog() {
  const root = new THREE.Group();
  const bed = buildBed();
  bed.scale.set(0.92, 1, 0.92);
  root.add(bed);

  const dog = new THREE.Group();
  dog.position.set(0.02, 0.075, 0.03);
  dog.rotation.y = 0.42;
  dog.scale.setScalar(1.12);
  root.add(dog);

  const coat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.82, sheen: 0.5, sheenRoughness: 0.5, sheenColor: '#ffcf9a',
  });
  const body = add(dog, meshFromSdf(bodySdf, [-0.21, -0.02, -0.4], [0.21, 0.28, 0.3], 0.0055, bodyColor), coat);
  const { head, lids, sparks, ears } = buildHead(coat);
  dog.add(head);

  const damp = THREE.MathUtils.damp;
  let alert = 0;
  let blink = 0;
  let nextBlink = 2;
  let twitch = 0;
  let nextTwitch = 4;
  let twitchEar = 0;

  /** `attention` is true while the visitor is pointing at the dog. */
  function update(time, dt, attention) {
    alert = damp(alert, attention ? 1 : 0, attention ? 5 : 1.6, dt);

    const breath = Math.sin(time * (1.7 + alert * 0.5));
    body.scale.set(1 + breath * 0.011, 1 + breath * 0.016, 1);

    if (time > nextBlink) {
      blink = 1;
      nextBlink = time + 2.5 + Math.random() * 4;
    }
    blink = Math.max(0, blink - dt * (2 + alert * 3));
    const closed = Math.sin(Math.min(1, blink) * Math.PI);
    const resting = 0.3 + Math.sin(time * 0.35) * 0.3;
    const lid = THREE.MathUtils.lerp(resting, -0.65, alert);
    const pose = THREE.MathUtils.lerp(lid, 1.35, closed);
    for (const l of lids) l.rotation.x = pose;
    // The highlight lives on the eyeball; hide it once the lid covers that spot.
    const shown = pose < 0.05;
    for (const spark of sparks) spark.visible = shown;

    if (time > nextTwitch) {
      twitch = 1;
      twitchEar = Math.random() < 0.5 ? 0 : 1;
      nextTwitch = time + 4 + Math.random() * 6;
    }
    twitch = Math.max(0, twitch - dt * 2.2);
    ears.forEach((ear, i) => {
      const s = i ? 1 : -1;
      const flick = i === twitchEar ? Math.sin(twitch * 18) * twitch * 0.16 : 0;
      ear.rotation.set(-0.12 + alert * 0.1, s * 0.3, -s * (0.3 - alert * 0.12) + flick);
    });

    head.position.set(0, 0.172 + alert * 0.056 + breath * 0.0022, 0.222 - alert * 0.012);
    head.rotation.set(0.1 - alert * 0.24, -0.2 - alert * 0.16, alert * (0.13 + Math.sin(time * 0.9) * 0.05));
  }
  update(0, 0.016, false);

  return { root, update };
}
