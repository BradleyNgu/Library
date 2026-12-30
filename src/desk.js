import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, foliage } from './room.js';
import { address, icons, sites } from './sites.js';
import { noise, paint, texture, wood } from './textures.js';

export const DESK = { x: 2.83, z: -1.33, width: 1.36, depth: 0.62, height: 0.74 };

const SCREEN = { width: 0.74, height: (0.74 * 9) / 16 };

/** A desk against the right wall with a computer on it. The monitor shows the browser. */
export function createDesk(scene) {
  // Inside this group +z points out of the wall and +x is to the right when you sit at the desk.
  const root = new THREE.Group();
  root.position.set(DESK.x, 0, DESK.z);
  root.rotation.y = -Math.PI / 2;
  scene.add(root);

  const put = (geometry, material, x, y, z, parent = root) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const top = std({ map: texture(wood({ base: [128, 82, 50], seed: 14 }), { repeat: [1, 1] }), roughness: 0.5 });
  const iron = std({ color: '#1d1a18', roughness: 0.55, metalness: 0.5 });
  const brass = std({ color: '#b98c46', roughness: 0.32, metalness: 0.9 });
  const plastic = std({ color: '#26282b', roughness: 0.55 });

  // ---- Desk ------------------------------------------------------------------
  const { width: W, depth: D, height: H } = DESK;
  put(box(W, 0.035, D), top, 0, H - 0.0175, 0);
  put(box(W - 0.12, 0.09, 0.02), top, 0, H - 0.08, D / 2 - 0.06);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) put(box(0.035, H - 0.035, 0.035), iron, x * (W / 2 - 0.05), (H - 0.035) / 2, z * (D / 2 - 0.05));
    put(box(0.025, 0.025, D - 0.12), iron, x * (W / 2 - 0.05), 0.1, 0);
  }
  put(new THREE.SphereGeometry(0.012, 16, 12), brass, 0, H - 0.08, D / 2 - 0.04);

  // ---- Monitor ---------------------------------------------------------------
  const monitor = new THREE.Group();
  monitor.position.set(0, H, -0.13);
  monitor.rotation.y = 0.14; // turned a little towards your chair
  root.add(monitor);
  const middle = 0.13 + SCREEN.height / 2;
  put(new RoundedBoxGeometry(0.26, 0.012, 0.18, 3, 0.005), plastic, 0, 0.006, -0.01, monitor);
  put(box(0.05, 0.24, 0.02), plastic, 0, 0.12, -0.05, monitor);
  put(new RoundedBoxGeometry(SCREEN.width + 0.024, SCREEN.height + 0.03, 0.028, 4, 0.008), plastic, 0, middle - 0.003, -0.015, monitor);
  const canvas = paint(1600, 900, () => {});
  const map = texture(canvas);
  const screen = put(
    new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }),
    0, middle, 0.0005, monitor,
  );
  screen.castShadow = false;

  // ---- Things on the desk ----------------------------------------------------
  const mat = std({ color: '#5a3522', roughness: 0.7, bumpMap: texture(noise(128, 5), { repeat: [4, 2], color: false }), bumpScale: 0.4 });
  put(new RoundedBoxGeometry(0.78, 0.004, 0.27, 2, 0.002), mat, 0.05, H + 0.002, 0.15);
  put(new RoundedBoxGeometry(0.42, 0.014, 0.135, 3, 0.005), plastic, -0.05, H + 0.011, 0.15);
  const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.0235, 0.009, 0.0205, 2, 0.003), std({ roughness: 0.6 }), 15 * 5);
  const o = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < keys.count; i++) {
    const column = i % 15;
    const row = Math.floor(i / 15);
    o.position.set(-0.05 + (column - 7) * 0.027, H + 0.021, 0.15 + (row - 2) * 0.0245);
    o.updateMatrix();
    keys.setMatrixAt(i, o.matrix);
    keys.setColorAt(i, tint.set(column === 0 && row === 0 ? '#a63a32' : column === 0 || column > 12 ? '#7d8a80' : '#d9cfb8'));
  }
  root.add(keys);
  const mouse = put(new THREE.SphereGeometry(1, 28, 18), std({ color: '#d9cfb8', roughness: 0.5 }), 0.29, H + 0.006, 0.16);
  mouse.scale.set(0.03, 0.026, 0.05);

  const pot = put(new THREE.CylinderGeometry(0.05, 0.04, 0.085, 32), std({ color: '#d9cdb6', roughness: 0.6 }), -0.55, H + 0.0425, -0.12);
  const leaves = foliage({ stems: 13, length: 0.17, spread: 0.6, droop: 0.18, leaf: 0.026, color: '#4f7346', seed: 31 });
  leaves.position.y = 0.04;
  pot.add(leaves);

  const lamp = new THREE.Group();
  lamp.position.set(0.55, H, -0.16);
  root.add(lamp);
  put(new THREE.CylinderGeometry(0.06, 0.066, 0.016, 32), brass, 0, 0.008, 0, lamp);
  put(new THREE.CylinderGeometry(0.007, 0.007, 0.4, 12), brass, 0, 0.21, 0, lamp);
  put(new THREE.CylinderGeometry(0.055, 0.095, 0.12, 40, 1, true), std({
    color: '#2f5a4a', emissive: '#ffb765', emissiveIntensity: 0.16, roughness: 0.7, side: THREE.DoubleSide,
  }), 0, 0.42, 0, lamp);
  put(new THREE.SphereGeometry(0.026, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe2ae' }), 0, 0.4, 0, lamp).castShadow = false;
  const light = new THREE.PointLight('#ffc98f', 1.5, 2.8, 1.5);
  light.position.set(0.42, H + 0.36, 0.16);
  root.add(light);

  // The computer itself, under the desk.
  const tower = new THREE.Group();
  tower.position.set(0.45, 0, -0.04);
  root.add(tower);
  put(new RoundedBoxGeometry(0.19, 0.42, 0.4, 3, 0.012), plastic, 0, 0.22, 0, tower);
  put(box(0.15, 0.36, 0.004), iron, 0, 0.22, 0.2, tower);
  put(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 16), new THREE.MeshBasicMaterial({ color: '#ffd9a0' }), 0.06, 0.41, 0.202, tower).rotation.x = Math.PI / 2;

  // ---- Stool -----------------------------------------------------------------
  const stool = new THREE.Group();
  stool.position.set(-0.12, 0, 0.42);
  root.add(stool);
  put(new THREE.CylinderGeometry(0.17, 0.165, 0.035, 48), top, 0, 0.45, 0, stool);
  put(new THREE.CylinderGeometry(0.155, 0.165, 0.035, 48), std({ color: '#7a3b2e', roughness: 1 }), 0, 0.483, 0, stool);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const leg = put(new THREE.CylinderGeometry(0.012, 0.016, 0.45, 12), top, Math.cos(a) * 0.14, 0.222, Math.sin(a) * 0.14, stool);
    leg.rotation.set(Math.sin(a) * -0.12, 0, Math.cos(a) * 0.12);
  }

  // ---- What the monitor shows --------------------------------------------------
  let active = 0;
  const pictures = sites.map((site) => {
    const image = new Image();
    image.onload = draw;
    image.src = site.preview;
    return image;
  });
  function draw() {
    drawBrowser(canvas.getContext('2d'), active, pictures[active]);
    map.needsUpdate = true;
  }
  draw();

  root.updateMatrixWorld(true);
  const centre = screen.getWorldPosition(new THREE.Vector3());
  const normal = screen.getWorldDirection(new THREE.Vector3());
  const corners = [[-1, 1], [1, -1]].map(([x, y]) =>
    screen.localToWorld(new THREE.Vector3((x * SCREEN.width) / 2, (y * SCREEN.height) / 2, 0)));

  return {
    root,
    screen: { ...SCREEN, centre, normal, corners },
    show(index) {
      active = index;
      draw();
    },
  };
}

/** The same browser window as #desktop in the page, painted for the monitor. */
function drawBrowser(ctx, active, picture) {
  const W = 1600;
  const H = 900;
  const BAR = 46;
  ctx.fillStyle = '#1f2023';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'middle';
  ctx.font = '19px "Segoe UI", system-ui, sans-serif';
  sites.forEach((site, i) => {
    const x = 12 + i * 292;
    if (i === active) {
      ctx.fillStyle = '#3b3c40';
      ctx.beginPath();
      ctx.roundRect(x, 8, 284, BAR, [12, 12, 0, 0]);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x + 16, 17);
    ctx.scale(1.3, 1.3);
    for (const [color, path] of icons[site.icon] ?? icons.globe) {
      ctx.fillStyle = color;
      ctx.fill(new Path2D(path), 'evenodd');
    }
    ctx.restore();
    ctx.fillStyle = i === active ? '#e8eaed' : '#b4b8bd';
    ctx.fillText(site.title, x + 48, 28, 220);
  });
  ctx.fillStyle = '#3b3c40';
  ctx.fillRect(0, BAR, W, BAR);
  ctx.fillStyle = '#26272a';
  ctx.beginPath();
  ctx.roundRect(60, BAR + 6, W - 76, BAR - 12, 17);
  ctx.fill();
  ctx.fillStyle = '#e8eaed';
  ctx.fillText(address(sites[active]), 82, BAR * 1.5 + 1);
  ctx.strokeStyle = '#c4c7cc';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(30, BAR * 1.5, 9, 0.2, 5.3);
  ctx.stroke();

  if (!picture?.complete || !picture.naturalWidth) return;
  const h = H - BAR * 2;
  const k = Math.max(W / picture.naturalWidth, h / picture.naturalHeight);
  const sw = W / k;
  const sh = h / k;
  ctx.drawImage(picture, (picture.naturalWidth - sw) / 2, (picture.naturalHeight - sh) / 2, sw, sh, 0, BAR * 2, W, h);
}
