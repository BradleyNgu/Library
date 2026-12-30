const active = new Set();

export const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const out = (t) => 1 - (1 - t) ** 3;

/** Calls fn(0..1) over `ms`, resolves when finished. Driven by tick() from the render loop. */
export function tween(ms, fn, ease = inOut) {
  return new Promise((resolve) => {
    active.add({ time: 0, ms, fn, ease, resolve });
  });
}

export function tick(dt) {
  for (const t of active) {
    t.time += dt * 1000;
    const k = Math.min(t.time / t.ms, 1);
    t.fn(t.ease(k));
    if (k === 1) {
      active.delete(t);
      t.resolve();
    }
  }
}
