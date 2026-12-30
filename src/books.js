import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, rng, texture } from './textures.js';
import { SHELF } from './room.js';

export const COVER_RATIO = 0.74; // cover width / height, shared with the open album

const ROWS = [3, 2, 1]; // shelf levels that hold books, top one first
const PER_ROW = 8; // a level fills up to here before the next one is used
const GAP = 0.003;
const BOARD = 0.004;
const BULGE = 0.009;

/** Builds one book per country and stands them on the shelf. */
export function createBooks(scene, countries, ornaments) {
  const perRow = Math.max(PER_ROW, Math.ceil(countries.length / ROWS.length));
  const books = [];

  ROWS.forEach((level, rowIndex) => {
    const row = countries.slice(rowIndex * perRow, (rowIndex + 1) * perRow);
    if (!row.length) return;
    const r = rng(level * 101 + 7);
    const sizes = row.map(() => ({ t: 0.088 + r() * 0.028, h: 0.275 + r() * 0.055 }));

    const ornament = ornaments[level];
    let room = SHELF.inner - 0.03;
    let total = sizes.reduce((sum, s) => sum + s.t + GAP, 0);
    if (ornament) {
      ornament.object.visible = total + ornament.width <= room;
      if (ornament.object.visible) room -= ornament.width;
    }
    if (total > room) {
      const k = room / total;
      for (const s of sizes) s.t = s.t * k - GAP * (1 - k);
      total = room;
    }

    const flushRight = ornament?.side === 'left' && ornament.object.visible;
    let x = SHELF.x + (flushRight ? SHELF.inner / 2 - 0.012 - total : -SHELF.inner / 2 + 0.012);
    row.forEach((country, i) => {
      const { t, h } = sizes[i];
      const book = makeBook(country, t, h);
      const d = h * COVER_RATIO;
      book.home = new THREE.Vector3(x + t / 2, SHELF.levels[level] + h / 2, SHELF.front - 0.028 - d / 2 - r() * 0.012);
      book.group.position.copy(book.home);
      // The hit box stays put while the book slides, so hovering never flickers.
      book.hit = new THREE.Mesh(new THREE.BoxGeometry(t + GAP, h, d + 0.05));
      book.hit.position.copy(book.home);
      book.hit.position.z += 0.025;
      book.hit.visible = false;
      book.hit.userData.book = book;
      scene.add(book.group, book.hit);
      books.push(book);
      x += t + GAP;
    });
  });
  return books;
}

function makeBook(country, t, h) {
  const d = h * COVER_RATIO;
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: country.cloth, roughness: 0.82 });
  const paper = new THREE.MeshStandardMaterial({ map: pageEdges(), color: '#e9dcc0', roughness: 1 });
  const spineMat = new THREE.MeshStandardMaterial({
    map: texture(spineCanvas(country, t, h)), roughness: 0.72, side: THREE.DoubleSide,
  });

  const add = (geometry, material) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const spineZ = d / 2 - BULGE;
  const profile = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12 - 0.5;
    profile.push([u * t, BULGE * Math.sqrt(Math.max(0, 1 - (2 * u) ** 2))]);
  }
  const cap = (y, flip) => {
    const shape = new THREE.Shape(profile.map(([px, pz]) => new THREE.Vector2(px, flip ? pz : -pz)));
    return new THREE.ShapeGeometry(shape).rotateX(flip ? Math.PI / 2 : -Math.PI / 2).translate(0, y, spineZ);
  };
  add(mergeGeometries([
    new THREE.BoxGeometry(BOARD, h, d - BULGE).translate(t / 2 - BOARD / 2, 0, -BULGE / 2),
    new THREE.BoxGeometry(BOARD, h, d - BULGE).translate(-t / 2 + BOARD / 2, 0, -BULGE / 2),
    new THREE.BoxGeometry(t, h, 0.004).translate(0, 0, spineZ - 0.002),
    cap(h / 2, false),
    cap(-h / 2, true),
  ].map((g) => g.toNonIndexed())), cloth);

  const spine = new THREE.PlaneGeometry(t, h, 12, 1);
  const p = spine.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, profile[i % 13][1]);
  spine.computeVertexNormals();
  add(spine.translate(0, 0, spineZ), spineMat);

  add(new THREE.BoxGeometry(t - BOARD * 2, h - 0.012, d - BULGE - 0.01).translate(0, 0, -0.002), paper);

  return { country, group, t, h, d, pull: 0, cover: null, coverMesh: null };
}

/** The front cover is only painted when a book is first opened. */
export function ensureCover(book) {
  if (book.cover) return book.cover;
  book.cover = coverCanvas(book.country);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(book.d, book.h),
    new THREE.MeshStandardMaterial({ map: texture(book.cover), roughness: 0.75 }),
  );
  mesh.rotation.y = Math.PI / 2;
  mesh.position.x = book.t / 2 + 0.0006;
  mesh.receiveShadow = true;
  book.group.add(mesh);
  return book.cover;
}

let edges;
function pageEdges() {
  if (edges) return edges;
  const r = rng(3);
  edges = texture(paint(128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      ctx.fillStyle = `rgba(90,60,30,${r() * 0.35})`;
      ctx.fillRect(x, 0, 1, h);
    }
  }));
  return edges;
}

function weave(ctx, w, h, color, seed) {
  const r = rng(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.06)';
    if (r() < 0.5) ctx.fillRect(r() * w, r() * h, 2 + r() * 9, 1);
    else ctx.fillRect(r() * w, r() * h, 1, 2 + r() * 9);
  }
}

function fitText(ctx, text, size, maxWidth) {
  ctx.font = `700 ${size}px "Alegreya SC"`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth) ctx.font = `700 ${(size * maxWidth) / width}px "Alegreya SC"`;
}

function spineCanvas(country, t, h) {
  const H = 768;
  return paint(Math.round((H * t) / h), H, (ctx, w) => {
    weave(ctx, w, H, country.cloth, country.name.length * 13);
    ctx.fillStyle = ctx.strokeStyle = country.foil;
    for (const y of [34, 48, H - 52, H - 38]) ctx.fillRect(0, y, w, y === 34 || y === H - 38 ? 7 : 2.5);
    ctx.fillRect(0, 196, w, 2.5);
    drawMotif(ctx, country.motif, w / 2, 123, w * 0.27);
    ctx.save();
    ctx.translate(w / 2, (198 + H - 52) / 2);
    ctx.rotate(Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitText(ctx, country.name, Math.min(118, w * 0.56), H - 52 - 198 - 50);
    ctx.fillText(country.name, 0, -4);
    ctx.restore();
    // Rounded spine: a little darker where it turns away.
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(0,0,0,.38)');
    g.addColorStop(0.16, 'rgba(0,0,0,0)');
    g.addColorStop(0.84, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.38)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, H);
  });
}

/** Front cover, for the screen or (with `print`) for paper, where the page shape can differ. */
export function coverCanvas(country, { ratio = COVER_RATIO, height = 1200, print = false } = {}) {
  const H = 1200;
  return paint(Math.round(height * ratio), height, (ctx) => {
    ctx.scale(height / H, height / H);
    const w = H * ratio;
    const spine = print ? 0 : 10;
    weave(ctx, w, H, country.cloth, country.name.length * 29);
    ctx.strokeStyle = ctx.fillStyle = country.foil;
    ctx.lineWidth = 7;
    ctx.strokeRect(52 + spine, 52, w - 104 - spine, H - 104);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(68 + spine, 68, w - 136 - spine, H - 136);
    const cx = (w + spine) / 2;
    drawMotif(ctx, country.motif, cx, H * 0.4, w * 0.27);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitText(ctx, country.name, 150, w - 250);
    ctx.fillText(country.name, cx, H * 0.73);
    if (print) return;
    // The groove where the board hinges.
    const g = ctx.createLinearGradient(0, 0, 56, 0);
    g.addColorStop(0, 'rgba(0,0,0,.25)');
    g.addColorStop(0.55, 'rgba(0,0,0,.05)');
    g.addColorStop(0.75, 'rgba(0,0,0,.35)');
    g.addColorStop(0.9, 'rgba(255,255,255,.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 56, H);
  });
}

export function backCoverCanvas(country, { ratio, height }) {
  const H = 1200;
  return paint(Math.round(height * ratio), height, (ctx) => {
    ctx.scale(height / H, height / H);
    weave(ctx, H * ratio, H, country.cloth, country.name.length * 31);
    ctx.strokeStyle = country.foil;
    drawMotif(ctx, country.motif, (H * ratio) / 2, H / 2, 70);
  });
}

/** Whichever of the book's two colours shows up best on paper. */
function inkFor({ cloth, foil }) {
  const light = (hex) => new THREE.Color(hex).getHSL({}).l;
  return light(cloth) < light(foil) ? cloth : foil;
}

export function motifCanvas(country) {
  return paint(600, 600, (ctx) => {
    ctx.strokeStyle = inkFor(country);
    drawMotif(ctx, country.motif, 300, 300, 260);
  });
}

const PLACEHOLDERS = 10;
const standIns = new Map();

/** Stand-in pictures for a country that has none yet: wide and tall ones, mixed. */
export function placeholders(country) {
  if (!standIns.has(country.slug)) {
    const draw = (w, h) => paint(w, h, (ctx) => {
      ctx.fillStyle = '#eee6d4';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = inkFor(country);
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = inkFor(country);
      drawMotif(ctx, country.motif, w / 2, h / 2, 170);
      ctx.lineWidth = 4;
      ctx.setLineDash([22, 16]);
      ctx.strokeRect(36, 36, w - 72, h - 72);
    }).toDataURL('image/jpeg', 0.9);
    const wide = draw(1200, 800);
    const tall = draw(800, 1200);
    const shapes = [wide, tall, tall, wide];
    standIns.set(country.slug, Array.from({ length: PLACEHOLDERS }, (_, i) => ({
      url: shapes[i % shapes.length], caption: `Photo ${i + 1}`, placeholder: true,
    })));
  }
  return standIns.get(country.slug);
}

/** Line drawings stamped in foil. `s` is half the width of the drawing. */
function drawMotif(ctx, motif, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = Math.max(2.5, s * 0.045);
  ctx.lineCap = ctx.lineJoin = 'round';
  const line = (...pts) => {
    ctx.beginPath();
    pts.forEach(([x, y]) => ctx.lineTo(x * s, y * s));
    ctx.stroke();
  };
  const arc = (x, y, r, a = 0, b = Math.PI * 2) => {
    ctx.beginPath();
    ctx.arc(x * s, y * s, r * s, a, b);
    ctx.stroke();
  };
  const curve = (x0, y0, cpx, cpy, x1, y1) => {
    ctx.beginPath();
    ctx.moveTo(x0 * s, y0 * s);
    ctx.quadraticCurveTo(cpx * s, cpy * s, x1 * s, y1 * s);
    ctx.stroke();
  };

  const motifs = {
    peaks() {
      line([-1, 0.6], [-0.3, -0.6], [0.12, 0.12]);
      line([-0.08, 0.6], [0.42, -0.22], [1, 0.6]);
      line([-0.52, -0.22], [-0.36, -0.08], [-0.26, -0.24], [-0.12, -0.06], [-0.06, -0.19]);
      line([-1, 0.6], [1, 0.6]);
      arc(0.56, -0.62, 0.17);
    },
    waves() {
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) arc(-0.75 + i * 0.5, 0.05 + j * 0.24, 0.25, Math.PI, 0);
      arc(0, -0.38, 0.34, Math.PI, 0);
      line([-0.62, -0.38], [0.62, -0.38]);
    },
    sun() {
      arc(0, 0, 0.4);
      arc(0, 0, 0.29);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const far = i % 2 ? 0.72 : 0.95;
        line([Math.cos(a) * 0.53, Math.sin(a) * 0.53], [Math.cos(a) * far, Math.sin(a) * far]);
      }
    },
    arches() {
      for (const [x, r, top] of [[0, 0.38, -0.25], [-0.72, 0.25, 0.05], [0.72, 0.25, 0.05]]) {
        for (const k of [1, 0.72]) {
          arc(x, top, r * k, Math.PI, 0);
          line([x - r * k, top], [x - r * k, 0.75]);
          line([x + r * k, top], [x + r * k, 0.75]);
        }
      }
      line([-1.05, 0.75], [1.05, 0.75]);
    },
    pines() {
      for (const [x, h] of [[0, 1.5], [-0.62, 1.05], [0.62, 1.15]]) {
        const top = 0.6 - h;
        for (let i = 0; i < 3; i++) {
          const y = top + (i * h) / 3.6;
          const w = 0.14 + i * 0.09;
          line([x - w, y + h / 3], [x, y], [x + w, y + h / 3], [x - w, y + h / 3]);
        }
        line([x, top + h * 0.89], [x, 0.75]);
      }
      line([-1, 0.75], [1, 0.75]);
    },
    palms() {
      for (const [x, top, lean] of [[-0.25, -0.5, -0.15], [0.45, -0.1, 0.12]]) {
        curve(x - lean, 0.75, x - lean * 0.6, 0.1, x, top);
        for (const [dx, dy, ex, ey] of [[-0.3, -0.35, -0.6, 0.08], [-0.4, -0.12, -0.45, 0.36], [0.3, -0.35, 0.6, 0.08], [0.4, -0.12, 0.45, 0.36], [0.05, -0.4, 0.3, -0.42], [-0.05, -0.4, -0.3, -0.42]])
          curve(x, top, x + dx, top + dy, x + ex, top + ey);
      }
      curve(-0.95, 0.78, 0, 0.62, 0.95, 0.78);
    },
    dunes() {
      line([-0.75, 0.2], [-0.2, -0.65], [0.35, 0.2], [-0.75, 0.2]);
      line([-0.2, -0.65], [0.02, 0.2]);
      line([0.25, 0.04], [0.52, -0.3], [0.88, 0.2], [0.35, 0.2]);
      curve(-1, 0.45, -0.4, 0.2, 0.1, 0.45);
      curve(0.1, 0.45, 0.55, 0.65, 1, 0.38);
      curve(-1, 0.72, -0.3, 0.5, 0.3, 0.72);
      curve(0.3, 0.72, 0.65, 0.84, 1, 0.66);
    },
    blossom() {
      const flower = (x, y, r) => {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          arc(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.42, a - 2.05, a + 2.05);
        }
        arc(x, y, r * 0.16);
      };
      curve(-1, 0.8, -0.3, 0.45, 0.05, -0.05);
      curve(-0.42, 0.44, 0.2, 0.5, 0.6, 0.35);
      flower(0.16, -0.38, 0.45);
      flower(0.72, 0.28, 0.3);
      flower(-0.6, 0.02, 0.3);
    },
  };
  (motifs[motif] ?? motifs.sun)();
  ctx.restore();
}
