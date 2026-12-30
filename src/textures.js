import * as THREE from 'three';

// All surfaces are painted on canvases at startup, so there are no image files to ship.

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

export function texture(canvas, { repeat, color = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

const shade = ([r, g, b], k, a = 1) =>
  `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)},${a})`;

/** Grain runs along u. One tile covers one metre. */
export function wood({ base, planks = 1, seed = 1, size = 1024, contrast = 1 }) {
  const r = rng(seed);
  return paint(size, size, (ctx, w, h) => {
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const tone = 0.82 + r() * 0.32;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, p * ph, w, ph);
      ctx.clip();
      ctx.fillStyle = shade(base, tone);
      ctx.fillRect(0, p * ph, w, ph);
      const lines = Math.round(170 / Math.sqrt(planks));
      for (let i = 0; i < lines; i++) {
        const y = p * ph + r() * ph;
        // Whole periods across the tile, so the grain meets itself at the seam.
        const f = (Math.PI * 2 * (1 + Math.floor(r() * 2))) / w;
        const amp = r() * 7;
        const phase = r() * 6;
        ctx.strokeStyle = shade(base, r() < 0.7 ? 0.45 : 1.45, (0.06 + r() * 0.2) * contrast);
        ctx.lineWidth = 0.6 + r() * 2.4;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * f + phase) * amp);
        ctx.stroke();
      }
      ctx.restore();
      if (planks > 1) {
        ctx.fillStyle = 'rgba(12,6,3,.75)';
        ctx.fillRect(0, p * ph, w, 2.5);
        ctx.fillRect(r() * w, p * ph, 2.5, ph);
      }
    }
  });
}

/** One tile is 1 m wide and 0.96 m tall. Returns colour and height canvases. */
export function brick(seed = 4) {
  const r = rng(seed);
  const rows = 12;
  const cols = 4;
  const size = 1024;
  const bump = paint(size, size, (ctx) => {
    ctx.fillStyle = '#222';
    ctx.fillRect(0, 0, size, size);
  });
  const bctx = bump.getContext('2d');
  const map = paint(size, size, (ctx, w, h) => {
    ctx.fillStyle = '#8d8072';
    ctx.fillRect(0, 0, w, h);
    const bw = w / cols;
    const bh = h / rows;
    const reds = [[142, 74, 54], [124, 62, 47], [158, 88, 62], [110, 58, 48], [148, 82, 66], [96, 54, 46]];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const base = reds[Math.floor(r() * reds.length)];
        const tone = 0.85 + r() * 0.3;
        const lift = 150 + r() * 90;
        const jig = r() * 3;
        const speckles = Array.from({ length: 60 }, () => [r(), r(), r(), r()]);
        const x0 = i * bw + (j % 2 ? bw / 2 : 0);
        for (const x of [x0, x0 - w]) {
          const rect = [x + 5, j * bh + 5 + jig * 0.4, bw - 10, bh - 10];
          ctx.fillStyle = shade(base, tone);
          ctx.beginPath();
          ctx.roundRect(...rect, 6);
          ctx.fill();
          bctx.fillStyle = `rgb(${lift},${lift},${lift})`;
          bctx.beginPath();
          bctx.roundRect(...rect, 8);
          bctx.fill();
          for (const [sx, sy, sr, st] of speckles) {
            const px = rect[0] + sx * rect[2];
            const py = rect[1] + sy * rect[3];
            ctx.fillStyle = shade(base, st < 0.6 ? 0.55 : 1.5, 0.28);
            ctx.fillRect(px, py, 1 + sr * 6, 1 + sr * 4);
            bctx.fillStyle = `rgba(40,40,40,${sr * 0.5})`;
            bctx.fillRect(px, py, 1 + sr * 5, 1 + sr * 4);
          }
        }
      }
  });
  return { map, bump };
}

export function noise(size = 256, seed = 9, low = 90, high = 200) {
  const r = rng(seed);
  return paint(size, size, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = low + r() * (high - low);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
}

export function rug() {
  const r = rng(21);
  return paint(1536, 1024, (ctx, w, h) => {
    const rust = '#7c2f27', navy = '#1f2b40', cream = '#d9c5a0', ochre = '#b57f3c', teal = '#3d6360';
    const band = (inset, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(inset, inset, w - inset * 2, h - inset * 2);
    };
    const diamond = (x, y, a, b, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - b);
      ctx.lineTo(x + a, y);
      ctx.lineTo(x, y + b);
      ctx.lineTo(x - a, y);
      ctx.fill();
    };
    band(0, navy);
    band(26, cream);
    band(36, rust);
    band(120, cream);
    band(130, navy);
    band(152, rust);

    const motif = (x, y) => {
      diamond(x, y, 32, 32, cream);
      diamond(x, y, 24, 24, navy);
      diamond(x, y, 11, 11, ochre);
    };
    const nx = 18;
    const ny = 11;
    for (let i = 0; i < nx; i++) {
      const x = 78 + (i * (w - 156)) / (nx - 1);
      motif(x, 78);
      motif(x, h - 78);
    }
    for (let j = 1; j < ny - 1; j++) {
      const y = 78 + (j * (h - 156)) / (ny - 1);
      motif(78, y);
      motif(w - 78, y);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(152, 152, w - 304, h - 304);
    ctx.clip();
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 15; i++) {
        const x = 152 + (i + (j % 2) / 2) * 92;
        const y = 152 + j * 92;
        diamond(x, y, 22, 22, j % 2 ? teal : ochre);
        diamond(x, y, 11, 11, cream);
      }
    for (const [a, b, c] of [[430, 300, cream], [414, 288, navy], [350, 240, ochre], [338, 231, rust],
      [240, 160, cream], [230, 152, teal], [120, 78, ochre], [70, 45, navy]])
      diamond(w / 2, h / 2, a, b, c);
    ctx.restore();

    // Uneven dye and weave.
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,230,190'},${r() * 0.1})`;
      ctx.fillRect(0, y, w, 2);
    }
  });
}

/** Framed landscape over the mantel. */
export function painting() {
  const r = rng(33);
  return paint(900, 640, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.7);
    sky.addColorStop(0, '#54707c');
    sky.addColorStop(0.6, '#d7a878');
    sky.addColorStop(1, '#efcf9c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8e6bd';
    ctx.beginPath();
    ctx.arc(w * 0.66, h * 0.42, 38, 0, 7);
    ctx.fill();
    const layers = ['#8d8f8c', '#667a7a', '#45605e', '#2f4644', '#1d2e2b'];
    layers.forEach((color, i) => {
      const y0 = h * (0.46 + i * 0.105);
      const a = 70 - i * 9;
      const p1 = r() * 6, p2 = r() * 6;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 6)
        ctx.lineTo(x, y0 - Math.abs(Math.sin(x * 0.006 + p1)) * a - Math.sin(x * 0.019 + p2) * a * 0.25 - r() * 3);
      ctx.lineTo(w, h);
      ctx.fill();
    });
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = `rgba(${r() < 0.5 ? '255,240,210' : '20,25,25'},.05)`;
      ctx.fillRect(r() * w, r() * h, 10 + r() * 40, 2 + r() * 4);
    }
  });
}

/** Simplified continents, good enough for a globe the size of a grapefruit. */
export function globe() {
  const land = [
    [[-168, 66], [-125, 70], [-85, 70], [-60, 55], [-66, 45], [-80, 30], [-82, 25], [-97, 26], [-88, 16], [-78, 8], [-105, 20], [-122, 36], [-126, 50], [-150, 60]],
    [[-78, 8], [-60, 9], [-35, -7], [-42, -23], [-58, -36], [-68, -54], [-74, -48], [-70, -18], [-81, -4]],
    [[-17, 15], [-6, 35], [11, 37], [32, 31], [43, 11], [51, 11], [40, -14], [32, -28], [19, -35], [12, -17], [9, 4], [-8, 5]],
    [[-9, 37], [-2, 48], [8, 55], [6, 62], [25, 71], [60, 69], [105, 77], [140, 73], [178, 67], [160, 58], [140, 52], [128, 38], [121, 28], [108, 18], [105, 9], [98, 14], [88, 22], [78, 8], [70, 22], [57, 25], [44, 13], [34, 30], [28, 38], [14, 41]],
    [[114, -22], [131, -12], [142, -11], [153, -27], [147, -38], [131, -32], [116, -34]],
    [[-50, 60], [-22, 70], [-20, 81], [-58, 82], [-68, 76]],
    [[95, 5], [105, -6], [118, -4], [140, -3], [150, -9], [138, -8], [118, -9], [104, -7]],
    [[-180, -90], [-180, -72], [-60, -66], [0, -70], [110, -66], [180, -72], [180, -90]],
  ];
  return paint(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3f6f7c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d2b377';
    ctx.strokeStyle = '#7d6236';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    for (const shape of land) {
      ctx.beginPath();
      for (const [lon, lat] of shape) ctx.lineTo(((lon + 180) / 360) * w, ((90 - lat) / 180) * h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  });
}
