import '@fontsource/alegreya/latin-400.css';
import '@fontsource/alegreya/latin-400-italic.css';
import '@fontsource/alegreya/latin-700.css';
import '@fontsource/alegreya-sc/latin-700.css';
import '@fontsource/alegreya-sc/latin-ext-700.css';

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Album } from './album.js';
import { createBooks, ensureCover, placeholders } from './books.js';
import { countries } from './countries.js';
import { createDesk, DESK } from './desk.js';
import { createDesktop } from './desktop.js';
import { createDog } from './dog.js';
import { createInspector } from './inspect.js';
import { createOutline } from './outline.js';
import { photosFor } from './photos.js';
import { createPrinter } from './print.js';
import { createRoom, SHELF } from './room.js';
import { createTree, TREE } from './tree.js';
import { out, tick, tween } from './tween.js';

const { damp, degToRad, lerp } = THREE.MathUtils;
const $ = (id) => document.getElementById(id);

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = $('scene');
const ui = {
  toShelf: $('to-shelf'),
  toTree: $('to-tree'),
  toDesk: $('to-desk'),
  desktop: $('desktop'),
  toRoom: $('to-room'),
  ornaments: $('ornament-list'),
  inspect: $('inspect'),
  label: $('label'),
  list: $('book-list'),
};

// room -> shelf -> book, or room -> tree -> ornament, or room -> desk.
// 'moving' blocks input while something is animating.
let mode = 'moving';
let hovered = null; // 'dog' | 'shelf' | 'tree' | 'desk' | a book | an ornament
let focused = null; // book or ornament chosen with the keyboard
let pointed = null; // ornament whose button is under the cursor
let openBook = null;
let openOrnament = null;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (error) {
  document.body.classList.add('no-webgl');
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d0a08');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.13;

const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 20);
const headlamp = new THREE.PointLight('#ffe2bd', 0, 3, 1.2);
camera.add(headlamp);
scene.add(camera);

// Spines are painted on canvas, which needs the lettering loaded first.
await Promise.all([
  document.fonts.load('700 40px "Alegreya SC"', 'Peru'),
  document.fonts.load('700 40px "Alegreya SC"', 'ğő'),
]).catch(() => {});

const room = createRoom(scene);
const dog = createDog();
dog.root.position.set(-0.52, 0.01, -1.42);
scene.add(dog.root);
const shelved = countries.filter((c) => c.shelved || photosFor(c.slug).length);
const books = createBooks(scene, shelved, room.ornaments);
const album = new Album();
const printer = createPrinter();
const tree = createTree(scene);
const inspector = createInspector(camera, canvas, headlamp, reducedMotion);
const desk = createDesk(scene);
const desktop = createDesktop({ onTab: desk.show, onClose: () => mode === 'desk' && travel('room') });

const hitBox = (w, h, d, x, y, z, name) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  m.position.set(x, y, z);
  m.visible = false;
  m.userData.name = name;
  scene.add(m);
  return m;
};
const roomTargets = [
  hitBox(SHELF.width + 0.1, SHELF.height, SHELF.depth + 0.1, SHELF.x, SHELF.height / 2, SHELF.back + SHELF.depth / 2, 'shelf'),
  hitBox(0.75, 0.45, 0.75, -0.5, 0.24, -1.4, 'dog'),
  hitBox(1.05, TREE.height, 1.05, TREE.x, TREE.height / 2, TREE.z, 'tree'),
  hitBox(DESK.depth, 1.32, DESK.width, DESK.x, 0.66, DESK.z, 'desk'),
];
const bookTargets = books.map((b) => b.hit);
const visuals = { dog: dog.root, shelf: room.shelf, tree: tree.root, desk: desk.root };
const outline = createOutline(renderer, scene, camera);

// ---- Camera -----------------------------------------------------------------

const poses = {
  room() {
    const aspect = innerWidth / innerHeight;
    // Narrow windows get a wider lens so the tree, fire, shelf and desk still fit.
    const wide = 2 * Math.atan(Math.tan(degToRad(45)) / aspect);
    return {
      pos: new THREE.Vector3(0.05, 1.14, 2.15),
      look: new THREE.Vector3(aspect < 1.3 ? -0.3 : 0.48, 0.74, -2.93),
      fov: Math.min(76, Math.max(50, THREE.MathUtils.radToDeg(wide))),
      yaw: aspect < 1.3 ? 0.6 : 0.09,
      pitch: 0.08,
    };
  },
  shelf() {
    const fov = 40;
    const t = Math.tan(degToRad(fov / 2));
    const distance = Math.max(1.42 / 2 / t, 1.5 / 2 / (t * (innerWidth / innerHeight)));
    const z = SHELF.front + distance;
    return {
      pos: new THREE.Vector3(SHELF.x, 1.08, z),
      look: new THREE.Vector3(SHELF.x, 1.06, SHELF.front),
      fov,
      yaw: 0.035,
      pitch: 0.025,
    };
  },
  tree() {
    const aspect = innerWidth / innerHeight;
    const fov = aspect < 1 ? 58 : 40;
    const t = Math.tan(degToRad(fov / 2));
    // In narrower windows the ornament buttons sit below the tree, so leave room for them.
    const [height, middle] = aspect < 1.5 ? [2.95, 0.9] : [2.7, 1.0];
    const distance = Math.max(height / 2 / t, 1.6 / 2 / (t * aspect));
    return {
      pos: new THREE.Vector3(TREE.x + Math.sin(TREE.facing) * distance, 1.12, TREE.z + Math.cos(TREE.facing) * distance),
      look: new THREE.Vector3(TREE.x, middle, TREE.z),
      fov,
      yaw: 0.05,
      pitch: 0.035,
    };
  },
  desk() {
    // Straight in front of the monitor and perfectly still, so the real page can lie exactly over it.
    const { height, centre, normal } = desk.screen;
    const fov = 40;
    const above = 80; // room for the way back
    const below = 32;
    const pixels = Math.min(innerHeight - above - below, ((innerWidth - 64) * 9) / 16);
    const distance = (height * innerHeight) / (2 * Math.tan(degToRad(fov / 2)) * pixels);
    const look = centre.clone();
    look.y += ((above - below) / 2) * (height / pixels);
    return { pos: look.clone().addScaledVector(normal, distance), look, fov, yaw: 0, pitch: 0 };
  },
};

/** Where the monitor's screen is in the window, in whole CSS pixels and never smaller than what is drawn. */
function screenRect() {
  const [a, b] = desk.screen.corners.map((corner) => corner.clone().project(camera));
  const left = Math.floor(((a.x + 1) / 2) * innerWidth) - 1;
  const top = Math.floor(((1 - a.y) / 2) * innerHeight) - 1;
  const right = Math.ceil(((b.x + 1) / 2) * innerWidth) + 1;
  const bottom = Math.ceil(((1 - b.y) / 2) * innerHeight) + 1;
  return { left, top, width: right - left, height: bottom - top };
}

let place = 'room';
let skipped = 0; // frames not drawn since the last one, see frame()
const rig = poses.room();
const sway = { x: 0, y: 0 };
const pointer = { x: 0, y: 0, inside: false };

function applyCamera() {
  camera.fov = rig.fov;
  camera.aspect = innerWidth / innerHeight;
  camera.position.copy(rig.pos);
  camera.lookAt(rig.look);
  camera.rotateY(-sway.x * rig.yaw);
  camera.rotateX(sway.y * rig.pitch);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  outline.resize();
  Object.assign(rig, poses[place]());
  applyCamera();
  if (mode === 'desk') desktop.place(screenRect());
  skipped = Infinity;
  if (openBook) openBook.group.position.copy(readingSpot(openBook));
}
addEventListener('resize', resize);

async function travel(to) {
  if (place === 'desk') desktop.close();
  setMode('moving');
  place = to;
  const a = { pos: rig.pos.clone(), look: rig.look.clone(), fov: rig.fov, yaw: rig.yaw, pitch: rig.pitch };
  const b = poses[to]();
  const lightFrom = room.reading.intensity;
  const lightTo = to === 'shelf' ? 7.5 : 0;
  const moveTo = (k) => {
    rig.pos.lerpVectors(a.pos, b.pos, k);
    rig.look.lerpVectors(a.look, b.look, k);
    for (const key of ['fov', 'yaw', 'pitch']) rig[key] = lerp(a[key], b[key], k);
    room.reading.intensity = lerp(lightFrom, lightTo, k);
  };
  if (reducedMotion.matches) {
    // Fade between the two views instead of flying across the room.
    canvas.style.transition = 'none';
    await tween(300, (k) => (canvas.style.opacity = 1 - k));
    moveTo(1);
    await tween(400, (k) => (canvas.style.opacity = k));
  } else {
    await tween(1700, moveTo);
  }
  setMode(to);
  if (to === 'desk') {
    applyCamera();
    desktop.open(screenRect());
  }
}

// ---- Taking a book off the shelf --------------------------------------------

/** Where the closed book must float to cover the same pixels as the album's cover. */
function readingSpot(book) {
  const pose = poses.shelf();
  const distance = (book.h * innerHeight) / (2 * Album.pageHeight() * Math.tan(degToRad(pose.fov / 2)));
  const forward = pose.look.clone().sub(pose.pos).normalize();
  return pose.pos.clone().addScaledVector(forward, distance + book.t / 2);
}

async function takeBook(book) {
  setMode('moving');
  openBook = book;
  const cover = ensureCover(book);
  headlamp.position.set(0, 0, 0);
  const { position, rotation } = book.group;

  const z0 = position.z;
  const tilt0 = rotation.x;
  const zOut = book.home.z + SHELF.depth;
  await tween(420, (k) => {
    position.z = lerp(z0, zOut, k);
    rotation.x = lerp(tilt0, 0, k);
  }, out);

  const from = position.clone();
  await tween(900, (k) => {
    position.lerpVectors(from, readingSpot(book), k);
    rotation.y = (-Math.PI / 2) * k;
    rotation.z = Math.sin(k * Math.PI) * 0.06;
    headlamp.intensity = k * 0.9;
  });
  const own = photosFor(book.country.slug);
  await album.open(book.country, cover, own.length ? own : placeholders(book.country));
  book.group.visible = false;
  setMode('book');
}

async function returnBook() {
  const book = openBook;
  setMode('moving');
  await album.shut();
  book.group.visible = true;
  const { position, rotation } = book.group;
  position.copy(readingSpot(book));
  album.hide();

  const from = position.clone();
  const front = book.home.clone();
  front.z += SHELF.depth;
  await tween(850, (k) => {
    position.lerpVectors(from, front, k);
    rotation.y = (-Math.PI / 2) * (1 - k);
    headlamp.intensity = (1 - k) * 0.9;
  });
  await tween(380, (k) => {
    position.z = lerp(front.z, book.home.z, k);
  });
  book.pull = 0;
  openBook = null;
  setMode('shelf');
  if (focused === book) buttonFor.get(book).focus({ preventScroll: true });
}

// ---- Taking an ornament off the tree ----------------------------------------

async function takeOrnament(ornament) {
  setMode('moving');
  openOrnament = ornament;
  ui.inspect.querySelector('h2').textContent = ornament.name;
  await inspector.take(ornament);
  setMode('ornament');
  ui.inspect.querySelector('button').focus({ preventScroll: true });
}

async function hangOrnament() {
  const ornament = openOrnament;
  setMode('moving');
  await inspector.putBack();
  openOrnament = null;
  setMode('tree');
  if (focused === ornament) buttonFor.get(ornament).focus({ preventScroll: true });
}

// ---- Input ------------------------------------------------------------------

const buttonFor = new Map();
for (const ornament of tree.ornaments) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pill';
  button.textContent = ornament.name;
  button.addEventListener('click', () => mode === 'tree' && takeOrnament(ornament));
  button.addEventListener('focus', () => (focused = ornament));
  button.addEventListener('blur', () => mode === 'tree' && (focused = null));
  button.addEventListener('pointerenter', () => (pointed = ornament));
  button.addEventListener('pointerleave', () => (pointed = null));
  buttonFor.set(ornament, button);
  ui.ornaments.append(button);
}
for (const book of books) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = book.country.name;
  button.addEventListener('click', () => mode === 'shelf' && takeBook(book));
  button.addEventListener('focus', () => (focused = book));
  button.addEventListener('blur', () => mode === 'shelf' && (focused = null));
  buttonFor.set(book, button);
  const item = document.createElement('li');
  item.append(button);
  ui.list.append(item);
}

function setMode(next) {
  mode = next;
  document.body.dataset.mode = next;
  ui.toShelf.inert = next !== 'room';
  ui.toTree.inert = next !== 'room';
  ui.toDesk.inert = next !== 'room';
  ui.toRoom.inert = next !== 'shelf' && next !== 'tree' && next !== 'desk';
  ui.desktop.inert = next !== 'desk';
  ui.ornaments.inert = next !== 'tree';
  ui.inspect.inert = next !== 'ornament';
  ui.list.inert = next !== 'shelf';
  hovered = null;
}

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick() {
  const targets = { room: roomTargets, shelf: bookTargets, tree: tree.targets }[mode];
  if (!pointer.inside || !targets) return null;
  ray.setFromCamera(ndc.set(pointer.x, pointer.y), camera);
  const hit = ray.intersectObjects(targets, false)[0]?.object.userData;
  return hit ? (hit.book ?? hit.ornament ?? hit.name) : null;
}

function movePointer(e) {
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = 1 - (e.clientY / innerHeight) * 2;
  pointer.inside = true;
}
let pressed = null;
canvas.addEventListener('pointermove', movePointer);
canvas.addEventListener('pointerleave', () => (pointer.inside = false));
canvas.addEventListener('pointerdown', (e) => {
  movePointer(e);
  pressed = [e.clientX, e.clientY];
});
canvas.addEventListener('pointerup', (e) => {
  const still = pressed && Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) < 10;
  pressed = null;
  if (!still) return;
  movePointer(e);
  const target = pick();
  if (e.pointerType !== 'mouse') pointer.inside = target === 'dog';
  if (target === 'shelf' || target === 'tree' || target === 'desk') travel(target);
  else if (target?.country) takeBook(target);
  else if (target?.holder) takeOrnament(target);
});

ui.toShelf.addEventListener('click', () => mode === 'room' && travel('shelf'));
ui.toTree.addEventListener('click', () => mode === 'room' && travel('tree'));
ui.toDesk.addEventListener('click', () => mode === 'room' && travel('desk'));
ui.toRoom.addEventListener('click', () => (mode === 'shelf' || mode === 'tree' || mode === 'desk') && travel('room'));
ui.inspect.querySelector('button').addEventListener('click', () => mode === 'ornament' && hangOrnament());
album.close.addEventListener('click', () => mode === 'book' && returnBook());
album.root.querySelector('.print-book').addEventListener('click', () => mode === 'book' && printer.open(openBook.country, album.photos));
album.root.querySelector('.scrim').addEventListener('click', () => mode === 'book' && returnBook());

addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (mode === 'book') {
    if (e.key === 'ArrowRight') album.turn(1);
    if (e.key === 'ArrowLeft') album.turn(-1);
    if (e.key === 'Escape') returnBook();
  } else if (mode === 'ornament') {
    if (e.key === 'Escape') hangOrnament();
    else if (inspector.key(e.key)) e.preventDefault();
  } else if ((mode === 'shelf' || mode === 'tree' || mode === 'desk') && e.key === 'Escape') travel('room');
});

// ---- Frame loop -------------------------------------------------------------

function describe(book) {
  const n = photosFor(book.country.slug).length;
  return `${book.country.name}${n ? `, ${n} ${n === 1 ? 'picture' : 'pictures'}` : ''}`;
}

function hoverObject() {
  if (typeof hovered === 'string') return visuals[hovered];
  if (hovered?.group) return hovered.group;
  if (hovered?.holder) return hovered.holder;
  if (mode === 'shelf' && focused?.group) return focused.group;
  if (mode === 'tree' && (pointed ?? focused)?.holder) return (pointed ?? focused).holder;
}

let time = 0;
const timer = new THREE.Timer();
timer.connect(document);
function frame(now) {
  timer.update(now);
  // The first frame can carry a timestamp from before the timer started, so never go backwards.
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.05);
  time += dt;
  tick(dt);

  hovered = pick();
  const chosen = mode === 'shelf' ? (hovered ?? focused) : null;
  const chosenOrnament = mode === 'tree' ? (hovered ?? pointed ?? focused) : null;
  if (mode === 'ornament') canvas.style.cursor = inspector.dragging ? 'grabbing' : 'grab';
  else canvas.style.cursor = hovered ? 'pointer' : '';

  const settle = mode === 'room' || mode === 'shelf' || mode === 'tree';
  sway.x = damp(sway.x, settle ? pointer.x : 0, 3.2, dt);
  sway.y = damp(sway.y, settle ? pointer.y : 0, 3.2, dt);
  applyCamera();

  for (const book of books) {
    if (book === openBook) continue;
    book.pull = damp(book.pull, book === chosen ? 1 : 0, 11, dt);
    book.group.position.z = book.home.z + book.pull * 0.105;
    book.group.rotation.x = book.pull * 0.13;
  }

  // The lamp over the shelf warms up when you look towards it.
  if (mode === 'room') room.reading.intensity = damp(room.reading.intensity, hovered === 'shelf' ? 6 : 0, 5, dt);

  const text = chosen ? describe(chosen) : '';
  if (ui.label.textContent !== text && text) ui.label.textContent = text;
  ui.label.classList.toggle('on', Boolean(text));

  for (const ornament of tree.ornaments) buttonFor.get(ornament).classList.toggle('on', ornament === chosenOrnament);

  room.update(time, dt);
  tree.update(time, dt, chosenOrnament);
  inspector.update(dt);
  dog.update(time, dt, hovered === 'dog');
  // At the desk only a strip of wall shows, so leave the graphics card to the websites.
  if (mode === 'desk' && ++skipped < 4) return;
  skipped = 0;
  renderer.render(scene, camera);
  outline.draw(hoverObject());
}

resize();
renderer.compile(scene, camera);
renderer.setAnimationLoop(frame);
setMode('room');
document.body.classList.add('ready');
