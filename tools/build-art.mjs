// Draws the faceted pictures on the front of the home page's books and writes them to art/<name>.jpg.
//
//   node tools/build-art.mjs [name ...]
//
// Each picture is a small 3D model made here from triangles (nothing is downloaded or traced), shaded triangle by triangle on the
// cover's own pale paper colour. It needs Playwright's Chromium, like tests/browser. art/ is cached by sw.js on first use and never
// asked for again, so a changed picture needs a new file name (and the new name in BOOKS, in index.html).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');

// name -> [paper colour, the palette from shadow to light]
const ART = {
  knot: ['#eef4fb', ['#0b2a5c', '#17529c', '#2f86d6', '#79c3f2', '#d9f1ff']],
  star: ['#f0f1fc', ['#1d1a66', '#3b3bb8', '#6474ee', '#a3b4ff', '#e6ebff']],
  prism: ['#f5f0fc', ['#2c0f63', '#5a27b0', '#8d55e6', '#c09cff', '#efe4ff']],
  planet: ['#fcf0f1', ['#5c0b20', '#a81c3c', '#e4495f', '#ff9a9c', '#ffe1dc']],
  atom: ['#fcf0f7', ['#5a0a45', '#a01c7d', '#dc4aaf', '#ff97d6', '#ffe0f3']],
  gear: ['#fcf5ea', ['#5c2a04', '#a8530a', '#e88a1c', '#ffc061', '#ffecc4']],
  pages: ['#edf8fa', ['#04262f', '#0a5060', '#14859a', '#45c0d3', '#c2f3f9']],
  bulb: ['#fdf9e3', ['#4a3a02', '#97780a', '#dcb512', '#fbe04a', '#fffbd0']],
  cradle: ['#eef9f3', ['#053b2c', '#0b7150', '#1fae7b', '#79deb2', '#dbfbea']],
};

function draw(name, [paper, palette]) {
  const S = 640;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = paper;
  g.fillRect(0, 0, S, S);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const tris = [];
  const quad = (a, b, d, e) => { if (rnd() > 0.5) tris.push([a, b, d], [a, d, e]); else tris.push([a, b, e], [b, d, e]); };

  // a tube along a closed (or open) curve
  function tube(at, n, m, r, closed = true) {
    const rings = [];
    for (let i = 0; i < n; i++) {
      const t = i / (closed ? n : n - 1);
      const p = at(t);
      const T = norm(sub(at(t + 0.002), at(t - 0.002)));
      const N = norm(cross(T, Math.abs(T[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
      const B = cross(T, N);
      const twist = i * 0.35;
      rings.push(Array.from({ length: m }, (_, j) => {
        const a = (j / m) * Math.PI * 2 + twist;
        const k = r * (0.93 + rnd() * 0.14);
        return add(add(p, N, Math.cos(a) * k), B, Math.sin(a) * k);
      }));
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const A = rings[i];
      const B = rings[(i + 1) % n];
      if (closed && i === n - 1) { // the last ring is turned against the first: join each point to its nearest
        const near = (p) => B.reduce((best, q, k) => (Math.hypot(...sub(p, q)) < Math.hypot(...sub(p, B[best])) ? k : best), 0);
        const o = near(A[0]);
        for (let j = 0; j < m; j++) quad(A[j], A[(j + 1) % m], B[(j + 1 + o) % m], B[(j + o) % m]);
      } else for (let j = 0; j < m; j++) quad(A[j], A[(j + 1) % m], B[(j + 1) % m], B[j]);
    }
  }
  const PHI = (1 + Math.sqrt(5)) / 2;
  const ICO = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]].map(norm);
  const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  function ball(o, r, level, rough = 0.03) {
    let f = ICO_F.map((t) => t.map((i) => ICO[i]));
    const seen = new Map();
    for (let l = 0; l < level; l++) f = f.flatMap(([a, b, d]) => { const [x, y, z] = [norm(add(a, b)), norm(add(b, d)), norm(add(d, a))]; return [[a, x, z], [x, b, y], [z, y, d], [x, y, z]]; });
    const place = (p) => { const k = p.map((v) => v.toFixed(4)).join(); if (!seen.has(k)) seen.set(k, r * (1 - rough + rnd() * rough * 2)); return add(o, p, seen.get(k)); };
    for (const t of f) tris.push(t.map(place));
  }

  let turn = [0.5, 0.5, 0];
  if (name === 'knot') {
    turn = [0.35, 0.25, 0.2];
    tube((t) => { const a = t * Math.PI * 2; const r = 2 + Math.cos(3 * a); return [r * Math.cos(2 * a) * 0.62, r * Math.sin(2 * a) * 0.62, -Math.sin(3 * a) * 0.72]; }, 78, 8, 0.44);
  } else if (name === 'star') {
    turn = [0.3, 0.5, 0.12];
    for (const [i, j, k] of ICO_F) {
      const [a, b, d] = [ICO[i], ICO[j], ICO[k]];
      const tip = norm(add(add(a, b), d)).map((x) => x * 2.15);
      const s = 0.92;
      for (const [p, q] of [[a, b], [b, d], [d, a]]) {
        const mid = add(p.map((x) => x * s), sub(q, p), 0.5 * s);
        const half = add(mid, sub(tip, mid), 0.5);
        const pa = p.map((x) => x * s); const qa = q.map((x) => x * s);
        tris.push([pa, half, tip], [half, qa, tip], [pa, mid, half], [mid, qa, half]);
      }
    }
  } else if (name === 'prism') { // a cluster of crystals
    turn = [-0.25, 0.4, 0];
    const crystal = (x, z, r, height, lean) => {
      const n = 6;
      const ring = (y, k) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + x; return [x + Math.cos(a) * r * k + lean * y, y, z + Math.sin(a) * r * k]; });
      const rows = [ring(-1.5, 0.85), ring(-0.7 + rnd() * 0.3, 1), ring(height * 0.55, 1), ring(height, 0.96)];
      const top = [x + lean * (height + r * 1.5), height + r * 1.5, z];
      for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) quad(rows[k][i], rows[k][(i + 1) % n], rows[k + 1][(i + 1) % n], rows[k + 1][i]);
      for (let i = 0; i < n; i++) tris.push([rows[3][i], rows[3][(i + 1) % n], top]);
    };
    crystal(0, 0, 0.55, 1.15, 0.02); crystal(-0.8, 0.25, 0.42, 0.35, -0.3); crystal(0.82, 0.2, 0.44, 0.55, 0.28);
    crystal(-0.35, 0.75, 0.33, -0.1, -0.12); crystal(0.42, 0.8, 0.34, 0.05, 0.12); crystal(-1.2, -0.2, 0.3, -0.25, -0.5); crystal(1.25, -0.1, 0.3, -0.15, 0.5);
  } else if (name === 'planet') {
    turn = [0.42, 0, -0.35];
    ball([0, 0, 0], 1.22, 2, 0.02);
    const n = 46;
    const band = (r0, r1) => { for (let i = 0; i < n; i++) { const p = (k, r, y) => [Math.cos((k / n) * Math.PI * 2) * r, y, Math.sin((k / n) * Math.PI * 2) * r]; quad(p(i, r0, 0.03), p(i + 1, r0, 0.03), p(i + 1, r1, -0.03), p(i, r1, -0.03)); } };
    band(1.55, 1.85); band(1.85, 2.05); band(2.13, 2.4);
  } else if (name === 'atom') {
    turn = [0.25, 0.2, 0];
    for (let i = 0; i < 9; i++) { const a = i * 2.4; const y = 1 - (i / 8) * 2; const r = Math.sqrt(1 - y * y); ball([Math.cos(a) * r * 0.36, y * 0.36, Math.sin(a) * r * 0.36], 0.34, 1); }
    for (let k = 0; k < 3; k++) {
      const spin = (k * Math.PI) / 3 + 0.3;
      const at = (t) => { const a = t * Math.PI * 2; const [x, y, z] = [Math.cos(a) * 2.15, Math.sin(a) * 0.62, Math.sin(a) * 0.95]; return [x * Math.cos(spin) - y * Math.sin(spin), x * Math.sin(spin) + y * Math.cos(spin), z]; };
      tube(at, 54, 5, 0.075);
      ball(at(0.12 + k * 0.29), 0.23, 1);
    }
  } else if (name === 'gear') {
    turn = [0.5, 0.55, 0.1];
    const teeth = 12;
    const outline = [];
    for (let i = 0; i < teeth; i++) for (const [f, r] of [[0, 1.62], [0.28, 1.62], [0.38, 2.08], [0.72, 2.08], [0.82, 1.62]]) { const a = ((i + f) / teeth) * Math.PI * 2; outline.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const n = outline.length;
    const at = (p, k, z) => [p[0] * k, p[1] * k, z];
    const circle = (i, r, z) => { const a = Math.atan2(outline[i % n][1], outline[i % n][0]); return [Math.cos(a) * r, Math.sin(a) * r, z]; };
    for (let i = 0; i < n; i++) {
      const [p, q] = [outline[i], outline[(i + 1) % n]];
      const j = i + 1;
      for (const s of [1, -1]) {
        quad(at(p, 1, 0.4 * s), at(q, 1, 0.4 * s), circle(j, 1.34, 0.46 * s), circle(i, 1.34, 0.46 * s));
        quad(circle(i, 1.34, 0.46 * s), circle(j, 1.34, 0.46 * s), circle(j, 1.18, 0.2 * s), circle(i, 1.18, 0.2 * s));
        quad(circle(i, 1.18, 0.2 * s), circle(j, 1.18, 0.2 * s), circle(j, 0.78, 0.2 * s), circle(i, 0.78, 0.2 * s));
        quad(circle(i, 0.78, 0.2 * s), circle(j, 0.78, 0.2 * s), circle(j, 0.7, 0.5 * s), circle(i, 0.7, 0.5 * s));
        quad(circle(i, 0.7, 0.5 * s), circle(j, 0.7, 0.5 * s), circle(j, 0.42, 0.5 * s), circle(i, 0.42, 0.5 * s));
      }
      quad(at(p, 1, 0.4), at(q, 1, 0.4), at(q, 1, -0.4), at(p, 1, -0.4));
      quad(circle(i, 0.42, 0.5), circle(j, 0.42, 0.5), circle(j, 0.42, -0.5), circle(i, 0.42, -0.5));
    }
  } else if (name === 'pages') { // a sheaf of question sheets, fanned out, with a pencil across it
    turn = [0.75, 0.35, 0.12];
    const n = 5; const m = 6;
    for (let k = 0; k < 4; k++) {
      const lean = (k - 1.5) * -0.24;
      const y = (k - 1.5) * 0.34;
      const at = (i, j, d) => {
        const x = (i / n - 0.5) * 2.2; const z = (j / m - 0.5) * 3;
        return [x * Math.cos(lean) - z * Math.sin(lean), y + d + 0.14 * Math.sin((j / m) * Math.PI + k) + (rnd() - 0.5) * 0.03, x * Math.sin(lean) + z * Math.cos(lean)];
      };
      for (const d of [0, 0.09]) {
        const grid = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => at(i, j, d)));
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
      }
    }
    const tail = [-1.15, 1.05, 1.0]; const tip = [1.3, 1.05, -0.95];
    const along = (t) => add(tail, sub(tip, tail), t);
    tube(along, 9, 6, 0.17, false);
    const T = norm(sub(tip, tail)); const N = norm(cross(T, [0, 1, 0])); const B = cross(T, N);
    const ring = Array.from({ length: 6 }, (_, j) => { const a = (j / 6) * Math.PI * 2; return add(add(tip, N, Math.cos(a) * 0.17), B, Math.sin(a) * 0.17); });
    for (let j = 0; j < 6; j++) tris.push([ring[j], ring[(j + 1) % 6], add(tip, T, 0.5)]);
  } else if (name === 'bulb') { // a light bulb with rays around it
    turn = [0.16, 0.4, -0.2];
    const n = 14;
    const lathe = (rows, rough) => {
      const rings = rows.map(([r, y], k) => Array.from({ length: n }, (_, i) => { const a = ((i + (k % 2) / 2) / n) * Math.PI * 2; const s = r * (1 - rough + rnd() * rough * 2); return [Math.cos(a) * s, y, Math.sin(a) * s]; }));
      for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) {
        const [A, B, j] = [rings[k], rings[k + 1], (i + 1) % n];
        if (k % 2) tris.push([A[i], A[j], B[j]], [A[i], B[j], B[i]]); else tris.push([A[i], A[j], B[i]], [A[j], B[j], B[i]]);
      }
    };
    lathe([[0.01, 1.42], [0.5, 1.33], [0.9, 1.06], [1.13, 0.66], [1.18, 0.2], [1.04, -0.24], [0.8, -0.62], [0.6, -0.98], [0.54, -1.2]], 0.025);
    lathe([[0.54, -1.2], [0.62, -1.27], [0.62, -1.38], [0.52, -1.45], [0.62, -1.52], [0.62, -1.63], [0.52, -1.7], [0.6, -1.77], [0.58, -1.88], [0.34, -2.06], [0.01, -2.14]], 0);
    for (let k = 0; k < 7; k++) { // the rays, in the plane of the picture
      const a = Math.PI * (-0.08 + (k / 6) * 1.16);
      const face = ([x, y, z]) => [x * Math.cos(turn[1]) - z * Math.sin(turn[1]), y, x * Math.sin(turn[1]) + z * Math.cos(turn[1])];
      const at = (r, w, z) => face([Math.cos(a) * r - Math.sin(a) * w, 0.2 + Math.sin(a) * r + Math.cos(a) * w, z]);
      const base = [at(1.66, 0.13, 0), at(1.66, 0, 0.13), at(1.66, -0.13, 0), at(1.66, 0, -0.13)];
      for (let i = 0; i < 4; i++) tris.push([base[i], base[(i + 1) % 4], at(2.3, 0, 0)], [base[i], base[(i + 1) % 4], at(1.55, 0, 0)]);
    }
  } else if (name === 'cradle') { // Newton's cradle, one ball swung out
    turn = [0.22, 0.5, 0];
    const rod = (a, b, r) => tube((t) => add(a, sub(b, a), t), 7, 5, r, false);
    for (const z of [-0.75, 0.75]) { rod([-1.9, 1.5, z], [1.9, 1.5, z], 0.07); for (const x of [-1.9, 1.9]) rod([x, 1.5, z], [x, -1.6, z], 0.07); }
    for (const x of [-1.9, 1.9]) rod([x, -1.6, -0.75], [x, -1.6, 0.75], 0.07);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.62 + 0.15;
      const swing = i === 0 ? -0.62 : 0;
      const o = [x + Math.sin(swing) * 2.2, 1.5 - Math.cos(swing) * 2.2, 0];
      ball(o, 0.31, 1, 0.01);
      for (const z of [-0.75, 0.75]) rod([x, 1.5, z], add(o, [0, 0.24, 0]), 0.022);
    }
  }

  const rot = ([x, y, z]) => {
    let [a, b] = [Math.cos(turn[2]), Math.sin(turn[2])]; [x, y] = [x * a - y * b, x * b + y * a];
    [a, b] = [Math.cos(turn[1]), Math.sin(turn[1])]; [x, z] = [x * a + z * b, z * a - x * b];
    [a, b] = [Math.cos(turn[0]), Math.sin(turn[0])]; [y, z] = [y * a - z * b, y * b + z * a];
    return [x, y, z];
  };
  const view = tris.map((t) => t.map(rot));
  // fit the drawing to the page with an even margin
  const xs = view.flat().map((p) => p[0]); const ys = view.flat().map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = (S * 0.84) / Math.max(x1 - x0, y1 - y0);
  const px = ([x, y]) => [S / 2 + (x - (x0 + x1) / 2) * k, S / 2 - (y - (y0 + y1) / 2) * k];
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const pal = palette.map(hex);
  const shade = (v) => { const f = Math.max(0, Math.min(0.9999, v)) * (pal.length - 1); const i = Math.floor(f); return `rgb(${pal[i].map((a, n) => Math.round(a + (pal[i + 1][n] - a) * (f - i))).join()})`; };
  const light = norm([-0.45, 0.75, 0.6]);
  g.lineJoin = 'round';
  view.sort((a, b) => (a[0][2] + a[1][2] + a[2][2]) - (b[0][2] + b[1][2] + b[2][2]));
  for (const t of view) {
    let n = norm(cross(sub(t[1], t[0]), sub(t[2], t[0])));
    if (n[2] < 0) n = n.map((v) => -v);
    const d = n[0] * light[0] + n[1] * light[1] + n[2] * light[2];
    const v = 0.36 + d * 0.46 + (rnd() - 0.5) * 0.26 + (d > 0.93 ? 0.16 : 0);
    g.beginPath();
    t.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...px(p)));
    g.closePath();
    g.fillStyle = shade(v);
    g.fill();
    g.strokeStyle = shade(v + 0.16);
    g.lineWidth = 0.9;
    g.stroke();
  }
  return c.toDataURL('image/jpeg', 0.9);
}

const wanted = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
fs.mkdirSync(path.join(root, 'art'), { recursive: true });
for (const [name, look] of Object.entries(ART)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const url = await page.evaluate(`(${draw})(${JSON.stringify(name)}, ${JSON.stringify(look)})`);
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  fs.writeFileSync(path.join(root, 'art', `${name}.jpg`), bytes);
  console.log(`art/${name}.jpg ${(bytes.length / 1024).toFixed(0)} KB`);
}
await browser.close();
