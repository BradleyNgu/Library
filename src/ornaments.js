import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildHead } from './dog.js';
import { capsule, ellipsoid, meshFromSdf, smin } from './sdf.js';
import { paint, rng, texture } from './textures.js';

// Three hand-painted figures. Each is modelled facing +z with its feet on y = 0, roughly at
// life size, then scaled down and hung from a ribbon.

const step = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const col = (hex) => new THREE.Color(hex);

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Cloth that follows a body: each point is pushed out from an axis until it sits on the surface. */
function wrapCloth({ sdf, origin, direction, angles, along, offset, nu = 72, nv = 24 }) {
  const positions = [];
  const uvs = [];
  const index = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const p = surfacePoint(sdf, origin(lerp(...along, j / nv)), direction(lerp(...angles, i / nu)), offset(j / nv));
      positions.push(...p);
      uvs.push(i / nu, j / nv);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function surfacePoint(sdf, o, d, offset) {
  let t = 0.01;
  for (let n = 0; n < 40; n++) t += (offset - sdf(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t)) * 0.8;
  return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
}

const aroundZ = (a) => [Math.sin(a), Math.cos(a), 0];
const aroundY = (a) => [Math.sin(a), 0, Math.cos(a)];

/** Rows of knitting. `rows` lists [colour, pattern colour, pattern], pattern being a small bitmap. */
function knit(rows, { width = 1024, height = 512, repeat = 12 } = {}) {
  const r = rng(8);
  return paint(width, height, (ctx) => {
    const rh = height / rows.length;
    rows.forEach(([base, ink, pattern], j) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, j * rh, width, rh + 1);
      if (!pattern) return;
      ctx.fillStyle = ink;
      const cw = width / repeat / pattern[0].length;
      const ch = rh / pattern.length;
      for (let n = 0; n < repeat; n++)
        pattern.forEach((line, y) => [...line].forEach((c, x) => {
          if (c === '#') ctx.fillRect((n * pattern[0].length + x) * cw, j * rh + y * ch, cw + 0.6, ch + 0.6);
        }));
    });
    // Little V stitches.
    for (let y = 0; y < height; y += 8)
      for (let x = 0; x < width; x += 8) {
        ctx.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},.13)`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 4, y + 6);
        ctx.lineTo(x + 8, y);
        ctx.stroke();
      }
  });
}

const ZIGZAG = ['#...', '##.#', '.###', '..#.'];
const DIAMOND = ['...#...', '..###..', '.##.##.', '##...##', '.##.##.', '..###..', '...#...'];
const FLAKE = ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'];
const DOTS = ['....', '.##.', '.##.', '....'];

function palette(env) {
  const std = (o) => new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.4, ...o });
  return {
    std,
    glaze: new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3, envMap: env, envMapIntensity: 0.4,
    }),
    cloth: (map) => std({ map: texture(map), roughness: 0.85, side: THREE.DoubleSide }),
    red: std({ color: '#a8211f', roughness: 0.7 }),
    fur: std({ color: '#f4eee2', roughness: 1 }),
    gold: std({ color: '#d9a94e', roughness: 0.25, metalness: 1, envMapIntensity: 1.1 }),
    eye: new THREE.MeshPhysicalMaterial({ color: '#1c0e07', roughness: 0.08, clearcoat: 1, envMap: env, envMapIntensity: 0.6 }),
    glint: new THREE.MeshBasicMaterial({ color: '#fff3e0' }),
    dark: std({ color: '#1a1210', roughness: 0.35 }),
  };
}

function eyes(parent, m, x, y, z, r) {
  for (const s of [-1, 1]) {
    add(parent, new THREE.SphereGeometry(r, 20, 14), m.eye, s * x, y, z);
    add(parent, new THREE.SphereGeometry(r * 0.24, 8, 8), m.glint, s * x * 1.06 + r * 0.15, y + r * 0.42, z + r * 0.84);
  }
}

// ---- French bulldog in a Santa hat -------------------------------------------

function frenchieSdf(px, y, z) {
  const x = Math.abs(px);
  let d = ellipsoid(px, y, z, 0, 0.15, -0.035, 0.105, 0.132, 0.105);
  d = smin(d, ellipsoid(px, y, z, 0, 0.2, 0.03, 0.094, 0.092, 0.076), 0.05);
  d = smin(d, capsule(px, y, z, 0, 0.25, 0.01, 0, 0.31, 0.035, 0.066), 0.05);
  d = smin(d, ellipsoid(x, y, z, 0.087, 0.072, -0.02, 0.054, 0.072, 0.086), 0.03);
  d = smin(d, capsule(x, y, z, 0.108, 0.022, 0, 0.112, 0.021, 0.09, 0.022), 0.022);
  d = smin(d, capsule(x, y, z, 0.056, 0.2, 0.062, 0.054, 0.032, 0.088, 0.027), 0.025);
  d = smin(d, ellipsoid(px, y, z, 0, 0.06, -0.135, 0.022, 0.02, 0.02), 0.025);
  for (let i = 0; i < 3; i++) {
    const t = (i - 1) * 0.019;
    d = smin(d, ellipsoid(x, y, z, 0.054 + t, 0.018, i === 1 ? 0.12 : 0.114, 0.0125, 0.0165, 0.022), 0.006);
    d = smin(d, ellipsoid(x, y, z, 0.112 + t * 0.8, 0.016, i === 1 ? 0.114 : 0.109, 0.0105, 0.0145, 0.018), 0.006);
  }
  return d;
}

function frenchie(m) {
  const figure = new THREE.Group();
  const fawn = col('#c4915c'), deep = col('#94633a'), white = col('#f3ebdd');
  add(figure, meshFromSdf(frenchieSdf, [-0.17, -0.01, -0.17], [0.17, 0.39, 0.16], 0.0042, (c, x, y, z) => {
    const ax = Math.abs(x);
    c.copy(fawn).lerp(deep, (1 - step(z, -0.12, -0.04)) * 0.45);
    c.lerp(white, step(z, 0.05, 0.085) * (1 - step(ax, 0.036, 0.052)) * step(y, 0.06, 0.11));
    c.lerp(white, step(z, 0.075, 0.095) * (1 - step(y, 0.035, 0.05)));
  }), m.glaze);

  const { head, lids, ears } = buildHead(m.glaze);
  head.position.set(0, 0.368, 0.058);
  head.scale.setScalar(1.06);
  figure.add(head);
  for (const lid of lids) lid.rotation.x = -0.65;
  ears.forEach((ear, i) => ear.rotation.set(-0.05, (i ? 1 : -1) * 0.3, (i ? -1 : 1) * 0.34));

  const hat = new THREE.CylinderGeometry(0.004, 0.05, 0.13, 36, 10, true);
  const p = hat.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / 0.13 + 0.5;
    const crease = 1 + Math.sin(k * 16) * 0.035 * k;
    p.setXYZ(i, p.getX(i) * crease + k * k * 0.012, p.getY(i), p.getZ(i) * crease);
  }
  hat.computeVertexNormals();
  add(head, hat, m.red, 0, 0.137, -0.004);
  const brim = add(head, new THREE.TorusGeometry(0.047, 0.0165, 16, 48), m.fur, 0, 0.076, -0.004);
  brim.rotation.x = Math.PI / 2;
  add(head, new THREE.SphereGeometry(0.02, 24, 18), m.fur, 0.012, 0.21, -0.004);

  const plaid = knit([
    ['#2f5a3c'], ['#f1e6cf', '#a8211f', DOTS], ['#2f5a3c'], ['#a8211f'], ['#2f5a3c'],
  ], { repeat: 22, height: 256 });
  const cloth = m.cloth(plaid);
  add(figure, wrapCloth({
    sdf: frenchieSdf,
    origin: (v) => [0, v, 0.02],
    direction: aroundY,
    angles: [Math.PI, Math.PI * 3],
    along: [0.228, 0.286],
    offset: (k) => 0.003 + Math.sin(k * Math.PI) * 0.017,
  }), cloth);
  const tail = add(figure, new RoundedBoxGeometry(0.046, 0.1, 0.013, 4, 0.006), cloth, 0.05, 0.196, 0.117);
  tail.rotation.set(-0.12, 0.3, 0.16);

  return { figure, scale: 0.41, tie: [0.012, 0.615, 0.054], yaw: 0.12 };
}

// ---- Llama with a woven blanket ----------------------------------------------

function llamaSdf(px, y, z) {
  const x = Math.abs(px);
  let wool = ellipsoid(px, y, z, 0, 0.2, -0.03, 0.076, 0.076, 0.128);
  wool = smin(wool, ellipsoid(px, y, z, 0, 0.21, 0.065, 0.063, 0.07, 0.062), 0.05);
  wool = smin(wool, capsule(px, y, z, 0, 0.23, 0.085, 0, 0.375, 0.125, 0.039), 0.045);
  wool = smin(wool, ellipsoid(x, y, z, 0.043, 0.145, 0.062, 0.031, 0.056, 0.036), 0.03);
  wool = smin(wool, ellipsoid(x, y, z, 0.043, 0.145, -0.112, 0.035, 0.06, 0.044), 0.03);
  wool = smin(wool, ellipsoid(px, y, z, 0, 0.235, -0.165, 0.022, 0.034, 0.024), 0.025);
  wool = smin(wool, ellipsoid(px, y, z, 0, 0.447, 0.125, 0.027, 0.02, 0.026), 0.02);
  wool += Math.sin(x * 88 + 0.6) * Math.sin(y * 92) * Math.sin(z * 84) * 0.0034;

  let d = smin(wool, ellipsoid(px, y, z, 0, 0.412, 0.14, 0.035, 0.036, 0.044), 0.018);
  d = smin(d, ellipsoid(px, y, z, 0, 0.4, 0.184, 0.021, 0.02, 0.034), 0.02);
  d = smin(d, capsule(x, y, z, 0.021, 0.438, 0.122, 0.03, 0.472, 0.12, 0.0088), 0.012);
  d = smin(d, capsule(x, y, z, 0.03, 0.472, 0.12, 0.024, 0.502, 0.127, 0.0062), 0.01);
  d = smin(d, capsule(x, y, z, 0.043, 0.13, 0.062, 0.043, 0.026, 0.064, 0.0165), 0.018);
  d = smin(d, capsule(x, y, z, 0.043, 0.13, -0.116, 0.043, 0.026, -0.118, 0.0165), 0.018);
  d = smin(d, ellipsoid(x, y, z, 0.043, 0.013, 0.07, 0.018, 0.0145, 0.025), 0.008);
  d = smin(d, ellipsoid(x, y, z, 0.043, 0.013, -0.112, 0.018, 0.0145, 0.025), 0.008);
  return d;
}

function llama(m) {
  const figure = new THREE.Group();
  const cream = col('#efe3cc'), tan = col('#c79c70'), hoof = col('#33251c'), pink = col('#d6a08c');
  add(figure, meshFromSdf(llamaSdf, [-0.1, -0.01, -0.21], [0.1, 0.53, 0.24], 0.0036, (c, x, y, z) => {
    c.copy(cream);
    c.lerp(tan, (1 - step(y, 0.07, 0.115)) * 0.85);
    c.lerp(tan, step(z, 0.172, 0.2) * step(y, 0.36, 0.38) * 0.55);
    c.lerp(pink, step(y, 0.462, 0.474) * step(z, 0.124, 0.13) * 0.7);
    c.lerp(hoof, 1 - step(y, 0.021, 0.027));
  }), m.glaze);

  eyes(figure, m, 0.0295, 0.42, 0.158, 0.0082);
  for (const s of [-1, 1]) {
    const nostril = add(figure, new THREE.SphereGeometry(1, 10, 8), m.dark, s * 0.0085, 0.405, 0.2145);
    nostril.scale.set(0.003, 0.0021, 0.003);
  }
  const smile = new THREE.CatmullRomCurve3([[-0.0165, 0.396, 0.2], [-0.008, 0.3915, 0.212], [0, 0.3945, 0.2175], [0.008, 0.3915, 0.212], [0.0165, 0.396, 0.2]].map((v) => new THREE.Vector3(...v)));
  add(figure, new THREE.TubeGeometry(smile, 24, 0.0011, 6), m.dark);

  const blanket = {
    sdf: llamaSdf,
    origin: (v) => [0, 0.2, v],
    direction: aroundZ,
    offset: () => 0.0055,
  };
  const REACH = 1.95;
  add(figure, wrapCloth({ ...blanket, angles: [-REACH, REACH], along: [-0.105, 0.038] }), m.cloth(knit([
    ['#a8211f'], ['#e0a33a'], ['#1f6a72', '#f1e6cf', ZIGZAG], ['#e0a33a'], ['#b8322b', '#f6dfa4', DIAMOND], ['#b8322b'],
    ['#1f6a72', '#f1e6cf', ZIGZAG], ['#e0a33a'], ['#a8211f'],
  ], { repeat: 14 })));

  const bright = ['#e0a33a', '#1f6a72', '#c8362d', '#f1e6cf', '#7a3b78'].map((c) => m.std({ color: c, roughness: 0.9 }));
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const [x, y, z] = surfacePoint(llamaSdf, [0, 0.2, lerp(-0.1, 0.033, i / 8)], aroundZ(s * REACH), 0.006);
      add(figure, new THREE.CapsuleGeometry(0.0038, 0.013, 4, 8), bright[i % 5], x, y - 0.009, z);
    }

  // Halter and a collar of pompoms.
  add(figure, new THREE.TorusGeometry(0.0235, 0.0026, 10, 36), m.red, 0, 0.4015, 0.178);
  const collar = new THREE.Group();
  collar.position.set(0, 0.315, 0.108);
  collar.rotation.x = 0.26;
  figure.add(collar);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    add(collar, new THREE.SphereGeometry(0.0105, 14, 10), bright[i % 5], Math.sin(a) * 0.046, 0, Math.cos(a) * 0.046);
  }

  return { figure, scale: 0.47, tie: [0, 0.284, -0.03], yaw: 0.85 };
}

// ---- Dachshund in a knitted sweater --------------------------------------------

function dachshundSdf(px, y, z) {
  const x = Math.abs(px);
  let d = capsule(px, y, z, 0, 0.118, -0.15, 0, 0.126, 0.09, 0.05);
  d = smin(d, ellipsoid(px, y, z, 0, 0.12, 0.1, 0.054, 0.061, 0.06), 0.04);
  d = smin(d, ellipsoid(px, y, z, 0, 0.12, -0.16, 0.053, 0.055, 0.056), 0.03);
  d = smin(d, capsule(px, y, z, 0, 0.15, 0.125, 0, 0.212, 0.165, 0.034), 0.035);
  d = smin(d, ellipsoid(px, y, z, 0, 0.232, 0.183, 0.037, 0.035, 0.045), 0.02);
  d = smin(d, ellipsoid(px, y, z, 0, 0.219, 0.232, 0.0205, 0.0185, 0.048), 0.022);
  d = smin(d, capsule(x, y, z, 0.034, 0.095, 0.105, 0.039, 0.024, 0.108, 0.0185), 0.022);
  d = smin(d, ellipsoid(x, y, z, 0.037, 0.09, -0.155, 0.026, 0.042, 0.038), 0.025);
  d = smin(d, capsule(x, y, z, 0.038, 0.08, -0.162, 0.041, 0.024, -0.166, 0.0175), 0.02);
  d = smin(d, ellipsoid(x, y, z, 0.04, 0.0135, 0.121, 0.0205, 0.0145, 0.03), 0.01);
  d = smin(d, ellipsoid(x, y, z, 0.042, 0.0135, -0.153, 0.0195, 0.0145, 0.029), 0.01);
  d = smin(d, capsule(px, y, z, 0, 0.145, -0.2, 0, 0.18, -0.255, 0.0115), 0.02);
  d = smin(d, capsule(px, y, z, 0, 0.18, -0.255, 0, 0.225, -0.288, 0.0072), 0.012);
  // Long soft ears.
  d = smin(d, ellipsoid(x, y, z, 0.0415, 0.207, 0.166, 0.0095, 0.043, 0.026), 0.007);
  return d;
}

function dachshund(m) {
  const figure = new THREE.Group();
  const chestnut = col('#8a4523'), dark = col('#4c2412'), tan = col('#cf935c');
  add(figure, meshFromSdf(dachshundSdf, [-0.075, -0.01, -0.31], [0.075, 0.28, 0.3], 0.0034, (c, x, y, z) => {
    const ax = Math.abs(x);
    c.copy(chestnut);
    c.lerp(dark, step(y, 0.15, 0.175) * (1 - step(z, 0.1, 0.14)) * 0.5);
    c.lerp(dark, step(ax, 0.0385, 0.0425) * step(y, 0.155, 0.17) * step(z, 0.128, 0.136) * 0.9);
    c.lerp(tan, step(z, 0.2, 0.225) * (1 - step(y, 0.214, 0.226)));
    c.lerp(tan, step(z, 0.13, 0.15) * (1 - step(y, 0.13, 0.155)) * step(y, 0.06, 0.08) * (1 - step(ax, 0.025, 0.04)));
    c.lerp(tan, 1 - step(y, 0.034, 0.052));
    const brow = Math.hypot(ax - 0.019, y - 0.254, z - 0.212);
    c.lerp(tan, 1 - step(brow, 0.005, 0.0085));
  }), m.glaze);

  eyes(figure, m, 0.0258, 0.2395, 0.2085, 0.0078);
  const nose = add(figure, new THREE.SphereGeometry(1, 20, 14), m.dark, 0, 0.226, 0.2785);
  nose.scale.set(0.0108, 0.0085, 0.0085);

  const rib = '#9d2320';
  add(figure, wrapCloth({
    sdf: dachshundSdf,
    origin: (v) => [0, 0.12, v],
    direction: aroundZ,
    angles: [Math.PI, Math.PI * 3],
    along: [-0.108, 0.076],
    nv: 40,
    // Slightly thicker ribbing at both ends.
    offset: (k) => 0.0045 + (k < 0.07 || k > 0.93 ? 0.0028 : 0),
  }), m.cloth(knit([
    [rib], ['#f1e6cf', '#2f5a3c', ZIGZAG], ['#2f5a3c'], ['#b8322b', '#f1e6cf', FLAKE], ['#b8322b', '#f1e6cf', DOTS], ['#b8322b', '#f1e6cf', FLAKE],
    ['#2f5a3c'], ['#f1e6cf', '#2f5a3c', ZIGZAG], [rib],
  ], { repeat: 14, height: 1024 })));

  const collar = add(figure, new THREE.TorusGeometry(0.0375, 0.0048, 12, 48), m.std({ color: '#2f5a3c', roughness: 0.6 }), 0, 0.184, 0.147);
  collar.rotation.x = -1;
  add(figure, new THREE.SphereGeometry(0.0115, 24, 18), m.gold, 0, 0.153, 0.185);

  return { figure, scale: 0.5, tie: [0, 0.18, -0.012], yaw: 1.05 };
}

// ---- Hanging them ---------------------------------------------------------------

/**
 * Builds the three ornaments. Each `holder` turns around the figure's middle; `hang` is the
 * offset from there up to the top of the ribbon.
 */
export function createOrnaments(env) {
  const m = palette(env);
  const make = (id, name, { figure, scale, tie, yaw }) => {
    const holder = new THREE.Group();
    const box = new THREE.Box3().setFromObject(figure);
    const centre = box.getCenter(new THREE.Vector3());
    const radius = (box.getSize(new THREE.Vector3()).length() / 2) * scale;
    figure.scale.setScalar(scale);
    figure.position.copy(centre).multiplyScalar(-scale);
    holder.add(figure);

    const top = new THREE.Vector3(...tie).sub(centre).multiplyScalar(scale);
    add(holder, new THREE.CylinderGeometry(0.0062, 0.0075, 0.008, 20), m.gold, top.x, top.y + 0.003, top.z);
    add(holder, new THREE.TorusGeometry(0.0045, 0.0011, 10, 24), m.gold, top.x, top.y + 0.011, top.z);
    const ribbon = add(holder, new THREE.TorusGeometry(0.0125, 0.0011, 8, 40), m.red, top.x, top.y + 0.037, top.z);
    ribbon.scale.set(0.75, 1.9, 1);

    return { id, name, holder, radius, yaw, hang: top.clone().setY(top.y + 0.06), held: false, lift: 0 };
  };
  return [
    make('frenchie', 'French bulldog', frenchie(m)),
    make('llama', 'Llama', llama(m)),
    make('dachshund', 'Dachshund', dachshund(m)),
  ];
}
