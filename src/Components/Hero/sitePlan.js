// The site plan: topographic contour lines drawn on a canvas, like the
// sketch of a site an architect makes before the building. The land is a few
// hills plus noise; the pointer raises a small hill of its own, so the lines
// bend around it. Lines "boil" a little, like a hand-drawn animation.

const LEVELS = 9;
const INDEX_EVERY = 4; // every fourth contour is drawn heavier, as on a map

// Smooth 2D value noise, enough for organic land.
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, y) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
};
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;

const hill = (u, v, cx, cy, s, a) => a * Math.exp(-((u - cx) ** 2 + (v - cy) ** 2) / (2 * s * s));

export function createSitePlan(canvas) {
  const ctx = canvas.getContext("2d");
  const state = {
    reveal: 0, // 0..1, how much of the sketch has been drawn
    pointer: { x: 0, y: 0, on: false },
  };

  let w = 0;
  let h = 0;
  let cell = 10;
  let cols = 0;
  let rows = 0;
  let base = new Float32Array(0);
  let field = new Float32Array(0);
  let order = new Float32Array(0);
  let levels = [];
  const bump = { x: 0, y: 0, k: 0 };
  let colors = { ink: "#151515", accent: "#fc480e" };

  const readColors = () => {
    const style = getComputedStyle(document.documentElement);
    colors = {
      ink: style.getPropertyValue("--ink").trim() || colors.ink,
      accent: style.getPropertyValue("--accent").trim() || colors.accent,
    };
  };
  readColors();
  const themeWatch = new MutationObserver(readColors);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  const resize = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cell = w < 700 ? 9 : 11;
    cols = Math.ceil(w / cell) + 1;
    rows = Math.ceil(h / cell) + 1;
    base = new Float32Array(cols * rows);
    field = new Float32Array(cols * rows);
    order = new Float32Array(cols * rows);
    const aspect = w / h;
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const u = (i * cell) / w;
        const v = (j * cell) / h;
        // Mountains to the right and above, the way Malang sits under its peaks.
        const value =
          hill(u, v, 0.74, 0.34, 0.2, 1) +
          hill(u, v, 0.94, 0.72, 0.16, 0.75) +
          hill(u, v, 0.5, 0.12, 0.13, 0.5) +
          fbm(u * 3.2 * aspect, v * 3.2) * 0.42;
        base[j * cols + i] = value;
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
        // When each spot gets sketched: a noisy sweep from the right.
        order[j * cols + i] = Math.min(1, Math.max(0, 0.62 * (1 - u) + 0.38 * fbm(u * 7 + 9, v * 7)));
      }
    }
    levels = Array.from({ length: LEVELS }, (_, k) => lo + ((k + 0.5) / LEVELS) * (hi - lo));
    bump.k = (hi - lo) * 0.28;
  };

  // A small wobble that changes ten times a second, the same for a point
  // whichever cell draws it, so lines stay joined.
  let seed = 0;
  const wobble = (x, y) => (hash(Math.round(x * 4) + seed * 13.1, Math.round(y * 4) - seed * 7.7) - 0.5) * 0.9;

  let strength = 0;
  const draw = (time) => {
    if (!w || !h) return;
    const soft = w < 700 ? 0.65 : 1;
    seed = Math.floor(time * 10);

    // The pointer's hill eases in and out and follows a little behind.
    const target = state.pointer.on ? 1 : 0;
    strength += (target - strength) * 0.08;
    bump.x += (state.pointer.x - bump.x) * 0.18;
    bump.y += (state.pointer.y - bump.y) * 0.18;
    const sigma = Math.min(w, h) * 0.11;
    const twoS2 = 2 * sigma * sigma;
    const k = bump.k * strength;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const idx = j * cols + i;
        if (k > 0.0001) {
          const dx = i * cell - bump.x;
          const dy = j * cell - bump.y;
          field[idx] = base[idx] + k * Math.exp(-(dx * dx + dy * dy) / twoS2);
        } else {
          field[idx] = base[idx];
        }
      }
    }

    ctx.clearRect(0, 0, w, h);
    const minor = new Path2D();
    const major = new Path2D();
    const near = new Path2D();
    const reach2 = (sigma * 1.6) ** 2;

    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const idx = j * cols + i;
        if (order[idx] > state.reveal) continue;
        const a = field[idx];
        const b = field[idx + 1];
        const c = field[idx + cols + 1];
        const d = field[idx + cols];
        const x0 = i * cell;
        const y0 = j * cell;
        const cmin = Math.min(a, b, c, d);
        const cmax = Math.max(a, b, c, d);
        for (let l = 0; l < levels.length; l++) {
          const t = levels[l];
          if (t < cmin || t > cmax) continue;
          // Marching squares: where the level crosses each edge of the cell.
          const pts = [];
          if ((a < t) !== (b < t)) pts.push(x0 + ((t - a) / (b - a)) * cell, y0);
          if ((b < t) !== (c < t)) pts.push(x0 + cell, y0 + ((t - b) / (c - b)) * cell);
          if ((d < t) !== (c < t)) pts.push(x0 + ((t - d) / (c - d)) * cell, y0 + cell);
          if ((a < t) !== (d < t)) pts.push(x0, y0 + ((t - a) / (d - a)) * cell);
          if (pts.length < 4) continue;
          const mx = (pts[0] + pts[2]) / 2 - bump.x;
          const my = (pts[1] + pts[3]) / 2 - bump.y;
          const path = strength > 0.05 && mx * mx + my * my < reach2 ? near : l % INDEX_EVERY === 0 ? major : minor;
          for (let p = 0; p + 3 < pts.length; p += 4) {
            path.moveTo(pts[p] + wobble(pts[p], pts[p + 1]), pts[p + 1] + wobble(pts[p + 1], pts[p]));
            path.lineTo(pts[p + 2] + wobble(pts[p + 2], pts[p + 3]), pts[p + 3] + wobble(pts[p + 3], pts[p + 2]));
          }
        }
      }
    }

    ctx.lineCap = "round";
    ctx.strokeStyle = colors.ink;
    ctx.globalAlpha = 0.16 * soft;
    ctx.lineWidth = 0.9;
    ctx.stroke(minor);
    ctx.globalAlpha = 0.3 * soft;
    ctx.lineWidth = 1.3;
    ctx.stroke(major);
    ctx.strokeStyle = colors.accent;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.2;
    ctx.stroke(near);
    ctx.globalAlpha = 1;
  };

  resize();

  return {
    state,
    resize,
    draw,
    destroy: () => themeWatch.disconnect(),
  };
}
