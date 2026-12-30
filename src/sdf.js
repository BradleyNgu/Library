import * as THREE from 'three';

// Small signed-distance toolkit. Shapes blend into each other like clay, which is
// what makes the dog look like one animal and not a pile of spheres.

export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

export function ellipsoid(x, y, z, cx, cy, cz, rx, ry, rz) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  const dz = (z - cz) / rz;
  const k0 = Math.hypot(dx, dy, dz);
  const k1 = Math.hypot(dx / rx, dy / ry, dz / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

export function capsule(x, y, z, ax, ay, az, bx, by, bz, r) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const pax = x - ax, pay = y - ay, paz = z - az;
  const h = Math.min(1, Math.max(0,
    (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)));
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r;
}

/** Turns a distance function into a smooth mesh (naive surface nets). */
export function meshFromSdf(sdf, min, max, cell, colorAt) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const at = (i, j, k) => i + nx * (j + ny * k);

  // Sample in blocks. A block whose middle is far from the surface gets one value for all of
  // it, which skips most of the volume.
  const field = new Float32Array(nx * ny * nz);
  const B = 8;
  const far = B * cell * Math.sqrt(3);
  const mid = (B - 1) / 2;
  for (let bk = 0; bk < nz; bk += B)
    for (let bj = 0; bj < ny; bj += B)
      for (let bi = 0; bi < nx; bi += B) {
        const d = sdf(min[0] + (bi + mid) * cell, min[1] + (bj + mid) * cell, min[2] + (bk + mid) * cell);
        const close = Math.abs(d) < far;
        for (let k = bk; k < Math.min(bk + B, nz); k++)
          for (let j = bj; j < Math.min(bj + B, ny); j++)
            for (let i = bi; i < Math.min(bi + B, nx); i++)
              field[at(i, j, k)] = close ? sdf(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell) : d;
      }

  const vertexOf = new Int32Array(field.length).fill(-1);
  const positions = [];
  const normals = [];
  const colors = [];
  const corner = (c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
  const edges = [];
  for (let a = 0; a < 8; a++)
    for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);

  const e = cell * 0.5;
  const color = new THREE.Color();
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of edges) {
          const ca = corner(a), cb = corner(b);
          const va = field[at(i + ca[0], j + ca[1], k + ca[2])];
          const vb = field[at(i + cb[0], j + cb[1], k + cb[2])];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += ca[0] + (cb[0] - ca[0]) * t;
          sy += ca[1] + (cb[1] - ca[1]) * t;
          sz += ca[2] + (cb[2] - ca[2]) * t;
          n++;
        }
        if (!n) continue;
        let x = min[0] + (i + sx / n) * cell;
        let y = min[1] + (j + sy / n) * cell;
        let z = min[2] + (k + sz / n) * cell;
        let gx = sdf(x + e, y, z) - sdf(x - e, y, z);
        let gy = sdf(x, y + e, z) - sdf(x, y - e, z);
        let gz = sdf(x, y, z + e) - sdf(x, y, z - e);
        const len = Math.hypot(gx, gy, gz) || 1;
        gx /= len; gy /= len; gz /= len;
        const d = Math.max(-e, Math.min(e, sdf(x, y, z)));
        x -= gx * d; y -= gy * d; z -= gz * d;
        vertexOf[at(i, j, k)] = positions.length / 3;
        positions.push(x, y, z);
        normals.push(gx, gy, gz);
        colorAt(color, x, y, z, gx, gy, gz);
        colors.push(color.r, color.g, color.b);
      }

  const index = [];
  const quad = (inside, a, b, c, d) => {
    if (inside) index.push(a, b, c, a, c, d);
    else index.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const inside = field[at(i, j, k)] < 0;
        const v = (a, b, c) => vertexOf[at(a, b, c)];
        if (inside !== field[at(i + 1, j, k)] < 0)
          quad(inside, v(i, j - 1, k - 1), v(i, j, k - 1), v(i, j, k), v(i, j - 1, k));
        if (inside !== field[at(i, j + 1, k)] < 0)
          quad(inside, v(i - 1, j, k - 1), v(i - 1, j, k), v(i, j, k), v(i, j, k - 1));
        if (inside !== field[at(i, j, k + 1)] < 0)
          quad(inside, v(i - 1, j - 1, k), v(i, j - 1, k), v(i, j, k), v(i - 1, j, k));
      }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  return geometry;
}
