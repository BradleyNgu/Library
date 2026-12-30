import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { brick, globe, noise, painting, rng, rug, texture, wood } from './textures.js';

const BACK = -3; // z of the wall with the fireplace
const LEFT = -3.9;
const RIGHT = 3.2;
const FRONT = 3;
const HEIGHT = 2.85;

const FIRE_X = -0.6;

export const SHELF = {
  x: 1.55,
  width: 1.4,
  height: 2.16,
  depth: 0.34,
  board: 0.032,
  back: BACK + 0.05, // clears the wall panelling
  levels: [0.1, 0.5, 0.9, 1.3, 1.7],
};
SHELF.front = SHELF.back + SHELF.depth;
SHELF.inner = SHELF.width - SHELF.board * 2;

/** Box whose texture keeps its real-world size. With `grain`, u follows the longest side. */
export function box(w, h, d, grain = true) {
  const g = new THREE.BoxGeometry(w, h, d);
  const size = [w, h, d];
  const { position: p, normal: n, uv } = g.attributes;
  const seed = (w * 7.3 + h * 3.1 + d * 5.7) % 1;
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    const axis = Math.abs(n.getX(i)) > 0.5 ? 0 : Math.abs(n.getY(i)) > 0.5 ? 1 : 2;
    let [a, b] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
    if (grain && size[b] > size[a]) [a, b] = [b, a];
    uv.setXY(i, v[a] + (grain ? seed : 0), v[b] + (grain ? seed * 1.7 : 0));
  }
  return g;
}

export function createRoom(scene) {
  const updates = [];

  const put = (geometry, material, x, y, z, parent = scene, shadow = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const std = (o) => new THREE.MeshStandardMaterial(o);

  const walnut = std({ map: texture(wood({ base: [104, 64, 40], seed: 3 }), { repeat: [1, 1] }), roughness: 0.55 });
  const oakBeam = std({ map: texture(wood({ base: [96, 62, 38], seed: 8, contrast: 1.6 }), { repeat: [1, 1] }), roughness: 0.75 });
  const floorMat = std({ map: texture(wood({ base: [122, 78, 48], planks: 7, seed: 5, size: 2048 }), { repeat: [1, 1] }), roughness: 0.5 });
  const plaster = std({ color: '#3d5148', roughness: 0.95, bumpMap: texture(noise(256, 2), { repeat: [3, 3], color: false }), bumpScale: 0.25 });
  const trim = std({ color: '#31433b', roughness: 0.7 });
  const brass = std({ color: '#b98c46', roughness: 0.32, metalness: 0.9 });
  const iron = std({ color: '#191614', roughness: 0.6, metalness: 0.5 });
  const linen = std({ color: '#cbb894', roughness: 1 });

  // ---- Shell ----------------------------------------------------------------
  const W = RIGHT - LEFT;
  const D = FRONT - BACK;
  const cx = (LEFT + RIGHT) / 2;
  const cz = (BACK + FRONT) / 2;
  put(box(W, 0.1, D), floorMat, cx, -0.05, cz, scene, false);
  put(box(W, 0.1, D, false), std({ color: '#7d7566', roughness: 1 }), cx, HEIGHT + 0.05, cz, scene, false);
  put(box(W, HEIGHT, 0.1, false), plaster, cx, HEIGHT / 2, BACK - 0.05, scene, false);
  put(box(0.1, HEIGHT, D, false), plaster, LEFT - 0.05, HEIGHT / 2, cz, scene, false);
  put(box(0.1, HEIGHT, D, false), plaster, RIGHT + 0.05, HEIGHT / 2, cz, scene, false);

  // Panelling, baseboard and cornice.
  const RAIL = 0.92;
  const runs = [
    { len: W, x: cx, z: BACK, rot: 0 },
    { len: D, x: LEFT, z: cz, rot: Math.PI / 2 },
    { len: D, x: RIGHT, z: cz, rot: -Math.PI / 2 },
  ];
  for (const { len, x, z, rot } of runs) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    scene.add(g);
    put(box(len, RAIL, 0.012, false), trim, 0, RAIL / 2, 0.006, g, false);
    put(box(len, 0.15, 0.026, false), trim, 0, 0.075, 0.013, g, false);
    put(box(len, 0.045, 0.045, false), trim, 0, RAIL, 0.022, g, false);
    put(box(len, 0.09, 0.07, false), trim, 0, HEIGHT - 0.045, 0.035, g, false);
    const count = Math.round(len / 0.72);
    const pw = len / count;
    for (let i = 0; i < count; i++) {
      const px = -len / 2 + pw * (i + 0.5);
      const iw = pw - 0.2;
      for (const y of [0.24, RAIL - 0.12]) put(box(iw, 0.022, 0.012, false), trim, px, y, 0.014, g, false);
      for (const s of [-1, 1]) put(box(0.022, RAIL - 0.338, 0.012, false), trim, px + (s * iw) / 2, (RAIL + 0.12) / 2, 0.014, g, false);
    }
  }

  const rugMesh = put(new THREE.PlaneGeometry(3.5, 2.3), std({
    map: texture(rug()), roughness: 1, bumpMap: texture(noise(256, 6), { repeat: [16, 10], color: false }), bumpScale: 1.2,
  }), -0.25, 0.008, -0.75, scene, false);
  rugMesh.rotation.x = -Math.PI / 2;

  // ---- Fireplace ------------------------------------------------------------
  const fp = new THREE.Group();
  fp.position.set(FIRE_X, 0, BACK);
  scene.add(fp);
  const { map, bump } = brick();
  const brickMat = std({
    map: texture(map, { repeat: [1, 1] }), bumpMap: texture(bump, { repeat: [1, 1], color: false }), bumpScale: 4, roughness: 0.92,
  });
  const soot = std({ map: brickMat.map, bumpMap: brickMat.bumpMap, bumpScale: 4, color: '#5b4a42', roughness: 1 });
  const stone = std({ color: '#6d675e', roughness: 0.85, bumpMap: texture(noise(256, 7), { repeat: [2, 2], color: false }), bumpScale: 0.8 });

  const FW = 1.86, FD = 0.46, OPEN = 0.96, FLOOR = 0.1, TOP = 0.92, MANTEL = 1.28;
  const side = (FW - OPEN) / 2;
  for (const s of [-1, 1]) put(box(side, MANTEL, FD, false), brickMat, s * (OPEN + side) / 2, MANTEL / 2, FD / 2, fp);
  put(box(OPEN, MANTEL - TOP, FD, false), brickMat, 0, (MANTEL + TOP) / 2, FD / 2, fp);
  // A row of upright bricks over the opening.
  const lintel = box(OPEN + 0.24, 0.17, 0.03, false);
  const luv = lintel.attributes.uv;
  for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getY(i), luv.getX(i));
  put(lintel, brickMat, 0, TOP + 0.075, FD + 0.008, fp);
  put(box(OPEN, 0.02, FD, false), iron, 0, TOP - 0.01, FD / 2 + 0.005, fp);
  put(box(OPEN, TOP, 0.03, false), soot, 0, TOP / 2, 0.03, fp, false);
  for (const s of [-1, 1]) put(box(0.015, TOP, FD - 0.03, false), soot, s * (OPEN / 2 - 0.006), TOP / 2, FD / 2 - 0.02, fp, false);
  put(new RoundedBoxGeometry(FW + 0.24, FLOOR, 0.9, 3, 0.015), stone, 0, FLOOR / 2, 0.45, fp);

  put(box(FW + 0.3, 0.11, FD + 0.16), oakBeam, 0, MANTEL + 0.055, (FD + 0.16) / 2, fp);
  for (const s of [-1, 1]) put(box(0.1, 0.16, 0.11), oakBeam, s * (FW / 2 - 0.12), MANTEL - 0.08, FD + 0.05, fp);
  const SHELF_Y = MANTEL + 0.11;
  put(box(1.5, HEIGHT - SHELF_Y, 0.3, false), plaster, 0, (HEIGHT + SHELF_Y) / 2, 0.15, fp);
  put(box(1.64, 0.09, 0.37, false), trim, 0, HEIGHT - 0.045, 0.185, fp, false);

  // Picture.
  const frame = new THREE.Group();
  frame.position.set(0, 2.0, 0.315);
  fp.add(frame);
  put(new THREE.PlaneGeometry(0.88, 0.62), std({ map: texture(painting()), roughness: 0.7 }), 0, 0, 0.012, frame, false);
  for (const s of [-1, 1]) {
    put(box(1.0, 0.06, 0.04), brass, 0, s * 0.34, 0.01, frame);
    put(box(0.06, 0.62, 0.04), brass, s * 0.47, 0, 0.01, frame);
  }

  // Mantel ornaments.
  const glow = glowTexture();
  const candle = (x, h) => {
    put(new THREE.CylinderGeometry(0.045, 0.052, 0.016, 24), brass, x, SHELF_Y + 0.008, 0.48, fp);
    put(new THREE.CylinderGeometry(0.026, 0.027, h, 20), std({ color: '#efe2c4', roughness: 0.6, emissive: '#6b3a12', emissiveIntensity: 0.35 }), x, SHELF_Y + 0.016 + h / 2, 0.48, fp);
    const flame = put(new THREE.SphereGeometry(1, 12, 12), new THREE.MeshBasicMaterial({ color: '#ffdf9a' }), x, SHELF_Y + 0.045 + h, 0.48, fp, false);
    const halo = sprite(glow, '#ff9d45', 0.3, 0.42);
    halo.position.copy(flame.position);
    fp.add(halo);
    const seed = x * 40;
    updates.push((t) => {
      const f = 1 + Math.sin(t * 9 + seed) * 0.08 + Math.sin(t * 23 + seed) * 0.05;
      flame.scale.set(0.0085, 0.024 * f, 0.0085);
      halo.material.opacity = 0.36 * f;
    });
  };
  candle(-0.86, 0.2);
  candle(-0.73, 0.13);
  candle(0.8, 0.16);

  const clock = new THREE.Group();
  clock.position.set(0.56, SHELF_Y, 0.46);
  clock.rotation.y = -0.15;
  fp.add(clock);
  put(new RoundedBoxGeometry(0.17, 0.2, 0.08, 4, 0.03), walnut, 0, 0.1, 0, clock);
  const face = put(new THREE.CylinderGeometry(0.062, 0.062, 0.01, 40), std({ color: '#efe3c8', roughness: 0.5 }), 0, 0.112, 0.041, clock);
  face.rotation.x = Math.PI / 2;
  put(new THREE.TorusGeometry(0.063, 0.006, 10, 40), brass, 0, 0.112, 0.046, clock);
  const hands = [[0.036, 0.007, 12 * 3600], [0.052, 0.004, 3600]].map(([len, w, period]) => {
    const g = new THREE.BoxGeometry(w, len, 0.002).translate(0, len / 2 - 0.004, 0);
    return [put(g, iron, 0, 0.112, 0.049, clock, false), period];
  });
  updates.push(() => {
    const now = new Date();
    const s = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    for (const [hand, period] of hands) hand.rotation.z = (-(s % period) / period) * Math.PI * 2;
  });

  const vase = new THREE.LatheGeometry(
    [[0, 0], [0.042, 0], [0.066, 0.05], [0.058, 0.11], [0.026, 0.155], [0.032, 0.18]].map((p) => new THREE.Vector2(...p)), 32);
  put(vase, std({ color: '#b8a184', roughness: 0.5, side: THREE.DoubleSide }), -0.5, SHELF_Y, 0.46, fp);
  const sprig = foliage({ stems: 9, length: 0.26, spread: 0.55, droop: 0.12, leaf: 0.028, color: '#5d7150', seed: 12 });
  sprig.position.set(-0.5, SHELF_Y + 0.17, 0.46);
  fp.add(sprig);

  // Logs, grate, embers and flames.
  const barkGrain = texture(wood({ base: [150, 150, 150], seed: 19, contrast: 3, size: 512 }), { repeat: [1, 1], color: false });
  barkGrain.rotation = Math.PI / 2;
  const bark = std({ color: '#4a3323', roughness: 1, bumpMap: barkGrain, bumpScale: 9, emissive: '#ff4a0a', emissiveIntensity: 0.05 });
  const log = (x, y, z, len, r, ry, rz) => {
    const m = put(new THREE.CylinderGeometry(r, r * 1.08, len, 14), bark, x, y, z, fp);
    m.rotation.set(0, ry, Math.PI / 2 + rz, 'YXZ');
  };
  log(0, 0.19, 0.29, 0.66, 0.056, 0.06, 0.02);
  log(0.02, 0.19, 0.15, 0.62, 0.062, -0.08, -0.02);
  log(-0.03, 0.29, 0.22, 0.56, 0.05, 0.3, 0.09);
  for (const x of [-0.27, 0.27]) {
    put(box(0.022, 0.022, 0.36), iron, x, 0.128, 0.24, fp);
    put(box(0.024, 0.2, 0.024), iron, x, 0.2, 0.41, fp);
    put(new THREE.SphereGeometry(0.024, 16, 12), brass, x, 0.315, 0.41, fp);
  }
  const r = rng(77);
  const coals = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.022, 0), new THREE.MeshBasicMaterial(), 90);
  const dummy = new THREE.Object3D();
  const coalColor = new THREE.Color();
  const heat = [];
  for (let i = 0; i < coals.count; i++) {
    dummy.position.set((r() - 0.5) * 0.66, FLOOR + 0.01 + r() * 0.03, 0.1 + r() * 0.24);
    dummy.rotation.set(r() * 6, r() * 6, r() * 6);
    dummy.scale.setScalar(0.5 + r() * 0.9);
    dummy.updateMatrix();
    coals.setMatrixAt(i, dummy.matrix);
    heat.push([r(), r() * 6, 0.6 + r() * 1.6]);
    coals.setColorAt(i, coalColor);
  }
  fp.add(coals);
  updates.push((t) => {
    heat.forEach(([h, phase, speed], i) => {
      const k = h * (0.65 + 0.35 * Math.sin(t * speed + phase));
      coals.setColorAt(i, coalColor.setRGB(0.12 + k * 1.1, 0.015 + k * k * 0.42, 0.005 + k * k * 0.05));
    });
    coals.instanceColor.needsUpdate = true;
  });

  const flameUniforms = [];
  [[0, 0.17, 0.9, 0.84, 1.3], [-0.16, 0.235, 0.56, 0.68, 7.7], [0.16, 0.27, 0.54, 0.62, 4.1], [0, 0.33, 0.66, 0.42, 11.9]].forEach(
    ([x, z, w, h, seed]) => {
      const material = flameMaterial(seed);
      flameUniforms.push(material.uniforms);
      put(new THREE.PlaneGeometry(w, h), material, x, 0.13 + h / 2, z, fp, false).receiveShadow = false;
    });
  const hearthGlow = sprite(glow, '#ff7a26', 1.7, 0.34);
  hearthGlow.position.set(0, 0.42, 0.4);
  fp.add(hearthGlow);

  const sparks = createSparks();
  sparks.points.position.set(0, 0.25, 0.24);
  fp.add(sparks.points);

  const fire = new THREE.SpotLight('#ffa562', 1, 9, 1.32, 0.6, 1.7);
  fire.position.set(FIRE_X, 0.52, BACK + 0.4);
  fire.target.position.set(FIRE_X, 0.4, 1);
  fire.castShadow = true;
  fire.shadow.mapSize.set(1024, 1024);
  fire.shadow.camera.near = 0.15;
  fire.shadow.bias = -0.002;
  fire.shadow.normalBias = 0.02;
  fire.shadow.radius = 6;
  const firebox = new THREE.PointLight('#ff7a2c', 1, 1.6, 2);
  firebox.position.set(FIRE_X, 0.42, BACK + 0.3);
  const spill = new THREE.PointLight('#ffb27a', 1, 7, 1.8);
  spill.position.set(FIRE_X, 1.0, BACK + 1.15);
  scene.add(fire, fire.target, firebox, spill);
  updates.push((t, dt) => {
    const f = 1 + 0.1 * Math.sin(t * 7.3) + 0.07 * Math.sin(t * 13.7 + 1) + 0.06 * Math.sin(t * 23.1 + 2) + 0.06 * Math.sin(t * 3.1);
    fire.intensity = 13 * f;
    firebox.intensity = 1.5 * f;
    spill.intensity = 1.9 * f;
    fire.position.x = FIRE_X + Math.sin(t * 5.1) * 0.02;
    fire.position.y = 0.52 + Math.sin(t * 6.7) * 0.015;
    hearthGlow.material.opacity = 0.3 * f;
    for (const u of flameUniforms) u.time.value = t;
    sparks.update(dt);
  });

  // ---- Window ---------------------------------------------------------------
  const win = new THREE.Group();
  win.position.set(-2.75, 1.62, BACK);
  scene.add(win);
  const night = nightMaterial();
  put(new THREE.PlaneGeometry(1.1, 1.3), night, 0, 0, 0.016, win, false);
  updates.push((t) => (night.uniforms.time.value = t));
  const sash = std({ color: '#c9bea6', roughness: 0.6 });
  for (const s of [-1, 1]) {
    put(box(1.24, 0.08, 0.07, false), sash, 0, s * 0.67, 0.035, win);
    put(box(0.08, 1.3, 0.07, false), sash, s * 0.58, 0, 0.035, win);
    put(box(1.1, 0.022, 0.035, false), sash, 0, s * 0.22, 0.03, win);
  }
  put(box(0.026, 1.3, 0.04, false), sash, 0, 0, 0.03, win);
  put(box(1.4, 0.04, 0.16, false), sash, 0, -0.72, 0.08, win);
  const rod = put(new THREE.CylinderGeometry(0.014, 0.014, 1.95, 16), brass, 0, 0.86, 0.12, win);
  rod.rotation.z = Math.PI / 2;
  const curtain = std({ color: '#7a3b2e', roughness: 1, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(0.38, 2.36, 60, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 84) * 0.026 + Math.sin(p.getX(i) * 31) * 0.012);
    g.computeVertexNormals();
    put(g, curtain, s * 0.75, -0.33, 0.12, win);
  }
  const moon = new THREE.PointLight('#7fa3d1', 0.9, 3.5, 1.6);
  moon.position.set(-2.75, 1.6, BACK + 0.6);
  scene.add(moon);

  // ---- Bookshelf ------------------------------------------------------------
  const shelf = new THREE.Group();
  shelf.position.set(SHELF.x, 0, SHELF.back);
  scene.add(shelf);
  const S = SHELF;
  const zc = S.depth / 2;
  for (const s of [-1, 1]) put(box(S.board, S.height, S.depth), walnut, s * (S.width / 2 - S.board / 2), S.height / 2, zc, shelf);
  put(box(S.inner, S.height, 0.012), walnut, 0, S.height / 2, 0.006, shelf);
  for (const y of S.levels) put(box(S.inner, S.board, S.depth - 0.012), walnut, 0, y - S.board / 2, zc, shelf);
  put(box(S.inner, 0.075, 0.02), walnut, 0, 0.034, S.depth - 0.03, shelf);
  put(box(S.width + 0.07, 0.035, S.depth + 0.04), walnut, 0, S.height, zc + 0.015, shelf);
  put(box(S.width + 0.03, 0.03, S.depth + 0.02), walnut, 0, S.height - 0.032, zc + 0.008, shelf);

  // Picture light on top of the shelf.
  const arm = put(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 12), brass, 0, S.height + 0.07, S.depth + 0.07, shelf);
  arm.rotation.x = 1.15;
  const hood = put(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 20, 1, true, 0, Math.PI), std({
    color: '#b98c46', roughness: 0.32, metalness: 0.9, side: THREE.DoubleSide,
  }), 0, S.height + 0.125, S.depth + 0.21, shelf);
  hood.rotation.set(0, 0, Math.PI / 2);

  // Ornaments that keep the books company; books.js hides one if its row needs the room.
  const ornaments = [null, null, null, null, null];
  const at = (level, x, z = zc) => {
    const g = new THREE.Group();
    g.position.set(x, S.levels[level], z);
    shelf.add(g);
    return g;
  };

  const basket = std({ color: '#a37c4d', roughness: 1, bumpMap: texture(noise(64, 3), { repeat: [3, 2], color: false }), bumpScale: 5 });
  for (const x of [-0.34, 0.34]) {
    const b = at(0, x);
    put(new RoundedBoxGeometry(0.52, 0.24, 0.27, 4, 0.03), basket, 0, 0.12, 0, b);
    put(new RoundedBoxGeometry(0.54, 0.03, 0.29, 3, 0.014), basket, 0, 0.235, 0, b);
    put(new RoundedBoxGeometry(0.46, 0.07, 0.22, 4, 0.03), linen, 0, 0.25, 0, b);
  }

  const cam = at(1, 0.44);
  cam.rotation.y = -0.3;
  put(new RoundedBoxGeometry(0.19, 0.1, 0.07, 4, 0.012), std({ color: '#2b2320', roughness: 0.8 }), 0, 0.05, 0, cam);
  put(new RoundedBoxGeometry(0.192, 0.026, 0.072, 3, 0.008), std({ color: '#b9b2a4', roughness: 0.35, metalness: 0.8 }), 0, 0.106, 0, cam);
  for (const [rad, len, mat] of [[0.038, 0.03, iron], [0.032, 0.055, brass], [0.027, 0.057, std({ color: '#10161c', roughness: 0.05, metalness: 0.4 })]]) {
    const lens = put(new THREE.CylinderGeometry(rad, rad, len, 32), mat, 0, 0.05, 0.035 + len / 2, cam);
    lens.rotation.x = Math.PI / 2;
  }
  put(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 20), brass, 0.062, 0.125, 0, cam);
  ornaments[1] = { object: cam, side: 'right', width: 0.36 };

  const pot = at(2, -0.47);
  put(new THREE.CylinderGeometry(0.07, 0.054, 0.12, 32), std({ color: '#b3603c', roughness: 0.85 }), 0, 0.06, 0, pot);
  put(new THREE.CylinderGeometry(0.076, 0.076, 0.026, 32), std({ color: '#b3603c', roughness: 0.85 }), 0, 0.112, 0, pot);
  const fern = foliage({ stems: 16, length: 0.2, spread: 0.62, droop: 0.2, leaf: 0.03, color: '#4f7346', seed: 4 });
  fern.position.y = 0.115;
  pot.add(fern);
  ornaments[2] = { object: pot, side: 'left', width: 0.36 };

  const world = at(3, 0.45);
  const ball = put(new THREE.SphereGeometry(0.1, 48, 32), std({ map: texture(globe()), roughness: 0.45 }), 0, 0.175, 0, world);
  ball.rotation.set(0.1, -1.9, 0.4, 'ZXY');
  updates.push((t, dt) => ball.rotateY(dt * 0.12));
  const meridian = put(new THREE.TorusGeometry(0.112, 0.005, 10, 60, Math.PI * 1.15), brass, 0, 0.175, 0, world);
  meridian.rotation.z = 2.35;
  put(new THREE.CylinderGeometry(0.008, 0.012, 0.05, 16), brass, 0, 0.045, 0, world);
  put(new THREE.CylinderGeometry(0.05, 0.062, 0.022, 32), walnut, 0, 0.011, 0, world);
  ornaments[3] = { object: world, side: 'right', width: 0.36 };

  const trail = at(4, -0.42);
  put(new THREE.CylinderGeometry(0.07, 0.06, 0.13, 32), std({ color: '#d9cdb6', roughness: 0.6 }), 0, 0.065, 0, trail);
  const ivy = foliage({ stems: 15, length: 0.27, spread: 0.7, droop: 0.42, leaf: 0.026, color: '#48693f', seed: 9, frontOnly: true });
  ivy.position.y = 0.125;
  trail.add(ivy);
  const jar = at(4, 0.05);
  put(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.088, 0.07], [0.08, 0.15], [0.036, 0.215], [0.034, 0.25], [0.046, 0.262]].map((p) => new THREE.Vector2(...p)), 40),
    std({ color: '#3f6470', roughness: 0.25, side: THREE.DoubleSide }), 0, 0, 0, jar);
  const chest = at(4, 0.42);
  put(new RoundedBoxGeometry(0.3, 0.15, 0.2, 3, 0.012), oakBeam, 0, 0.075, 0, chest);
  for (const x of [-0.09, 0.09]) put(box(0.022, 0.154, 0.206, false), brass, x, 0.076, 0, chest);
  put(new RoundedBoxGeometry(0.036, 0.042, 0.012, 3, 0.004), brass, 0, 0.1, 0.102, chest);

  const reading = new THREE.SpotLight('#ffd9a3', 0, 4.5, 0.72, 0.7, 1.5);
  reading.position.set(S.x, 2.5, S.front + 1.35);
  reading.target.position.set(S.x, 0.95, S.back);
  reading.castShadow = true;
  reading.shadow.mapSize.set(1024, 1024);
  reading.shadow.bias = -0.0015;
  reading.shadow.normalBias = 0.01;
  reading.shadow.radius = 5;
  scene.add(reading, reading.target);

  // ---- Floor lamp -----------------------------------------------------------
  const lamp = new THREE.Group();
  lamp.position.set(2.72, 0, -2.35);
  scene.add(lamp);
  put(new THREE.CylinderGeometry(0.14, 0.15, 0.025, 40), brass, 0, 0.012, 0, lamp);
  put(new THREE.CylinderGeometry(0.011, 0.011, 1.5, 16), brass, 0, 0.76, 0, lamp);
  put(new THREE.CylinderGeometry(0.13, 0.21, 0.27, 48, 1, true), std({
    color: '#e6cfa0', emissive: '#ffb765', emissiveIntensity: 0.75, roughness: 1, side: THREE.DoubleSide,
  }), 0, 1.6, 0, lamp, false);
  const bulb = new THREE.PointLight('#ffc27a', 4.2, 6, 1.7);
  bulb.position.set(2.62, 1.55, -2.2);
  scene.add(bulb);

  // ---- Your chair and side table --------------------------------------------
  const leather = std({ color: '#6e3d25', roughness: 0.55, bumpMap: texture(noise(256, 14), { repeat: [2, 2], color: false }), bumpScale: 0.5 });
  for (const s of [-1, 1]) {
    put(new RoundedBoxGeometry(0.2, 0.17, 0.95, 8, 0.08), leather, s * 0.5, 0.63, 1.65, scene);
    put(new RoundedBoxGeometry(0.17, 0.56, 0.9, 6, 0.05), leather, s * 0.5, 0.3, 1.67, scene);
  }
  const table = new THREE.Group();
  table.position.set(1.02, 0, 0.9);
  scene.add(table);
  put(new THREE.CylinderGeometry(0.24, 0.235, 0.025, 48), walnut, 0, 0.55, 0, table);
  put(new THREE.CylinderGeometry(0.02, 0.028, 0.54, 20), walnut, 0, 0.27, 0, table);
  put(new THREE.CylinderGeometry(0.13, 0.15, 0.025, 40), walnut, 0, 0.0125, 0, table);
  const glaze = std({ color: '#c9d0c4', roughness: 0.35, side: THREE.DoubleSide });
  put(new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.042, 0.012], [0.043, 0.09], [0.039, 0.09], [0.038, 0.02], [0, 0.016]].map((p) => new THREE.Vector2(...p)), 40), glaze, -0.04, 0.563, 0.02, table);
  put(new THREE.CylinderGeometry(0.0385, 0.0385, 0.002, 32), new THREE.MeshLambertMaterial({ color: '#2a140a' }), -0.04, 0.642, 0.02, table, false);
  const handle = put(new THREE.TorusGeometry(0.025, 0.0055, 12, 28), glaze, 0.008, 0.61, 0.02, table);
  handle.scale.x = 0.85;
  const steam = [0, 1, 2].map((i) => {
    const s = sprite(glow, '#cfc4b4', 0.09, 0);
    table.add(s);
    return [s, i / 3];
  });
  updates.push((t) => {
    for (const [s, offset] of steam) {
      const k = (t * 0.22 + offset) % 1;
      s.position.set(-0.04 + Math.sin(t * 0.8 + offset * 9) * 0.018 * k, 0.66 + k * 0.2, 0.02);
      s.scale.set(0.05 + k * 0.07, 0.09 + k * 0.1, 1);
      s.material.opacity = Math.sin(k * Math.PI) * 0.11;
    }
  });

  scene.add(new THREE.HemisphereLight('#8a90a0', '#5a3a22', 0.42));

  return {
    reading,
    ornaments,
    shelf,
    update(t, dt) {
      for (const u of updates) u(t, dt);
    },
  };
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return texture(c);
}

function sprite(map, color, size, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  s.scale.setScalar(size);
  return s;
}

/** Arching stems with leaves along them, drawn as one instanced mesh. */
export function foliage({ stems, length, spread, droop, leaf, color, seed, frontOnly = false }) {
  const r = rng(seed);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(leaf * 0.55, leaf * 0.7, 0, leaf * 1.7);
  shape.quadraticCurveTo(-leaf * 0.55, leaf * 0.7, 0, 0);
  const geometry = new THREE.ShapeGeometry(shape, 5);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
  const per = Math.round(length / (leaf * 0.42));
  const mesh = new THREE.InstancedMesh(geometry, material, stems * per);
  const base = new THREE.Color(color);
  const tint = new THREE.Color();
  const o = new THREE.Object3D();
  const p = new THREE.Vector3();
  let n = 0;
  for (let s = 0; s < stems; s++) {
    const a = frontOnly ? (s / stems) * Math.PI * 0.9 + 0.15 : (s / stems) * Math.PI * 2 + r();
    const reach = length * spread * (0.55 + r() * 0.6) * (frontOnly ? 0.62 : 1);
    const up = length * (1 - spread * 0.45) * (0.7 + r() * 0.5);
    for (let i = 0; i < per; i++) {
      const k = (i + 1) / per;
      p.set(Math.cos(a) * reach * Math.min(1, k * 1.5), up * k * (frontOnly ? 0.5 : 1) - droop * length * k * k * 1.7, Math.sin(a) * reach * Math.min(1, k * 1.5));
      o.position.copy(p);
      o.rotation.set((r() - 0.5) * 1.6 + 0.5, -a + Math.PI / 2 + (i % 2 ? 1 : -1) * 0.9, (i % 2 ? 1 : -1) * (0.7 + r() * 0.5), 'YXZ');
      o.scale.setScalar(0.75 + r() * 0.5);
      o.updateMatrix();
      mesh.setMatrixAt(n, o.matrix);
      mesh.setColorAt(n++, tint.copy(base).multiplyScalar(0.7 + r() * 0.65));
    }
  }
  mesh.castShadow = true;
  return mesh;
}

function createSparks() {
  const COUNT = 26;
  const r = rng(5);
  const pos = new Float32Array(COUNT * 3);
  const life = Array.from({ length: COUNT }, () => ({ age: r() * 3, span: 0, x: 0, sway: 0 }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: '#ffb05a', size: 0.009, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  return {
    points,
    update(dt) {
      life.forEach((s, i) => {
        s.age += dt;
        if (s.age >= s.span) {
          s.age = 0;
          s.span = 0.8 + Math.random() * 1.8;
          s.x = (Math.random() - 0.5) * 0.5;
          s.sway = Math.random() * 6;
        }
        const k = s.age / s.span;
        pos[i * 3] = s.x + Math.sin(s.sway + s.age * 5) * 0.035 * k;
        pos[i * 3 + 1] = k * 0.6;
        pos[i * 3 + 2] = Math.cos(s.sway + s.age * 4) * 0.04 * k;
      });
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0., a = .5;
    for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; }
    return s;
  }
`;
const UV_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

function flameMaterial(seed) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, seed: { value: seed } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: UV_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float time, seed;
      ${NOISE}
      void main() {
        float y = vUv.y;
        float x = vUv.x * 2. - 1.;
        float n = fbm(vec2(x * 2.2 + seed, y * 1.9 - time * 1.25));
        float m = fbm(vec2(x * 4.6 - seed, y * 3.4 - time * 2.1));
        x += (n - .47) * 1.1 * y;
        float tongues = .55 + .45 * fbm(vec2(x * 3. + seed * 2., time * .55));
        float body = 1. - abs(x) / mix(.86, .16, pow(y, .75));
        float d = body * 1.15 + (m - .5) * 1.1 - y * 1.25 / tongues + .22;
        float a = smoothstep(.0, .55, d) * smoothstep(0., .05, y) * smoothstep(1., .8, y) * smoothstep(0., .1, vUv.x) * smoothstep(1., .9, vUv.x);
        vec3 c = mix(vec3(.75, .1, .01), vec3(1., .42, .06), smoothstep(.05, .5, d));
        c = mix(c, vec3(1., .82, .42), smoothstep(.45, 1.05, d));
        gl_FragColor = vec4(c, a * .8);
      }
    `,
  });
}

function nightMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: UV_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float time;
      ${NOISE}
      float ridge(float x, float f, float s) { return vnoise(vec2(x * f + s, s)) * .6 + vnoise(vec2(x * f * 3. + s, s)) * .25; }
      void main() {
        vec2 p = vUv * vec2(1.1, 1.3);
        vec3 c = mix(vec3(.17, .24, .36), vec3(.035, .06, .13), smoothstep(.1, 1., vUv.y));
        float moon = distance(p, vec2(.82, 1.05));
        c += vec3(.5, .56, .62) * smoothstep(.062, .055, moon) + vec3(.1, .13, .18) * exp(-moon * 6.);
        c = mix(c, vec3(.13, .18, .26), step(vUv.y, .24 + ridge(p.x, 2., 3.) * .22));
        float tree = abs(fract(p.x * 11.) - .5) * 2.;
        float tall = .13 + hash(vec2(floor(p.x * 11.), 4.)) * .13;
        c = mix(c, vec3(.03, .055, .075), step(vUv.y, .06 + tall * (1. - tree)));
        c = mix(c, vec3(.3, .38, .49), step(vUv.y, .075 + ridge(p.x, 1.5, 8.) * .05));
        for (int i = 0; i < 4; i++) {
          float s = 7. + float(i) * 5.;
          vec2 q = p * s + vec2(sin(time * .4 + float(i)) * .5, time * (1.5 + float(i) * .45));
          vec2 id = floor(q);
          vec2 o = vec2(hash(id + float(i) * 7.), hash(id + 31.)) * .6 + .2;
          c += vec3(.62, .68, .76) * smoothstep(.1, .02, distance(fract(q), o)) * (.85 - float(i) * .15);
        }
        gl_FragColor = vec4(c, 1.);
      }
    `,
  });
}
