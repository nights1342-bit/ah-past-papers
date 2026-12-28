/* The adjustable experiments on the Tutor page: what they share. Each one is added with lab(name, {...}) in labs-mechanics.js, labs-maths.js or labs-physics.js, and
   tutorUi.js in index.html draws the sliders, the buttons and the numbers around it. Nothing here touches the page, so tests/tutor.test.mjs can run every
   experiment at the ends of every slider.

     title, about        its name, and one line on what to look at
     controls            [name, label, least, most, step, start, unit] is a slider; [name, label, [[value, words], ...], start] is a choice
     toggles             [name, label, on at the start]
     time                (v) => how many seconds the movement lasts. speed: how fast it is played (1 is real time). loop: start again at the end
     draw(g, v, t)       draws on g (class Scene). v holds the sliders, t the seconds since the start
     now(v, t)           the "Right now" numbers: [[label, text], ...]
     bars(v, t)          parts of a whole, shown as one bar: [[label, size, colour, text], ...]
     work(v)             the working with these numbers: lines of words and $LaTeX$
     tries               [question, { sliders to set }, answer]: guess first, then look
     goals               targets to hit with the sliders: added in goals.js */
const TUTOR_LABS = {};
const lab = (name, def) => {
  TUTOR_LABS[name] = { controls: [], toggles: [], ...def };
};

const rad = (d) => (d * Math.PI) / 180;
const deg = (a) => (a * 180) / Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Numbers for words and pictures: a real minus sign, no "-0", and thousands apart.
function fx(x, places = 2) {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const s = Math.abs(x).toFixed(places);
  const [whole, part] = s.split('.');
  return `${x < 0 && Number(s) ? '−' : ''}${whole.replace(/\B(?=(\d{3})+$)/g, whole.length > 4 ? ' ' : '')}${part ? `.${part}` : ''}`;
}
// The same for LaTeX: at most `places` decimals, without zeros at the end.
const tx = (x, places = 2) => {
  const s = String(Number(x.toFixed(places)));
  return s === '-0' ? '0' : /e/.test(s) ? sci(x) : s;
};
const sup = (n) => String(n).replace(/[-0-9]/g, (c) => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' })[c]);
function sciParts(x, figures) {
  let [m, e] = x.toExponential(figures - 1).split('e');
  return [m.replace('-', '−'), Number(e)];
}
// Three significant figures, with a power of ten when the number is very big or very small.
function sf(x, figures = 3) {
  if (!x) return '0';
  if (Math.abs(x) >= 1e4 || Math.abs(x) < 1e-2) {
    const [m, e] = sciParts(x, figures);
    return `${m} × 10${sup(e)}`;
  }
  return fx(x, Math.max(0, figures - 1 - Math.floor(Math.log10(Math.abs(x)))));
}
function sci(x, figures = 3) {
  if (!x) return '0';
  if (Math.abs(x) >= 1e4 || Math.abs(x) < 1e-2) {
    const [m, e] = sciParts(x, figures);
    return `${m.replace('−', '-')}\\times10^{${e}}`;
  }
  return String(Number(x.toPrecision(figures)));
}
const signed = (x, places = 2) => (x < 0 ? `-${tx(-x, places)}` : `+${tx(x, places)}`);

// The drawing: pixels from the top left, W wide and H high. Classes: c1 blue, c2 orange, c3 green, c4 pink, ink white, mut grey; dash, thick, thin, fill.
class Scene {
  constructor(W, H) {
    this.W = W;
    this.H = H;
    this.out = [];
  }
  add(s) {
    this.out.push(s);
    return this;
  }
  line(x1, y1, x2, y2, cls = 'ink') {
    return this.add(`<line x1="${p1(x1)}" y1="${p1(y1)}" x2="${p1(x2)}" y2="${p1(y2)}" class="${cls}"/>`);
  }
  poly(pts, cls = 'ink', close = false) {
    const d = pts
      .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map((p, i) => `${i ? 'L' : 'M'}${p1(p[0])} ${p1(p[1])}`)
      .join('');
    return d ? this.add(`<path d="${d}${close ? 'Z' : ''}" class="${cls}"/>`) : this;
  }
  rect(x, y, w, h, cls = 'ink', r = 0) {
    return this.add(`<rect x="${p1(x)}" y="${p1(y)}" width="${p1(Math.max(0, w))}" height="${p1(Math.max(0, h))}" rx="${r}" class="${cls}"/>`);
  }
  circle(x, y, r, cls = 'ink') {
    return this.add(`<circle cx="${p1(x)}" cy="${p1(y)}" r="${p1(Math.max(0, r))}" class="${cls}"/>`);
  }
  dot(x, y, r = 5, cls = 'ink') {
    return this.circle(x, y, r, `${cls} fill`);
  }
  ellipse(x, y, a, b, cls = 'ink', turn = 0) {
    return this.add(`<ellipse cx="${p1(x)}" cy="${p1(y)}" rx="${p1(Math.abs(a))}" ry="${p1(Math.abs(b))}" class="${cls}" transform="rotate(${p1(turn)} ${p1(x)} ${p1(y)})"/>`);
  }
  // at: start, middle or end. Words are kept inside the drawing.
  text(x, y, s, cls = 'ink', at = 'middle') {
    const w = String(s).length * 7.2;
    const lo = at === 'start' ? 4 : at === 'middle' ? w / 2 + 2 : w + 2;
    const hi = this.W - (at === 'end' ? 4 : at === 'middle' ? w / 2 + 2 : w + 2);
    return this.add(
      `<text x="${p1(lo > hi ? this.W / 2 : clamp(x, lo, hi))}" y="${p1(clamp(y, 13, this.H - 5))}" text-anchor="${lo > hi ? 'middle' : at}" class="${cls}">${String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
    );
  }
  // An arrow from (x, y) that goes dx across and dy down, with a word at its end.
  arrow(x, y, dx, dy, cls = 'c1', label = '') {
    const n = Math.hypot(dx, dy);
    if (!(n > 1.5)) return this;
    const [ux, uy] = [dx / n, dy / n];
    const [ex, ey] = [x + dx, y + dy];
    const k = Math.min(9, n * 0.6);
    this.line(x, y, ex - ux * k * 0.7, ey - uy * k * 0.7, `${cls} thick`);
    this.add(
      `<path d="M${p1(ex)} ${p1(ey)}L${p1(ex - ux * k - uy * k * 0.5)} ${p1(ey - uy * k + ux * k * 0.5)}L${p1(ex - ux * k + uy * k * 0.5)} ${p1(ey - uy * k - ux * k * 0.5)}Z" class="${cls} fill"/>`,
    );
    if (label) this.text(ex + ux * 14 + (Math.abs(ux) < 0.35 ? 6 : 0), ey + uy * 14 + 4, label, `${cls} word`, ux < -0.35 ? 'end' : 'start');
    return this;
  }
  // The angle between two directions, in degrees anticlockwise from "right".
  angle(x, y, r, from, to, cls = 'mut', label = '') {
    const a = Math.min(from, to);
    const b = Math.max(from, to);
    const pts = Array.from({ length: 25 }, (_, i) => rad(a + ((b - a) * i) / 24)).map((q) => [x + r * Math.cos(q), y - r * Math.sin(q)]);
    this.poly(pts, `${cls} thin`);
    if (label) {
      const q = rad((a + b) / 2);
      this.text(x + (r + 14) * Math.cos(q), y - (r + 14) * Math.sin(q) + 4, label, `${cls} word`);
    }
    return this;
  }
  spring(x1, y1, x2, y2, turns = 9, w = 7, cls = 'ink') {
    const n = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [ux, uy] = [(x2 - x1) / n, (y2 - y1) / n];
    const pts = [[x1, y1]];
    for (let i = 0; i <= turns * 2; i++) {
      const q = 0.08 + (0.84 * i) / (turns * 2);
      const s = i === 0 || i === turns * 2 ? 0 : i % 2 ? w : -w;
      pts.push([x1 + ux * n * q - uy * s, y1 + uy * n * q + ux * s]);
    }
    pts.push([x2, y2]);
    return this.poly(pts, cls);
  }
  // Axes in a box (left, top, right, bottom). Gives back X and Y, which turn numbers into pixels.
  axes(box, [x0, x1], [y0, y1], { x = '', y = '', ticks = true } = {}) {
    const [l, top, r, b] = box;
    const X = (v) => l + ((v - x0) / (x1 - x0)) * (r - l);
    const Y = (v) => b - ((v - y0) / (y1 - y0)) * (b - top);
    const xAxis = clamp(Y(0), top, b);
    const yAxis = clamp(X(0), l, r);
    if (ticks) {
      for (const v of niceTicks(x0, x1, Math.max(3, Math.round((r - l) / 70)))) {
        this.line(X(v), top, X(v), b, 'grid');
        if (v !== 0 || x0 >= 0) this.text(X(v), Math.min(xAxis + 15, b + 15), tickText(v), 'tick');
      }
      for (const v of niceTicks(y0, y1, Math.max(2, Math.round((b - top) / 45)))) {
        this.line(l, Y(v), r, Y(v), 'grid');
        if (v !== 0) this.text(yAxis - 5, Y(v) + 4, tickText(v), 'tick', 'end');
      }
    }
    this.line(l, xAxis, r, xAxis, 'axis').line(yAxis, top, yAxis, b, 'axis');
    if (x) this.text(r, xAxis - 7, x, 'mut', 'end');
    if (y) this.text(yAxis + 7, top + 11, y, 'mut', 'start');
    return { X, Y, l, top, r, b, x0, x1, y0, y1 };
  }
  // The curve y = f(x) on axes, in pieces: it stops exactly at the edge of the box, and is not joined up across a jump.
  plot(ax, f, cls = 'c1', from = ax.x0, to = ax.x1, n = 240) {
    let run = [];
    const flush = () => {
      if (run.length > 1) this.poly(run, cls);
      run = [];
    };
    const inside = (y) => y >= ax.y0 && y <= ax.y1;
    let px = 0;
    let py = NaN;
    for (let i = 0; i <= n; i++) {
      const x = from + ((to - from) * i) / n;
      const y = f(x);
      const edge = (q) => {
        const e = q > ax.y1 ? ax.y1 : ax.y0;
        return [ax.X(px + ((x - px) * (e - py)) / (y - py)), ax.Y(e)];
      };
      if (!Number.isFinite(y)) flush();
      else if (inside(y)) {
        if (Number.isFinite(py) && !inside(py) && Math.abs(y - py) < 3 * (ax.y1 - ax.y0)) run.push(edge(py));
        run.push([ax.X(x), ax.Y(y)]);
      } else {
        if (Number.isFinite(py) && inside(py) && Math.abs(y - py) < 3 * (ax.y1 - ax.y0)) run.push(edge(y));
        flush();
      }
      px = x;
      py = y;
    }
    flush();
    return this;
  }
  // The area between y = f(x) and the x-axis.
  area(ax, f, a, b, cls = 'c1 wash') {
    if (!(Math.abs(b - a) > 1e-9)) return this;
    const pts = [[ax.X(a), ax.Y(0)]];
    for (let i = 0; i <= 80; i++) {
      const x = a + ((b - a) * i) / 80;
      pts.push([ax.X(x), clamp(ax.Y(f(x)), ax.top, ax.b)]);
    }
    pts.push([ax.X(b), ax.Y(0)]);
    return this.poly(pts, cls, true);
  }
  svg() {
    return this.out.join('');
  }
}
const p1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : 0);
function niceTicks(a, b, count) {
  const raw = (b - a) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = p * (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10);
  const out = [];
  for (let i = Math.ceil(a / step - 1e-9); i * step <= b + step * 1e-9; i++) out.push(Number((i * step).toPrecision(10)));
  return out;
}
const tickText = (v) => (Math.abs(v) >= 1e4 || (v && Math.abs(v) < 1e-3) ? sf(v, 2) : String(v).replace('-', '−'));
// A point in three dimensions on the flat drawing: seen from slightly above, turned by `turn` degrees. z is up.
const view3d =
  (cx, cy, scale, turn = 30, tilt = 22) =>
  (x, y, z) => {
    const a = rad(turn);
    const b = rad(tilt);
    const u = x * Math.cos(a) - y * Math.sin(a);
    const w = x * Math.sin(a) + y * Math.cos(a);
    return [cx + scale * u, cy - scale * (z * Math.cos(b) + w * Math.sin(b))];
  };
// Follows a movement dy/dt = f(t, y) from t = 0, where y is a list of numbers.
function follow(f, y0, t, steps = 400) {
  let y = [...y0];
  const h = t / steps;
  for (let i = 0; i < steps && h > 0; i++) {
    const s = i * h;
    const add = (k, m) => y.map((q, j) => q + k[j] * m);
    const k1 = f(s, y);
    const k2 = f(s + h / 2, add(k1, h / 2));
    const k3 = f(s + h / 2, add(k2, h / 2));
    const k4 = f(s + h, add(k3, h));
    y = y.map((q, j) => q + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
  }
  return y;
}
const G = 9.8; // Physics and Mechanics both use 9.8
if (typeof window !== 'undefined') window.TUTOR = { labs: TUTOR_LABS, Scene }; // what index.html reads
