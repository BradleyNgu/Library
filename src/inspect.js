import * as THREE from 'three';
import { tween } from './tween.js';

const { clamp, damp, degToRad } = THREE.MathUtils;

/** Holds one ornament in front of the camera, where it can be turned and zoomed. */
export function createInspector(camera, canvas, headlamp, reducedMotion) {
  // Darkens the room behind the ornament.
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: '#0a0705', transparent: true, opacity: 0, depthWrite: false }),
  );
  veil.position.z = -1.1;
  veil.renderOrder = 10;
  veil.visible = false;
  camera.add(veil);

  let held = null;
  let active = false; // accepts input
  let k = 0; // 0 on the tree, 1 in hand
  let touched = false;
  const angle = { yaw: 0, pitch: 0, yawSpeed: 0, pitchSpeed: 0 };
  let zoom = 1;
  let zoomTo = 1;

  const fromPosition = new THREE.Vector3();
  const fromTurn = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler();

  async function take(ornament) {
    held = ornament;
    held.held = true;
    fromPosition.copy(held.holder.position);
    fromTurn.copy(held.holder.quaternion);
    Object.assign(angle, { yaw: held.yaw - 0.25, pitch: 0.1, yawSpeed: 0, pitchSpeed: 0 });
    zoom = zoomTo = 1;
    touched = reducedMotion.matches;
    veil.visible = true;
    await tween(1000, (v) => (k = v));
    active = true;
  }

  async function putBack() {
    active = false;
    fingers.clear();
    held.rest(fromPosition, fromTurn);
    await tween(850, (v) => (k = 1 - v));
    held.held = false;
    held = null;
    veil.visible = false;
  }

  function update(dt) {
    if (!held) return;
    if (!touched) angle.yaw += dt * 0.4;
    if (!fingers.size) {
      // Keeps spinning for a moment after you let go.
      angle.yaw += angle.yawSpeed * dt;
      angle.pitch += angle.pitchSpeed * dt;
      angle.yawSpeed = damp(angle.yawSpeed, 0, 3, dt);
      angle.pitchSpeed = damp(angle.pitchSpeed, 0, 3, dt);
    }
    angle.pitch = clamp(angle.pitch, -1.3, 1.3);
    zoom = damp(zoom, zoomTo, 10, dt);

    const t = Math.tan(degToRad(camera.fov / 2));
    const distance = (held.radius * 1.28) / (t * Math.min(1, camera.aspect)) / zoom;
    position.set(0, distance * t * 0.12, -distance).applyQuaternion(camera.quaternion).add(camera.position);
    rotation.setFromEuler(euler.set(angle.pitch, angle.yaw, 0, 'XYZ')).premultiply(camera.quaternion);
    held.holder.position.lerpVectors(fromPosition, position, k);
    held.holder.quaternion.slerpQuaternions(fromTurn, rotation, k);

    veil.material.opacity = k * 0.8;
    headlamp.position.set(0.3, 0.34, 0.1);
    headlamp.intensity = k * 0.75;
  }

  // ---- Turning and zooming ------------------------------------------------------

  const fingers = new Map();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const setZoom = (v) => (zoomTo = clamp(v, 0.75, 2));

  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, time: e.timeStamp });
    touched = true;
    angle.yawSpeed = angle.pitchSpeed = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = fingers.get(e.pointerId);
    if (!active || !last) return;
    const now = { x: e.clientX, y: e.clientY, time: e.timeStamp };
    if (fingers.size === 2) {
      const before = spread();
      fingers.set(e.pointerId, now);
      setZoom(zoomTo * (spread() / Math.max(before, 1)));
      return;
    }
    fingers.set(e.pointerId, now);
    const dx = (now.x - last.x) * 0.009;
    const dy = (now.y - last.y) * 0.009;
    const seconds = Math.max(0.008, (now.time - last.time) / 1000);
    angle.yaw += dx;
    angle.pitch += dy;
    angle.yawSpeed = clamp(dx / seconds, -6, 6);
    angle.pitchSpeed = clamp(dy / seconds, -4, 4);
  });
  const release = (e) => {
    const last = fingers.get(e.pointerId);
    // Held still before letting go: no spin.
    if (last && e.timeStamp - last.time > 80) angle.yawSpeed = angle.pitchSpeed = 0;
    fingers.delete(e.pointerId);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    if (!active) return;
    e.preventDefault();
    setZoom(zoomTo * Math.exp(-e.deltaY * 0.0012));
  }, { passive: false });

  function key(name) {
    const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[name];
    if (turn) {
      touched = true;
      angle.yawSpeed = turn[0] * 2.2;
      angle.pitchSpeed = turn[1] * 1.6;
    } else if (name === '+' || name === '=') setZoom(zoomTo * 1.2);
    else if (name === '-') setZoom(zoomTo / 1.2);
    else return false;
    return true;
  }

  return { take, putBack, update, key, get dragging() { return fingers.size > 0; }, get angle() { return angle.yaw; } };
}
