import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createOrnaments } from './ornaments.js';
import { paint, rng, texture } from './textures.js';

export const TREE = {
  x: -2.45,
  z: -1.95,
  height: 2.24, // up to the tip of the star
  facing: 0.36, // the side with the ornaments, as an angle from +z towards the fire
};

const LOW = 0.3;
const HIGH = 2.08;

/** How far the branches reach at height y. */
const reach = (y) => 0.66 * Math.max(0, (HIGH + 0.05 - y) / (HIGH - LOW)) ** 0.9 + 0.03;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// Height of the ribbon on the tree, and the angle to either side of its front.
const PLACES = {
  frenchie: { y: 1.16, angle: -0.42 },
  llama: { y: 1.56, angle: 0.3 },
  dachshund: { y: 0.86, angle: 0.36 },
};

export function createTree(scene) {
  const env = scene.environment;
  const root = new THREE.Group();
  root.position.set(TREE.x, 0, TREE.z);
  scene.add(root);
  const r = rng(24);
  const o = new THREE.Object3D();
  const c = new THREE.Color();

  const put = (geometry, material, x, y, z, parent = root) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const std = (p) => new THREE.MeshStandardMaterial(p);
  /** A point `out` beyond the branch tips at height y; angle 0 is the front of the tree. */
  const spot = (y, angle, out = 0) => {
    const a = TREE.facing + angle;
    const d = reach(y) + out;
    return new THREE.Vector3(Math.sin(a) * d, y, Math.cos(a) * d);
  };

  // ---- The three figures -------------------------------------------------------
  const ornaments = createOrnaments(env);
  const targets = [];
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  for (const ornament of ornaments) {
    const place = PLACES[ornament.id];
    ornament.hook = spot(place.y, place.angle, 0.05).add(root.position);
    ornament.phase = r() * 6;
    ornament.middle = ornament.hook.clone().setY(ornament.hook.y - ornament.hang.y);
    scene.add(ornament.holder);

    const target = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.12, ornament.radius)));
    target.position.copy(ornament.middle);
    target.visible = false;
    target.userData.ornament = ornament;
    scene.add(target);
    targets.push(target);

    /** Where the ornament hangs, for a given amount of swing. */
    ornament.rest = (position, quaternion, swing = 0, sway = 0) => {
      quaternion.setFromEuler(euler.set(sway, TREE.facing + place.angle * 0.5 + ornament.yaw, 0, 'YXZ'));
      turn.setFromAxisAngle(new THREE.Vector3(Math.cos(TREE.facing), 0, -Math.sin(TREE.facing)).cross(new THREE.Vector3(0, 1, 0)), swing);
      quaternion.premultiply(turn);
      position.copy(ornament.hang).applyQuaternion(quaternion).negate().add(ornament.hook);
    };
  }

  // ---- Branches ------------------------------------------------------------------
  put(new THREE.CylinderGeometry(0.02, 0.042, 2, 14), std({ color: '#4a3120', roughness: 1 }), 0, 1, 0);
  // Keeps the light from showing straight through the middle.
  put(new THREE.ConeGeometry(0.42, 1.76, 24, 1, true), std({ color: '#16301d', roughness: 1 }), 0, 1.22, 0);

  // Never drawn in the room: it fills the gaps between branches for the hover outline.
  const profile = Array.from({ length: 12 }, (_, i) => LOW + ((HIGH - LOW) * i) / 11).map((y) => new THREE.Vector2(reach(y) * 0.95, y));
  put(new THREE.LatheGeometry(profile, 32), std({}), 0, 0, 0).layers.disableAll();

  const needles = std({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const sizes = [0.62, 0.42, 0.24].map((length, i) => ({ length, geometry: spray(length, [15, 10, 6][i], 40 + i), list: [] }));
  const COUNT = 460;
  for (let i = 0; i < COUNT; i++) {
    const k = (i + 0.5) / COUNT;
    const u = 0.35 * (1 - Math.sqrt(1 - k)) + 0.65 * k;
    const y = LOW + (HIGH - LOW) * u;
    const a = i * GOLDEN + (r() - 0.5) * 0.4;
    let length = reach(y) * (0.86 + r() * 0.24);
    const tilt = -0.14 + u * 0.72 + (r() - 0.5) * 0.12;
    // Leave room around the figures.
    const tip = new THREE.Vector3(Math.cos(a) * length, y + Math.sin(tilt) * length, -Math.sin(a) * length).add(root.position);
    for (const ornament of ornaments) if (tip.distanceTo(ornament.middle) < 0.17) length *= 0.72;
    const size = sizes.reduce((best, s) => (Math.abs(s.length - length) < Math.abs(best.length - length) ? s : best));
    size.list.push({ y, a, tilt, scale: length / size.length, roll: (r() - 0.5) * 0.7, tone: 0.72 + r() * 0.5 });
  }
  for (const { geometry, list } of sizes) {
    const mesh = new THREE.InstancedMesh(geometry, needles, list.length);
    list.forEach((b, i) => {
      o.position.set(0, b.y, 0);
      o.rotation.set(b.roll, b.a, b.tilt, 'YZX');
      o.scale.setScalar(b.scale);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.setScalar(b.tone));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }

  // ---- Baubles, beads and lights ---------------------------------------------------
  const clear = (p, gap) => ornaments.every((q) => p.clone().add(root.position).distanceTo(q.middle) > gap);
  const instanced = (geometry, material, points, each) => {
    const mesh = new THREE.InstancedMesh(geometry, material, points.length);
    points.forEach((p, i) => {
      o.position.copy(p);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      each(p, i);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    root.add(mesh);
    return mesh;
  };

  const baubles = [];
  for (let i = 0; i < 58; i++) {
    const y = 0.4 + 1.5 * (i / 58) ** 1.15;
    const p = spot(y, i * GOLDEN * 1.02 + 0.9, -0.015);
    if (clear(p, 0.19)) baubles.push(p);
  }
  const radii = baubles.map((p) => (0.027 + r() * 0.012) * (1.12 - p.y * 0.2));
  const colours = ['#a3181b', '#c9973f', '#e9dfca', '#1f5a5e', '#a3181b', '#c9973f'];
  const shine = std({ roughness: 0.18, metalness: 0.65, envMap: env, envMapIntensity: 0.75 });
  const balls = instanced(new THREE.SphereGeometry(1, 28, 20), shine, baubles, (p, i) => {
    o.position.y -= radii[i] + 0.02;
    o.scale.setScalar(radii[i]);
  });
  baubles.forEach((p, i) => balls.setColorAt(i, c.set(colours[i % colours.length])));
  balls.castShadow = true;
  const brass = std({ color: '#c79a4c', roughness: 0.3, metalness: 1, envMap: env, envMapIntensity: 0.9 });
  instanced(new THREE.CylinderGeometry(0.0065, 0.0075, 0.013, 14), brass, baubles, () => (o.position.y -= 0.017));

  const spiral = (turns, gap, from, to, start, out, sag) => {
    const points = [];
    let k = 0;
    while (k < 1) {
      const y = lerp(from, to, k);
      const a = start + k * turns * Math.PI * 2;
      const p = spot(y, a, out);
      p.y -= Math.abs(Math.sin(a * 2.5)) * sag;
      points.push(p);
      k += gap / (turns * Math.PI * 2 * reach(y));
    }
    return points;
  };
  const beads = spiral(6, 0.021, 0.46, 1.96, 1.2, 0.004, 0.045).filter((p) => clear(p, 0.13));
  const beadMesh = instanced(new THREE.SphereGeometry(0.0075, 10, 8), std({ roughness: 0.6 }), beads, () => {});
  beads.forEach((p, i) => beadMesh.setColorAt(i, c.set(i % 4 ? '#ddc9a2' : '#9d2320')));

  const lights = spiral(9, 0.115, 0.36, 2.02, 0, -0.03, 0.02);
  for (const p of lights) p.add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.05));
  instanced(new THREE.SphereGeometry(0.0062, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffe6ae' }), lights, () => {});
  const halo = texture(paint(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.95)');
    g.addColorStop(0.25, 'rgba(255,255,255,.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }));
  // Three sets that swell in turn, so the tree shimmers a little.
  const glows = [0, 1, 2].map((set) => {
    const points = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(lights.filter((_, i) => i % 3 === set)),
      new THREE.PointsMaterial({ map: halo, color: '#ffb452', size: 0.135, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    root.add(points);
    return points.material;
  });

  const front = spot(1.25, -0.2, 0.75);
  const lamp = new THREE.PointLight('#ffd09a', 2.6, 2.6, 1.3);
  lamp.position.copy(front);
  root.add(lamp);

  // ---- Star, skirt and presents ------------------------------------------------------
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const d = i % 2 ? 0.036 : 0.085;
    star.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  const starMesh = put(new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 2 }), std({
    color: '#e3b04f', roughness: 0.3, metalness: 0.8, emissive: '#ff9a2e', emissiveIntensity: 0.45, envMap: env, envMapIntensity: 0.9,
  }), 0, 2.15, 0);
  starMesh.rotation.y = TREE.facing;
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: '#ffb452', opacity: 0.35, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  starGlow.scale.setScalar(0.5);
  starGlow.position.set(0, 2.15, 0);
  root.add(starGlow);

  const skirt = new THREE.CylinderGeometry(0.09, 0.52, 0.1, 96, 6, true);
  const sp = skirt.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const a = Math.atan2(sp.getZ(i), sp.getX(i));
    const k = 0.5 - sp.getY(i) / 0.1;
    const fold = 1 + Math.sin(a * 14) * 0.035 * k;
    sp.setXYZ(i, sp.getX(i) * fold, sp.getY(i) + Math.sin(a * 14 + 1) * 0.008 * k, sp.getZ(i) * fold);
  }
  skirt.computeVertexNormals();
  put(skirt, std({ color: '#8d2320', roughness: 1, side: THREE.DoubleSide }), 0, 0.066, 0);

  const gift = (x, z, w, h, d, yaw, paper, ribbon, y = 0.012) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    root.add(g);
    put(new RoundedBoxGeometry(w, h, d, 3, 0.008), paper, 0, h / 2, 0, g);
    put(new RoundedBoxGeometry(0.028, h + 0.005, d + 0.005, 2, 0.002), ribbon, 0, h / 2, 0, g);
    put(new RoundedBoxGeometry(w + 0.005, h + 0.005, 0.028, 2, 0.002), ribbon, 0, h / 2, 0, g);
    for (const s of [-1, 1]) {
      const loop = put(new THREE.TorusGeometry(0.026, 0.0085, 10, 28), ribbon, s * 0.026, h + 0.016, 0, g);
      loop.rotation.set(Math.PI / 2 - 0.5, s * 0.5, 0);
      loop.scale.set(1.15, 0.75, 1);
    }
    put(new THREE.SphereGeometry(0.0125, 14, 10), ribbon, 0, h + 0.012, 0, g);
  };
  const satin = (color) => std({ color, roughness: 0.4 });
  const stripes = std({ roughness: 0.7, map: texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = '#e9dfc8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#9d2320';
    for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 11, 256);
  })) });
  const dots = std({ roughness: 0.7, map: texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = '#23483a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#e6d3a3';
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc((i + (j % 2) / 2) * 32 + 8, j * 32 + 16, 4.5, 0, 7);
      ctx.fill();
    }
  })) });
  gift(0.5, 0.5, 0.3, 0.19, 0.24, 0.5, stripes, satin('#2f5a3c'));
  gift(0.1, 0.68, 0.36, 0.13, 0.26, 0.15, dots, satin('#c9973f'));
  gift(-0.36, 0.6, 0.2, 0.26, 0.2, -0.3, std({ color: '#b98a4e', roughness: 0.9 }), satin('#9d2320'));
  gift(0.13, 0.67, 0.16, 0.1, 0.13, 0.7, std({ color: '#d9cbb0', roughness: 0.8 }), satin('#1f5a5e'), 0.145);

  const damp = THREE.MathUtils.damp;
  function update(t, dt, chosen) {
    glows.forEach((g, i) => (g.opacity = 0.62 + 0.26 * Math.sin(t * 1.3 + i * 2.1)));
    lamp.intensity = 2.6 + 0.1 * Math.sin(t * 1.3);
    for (const q of ornaments) {
      q.lift = damp(q.lift, q === chosen ? 1 : 0, 6, dt);
      q.holder.scale.setScalar(1 + q.lift * 0.14);
      if (q.held) continue;
      const swing = Math.sin(t * 1.1 + q.phase) * 0.02 + Math.sin(t * 3.4 + q.phase) * 0.12 * q.lift;
      q.rest(q.holder.position, q.holder.quaternion, swing, Math.sin(t * 0.9 + q.phase) * 0.015);
    }
  }
  update(0, 0.016, null);
  return { root, ornaments, targets, update };
}

const lerp = THREE.MathUtils.lerp;

/** One flat fir branch along +x: a stem and side twigs, all covered in needles. */
function spray(length, twigs, seed) {
  const r = rng(seed);
  const positions = [];
  const normals = [];
  const colors = [];
  const base = new THREE.Color('#2b5c36');
  const tip = new THREE.Color('#7fae63');
  const wood = new THREE.Color('#4a3322');
  const axis = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const triangle = (a, b, e, n, ca, ce) => {
    for (const [p, col] of [[a, ca], [b, ca], [e, ce]]) {
      positions.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
      colors.push(col.r, col.g, col.b);
    }
  };
  const cover = (from, to, gap, size, outer) => {
    axis.subVectors(to, from);
    const len = axis.length();
    axis.normalize();
    u.crossVectors(axis, up).normalize();
    v.crossVectors(u, axis);
    side.copy(u).multiplyScalar(0.0022);
    triangle(from.clone().add(side), from.clone().sub(side), to, up, wood, wood);
    for (let s = 0; s < len; s += gap) {
      const a = r() * Math.PI * 2;
      dir.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a) * 0.75 + 0.15).addScaledVector(axis, 0.75).normalize();
      const p = from.clone().addScaledVector(axis, s);
      const l = size * (0.75 + r() * 0.5);
      side.crossVectors(dir, up).normalize().multiplyScalar(0.0037);
      const n = dir.clone().addScaledVector(up, 0.8).normalize();
      const k = outer * (0.55 + (s / len) * 0.45);
      triangle(p.clone().add(side), p.clone().sub(side), p.clone().addScaledVector(dir, l), n, base, base.clone().lerp(tip, 0.35 + k * 0.65));
    }
  };

  // Droops a little, then lifts at the end.
  const stem = (s) => new THREE.Vector3(s * length, length * (-0.2 * s + 0.2 * s * s * s), 0);
  const SEGMENTS = 5;
  for (let i = 0; i < SEGMENTS; i++) cover(stem(i / SEGMENTS), stem((i + 1) / SEGMENTS), 0.0045, 0.03, (i + 1) / SEGMENTS);
  for (let i = 0; i < twigs; i++) {
    const s = 0.16 + 0.8 * (i / (twigs - 1));
    const l = length * 0.4 * (1 - s * 0.72) + 0.035;
    const a = (i % 2 ? 1 : -1) * (0.85 + r() * 0.25);
    const from = stem(s);
    const to = from.clone().add(new THREE.Vector3(Math.cos(a) * l, l * (r() * 0.16 - 0.06), Math.sin(a) * l));
    cover(from, to, 0.0052, 0.027, 0.4 + s * 0.6);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}
