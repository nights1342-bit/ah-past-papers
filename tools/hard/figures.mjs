// The drawings of the Grade A Challenge questions. A line "FIG name" in a text file of this folder puts FIGURES[name] there.
// Each one is an SVG of grey and black lines, drawn to look like the figures of an exam paper. Nothing here is to scale unless it is a graph.
//
// In a label, *x* is italic, ~2~ is a subscript and ^2^ is a superscript.
const r1 = (n) => Math.round(n * 10) / 10;
const rad = (deg) => (deg * Math.PI) / 180;
// A line width is written as a style, because the style sheet of the page would win over an attribute.
const attrs = ({ style, 'stroke-width': w, ...o }) => {
  const css = [style, w ? `stroke-width:${w}` : ''].filter(Boolean).join(';');
  return Object.entries(css ? { ...o, style: css } : o).map(([k, v]) => ` ${k}="${v}"`).join('');
};

const line = (x1, y1, x2, y2, o = {}) => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}"${attrs(o)}/>`;
const dash = (x1, y1, x2, y2) => line(x1, y1, x2, y2, { class: 'dash' });
const arrow = (x1, y1, x2, y2, o = {}) => line(x1, y1, x2, y2, { 'marker-end': 'url(#tip)', ...o });
const both = (x1, y1, x2, y2) => line(x1, y1, x2, y2, { 'marker-end': 'url(#tip)', 'marker-start': 'url(#tip)', class: 'thin' });
const path = (d, o = {}) => `<path d="${d}"${attrs({ fill: 'none', ...o })}/>`;
const rect = (x, y, w, h, fill = 'none') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}"/>`;
const circle = (x, y, r, fill = 'none', o = {}) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${fill}"${attrs(o)}/>`;
const dot = (x, y, r = 4) => circle(x, y, r, '#000');
const ellipse = (x, y, rx, ry, o = {}) => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}"${attrs({ fill: 'none', ...o })}/>`;
function text(x, y, s, side = '') {
  const esc = s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = esc.replace(/~(.+?)~/g, '<tspan font-size="15" dy="6">$1</tspan><tspan dy="-6">\u200b</tspan>').replace(/\^(.+?)\^/g, '<tspan font-size="15" dy="-8">$1</tspan><tspan dy="8">\u200b</tspan>').replace(/\*(.+?)\*/g, '<tspan font-style="italic">$1</tspan>');
  return `<text x="${r1(x)}" y="${r1(y)}"${side ? ` style="text-anchor:${side}"` : ''}>${html}</text>`;
}
const left = (x, y, s) => text(x, y, s, 'start');
const right = (x, y, s) => text(x, y, s, 'end');
// An arc round (x, y) from angle a to angle b in degrees, anticlockwise from the positive x direction.
function arc(x, y, r, a, b, o = {}) {
  const p = (t) => `${r1(x + r * Math.cos(rad(t)))} ${r1(y - r * Math.sin(rad(t)))}`;
  return path(`M${p(a)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 0 : 1} ${p(b)}`, { class: 'thin', ...o });
}
const corner = (x, y, dx, dy, s = 14) => path(`M${x + s * dx} ${y}V${y + s * dy}H${x}`, { class: 'thin' });
// Short sloping strokes on the far side of a fixed surface.
function hatch(x1, y1, x2, y2, side = 1, gap = 14, size = 10) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  let out = '';
  for (let s = gap / 2; s < len; s += gap) out += line(x1 + ux * s, y1 + uy * s, x1 + ux * (s - size * 0.7) - uy * size * side, y1 + uy * (s - size * 0.7) + ux * size * side, { class: 'thin' });
  return line(x1, y1, x2, y2) + out;
}
function spring(x1, y1, x2, y2, coils = 9, w = 9) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const pts = [[0, 0], [12, 0]];
  const step = (len - 24) / coils;
  for (let i = 0; i < coils; i++) pts.push([12 + step * (i + 0.25), w], [12 + step * (i + 0.75), -w]);
  pts.push([len - 12, 0], [len, 0]);
  return path(`M${pts.map(([a, b]) => `${r1(x1 + ux * a - uy * b)} ${r1(y1 + uy * a + ux * b)}`).join('L')}`);
}
const curve = (f, a, b, X, Y, n = 160) => `M${Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return `${r1(X(t))} ${r1(Y(f(t)))}`; }).join('L')}`;
const param = (f, a, b, n = 200) => `M${Array.from({ length: n + 1 }, (_, i) => f(a + ((b - a) * i) / n).map(r1).join(' ')).join('L')}`;
const svg = (w, h, ...body) => `<svg class="fig" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0.8 10 5 0 9.2z"/></marker></defs>${body.join('')}</svg>`;
// Axes that meet at (ox, oy) and run from x0 to x1 and from y0 (bottom) to y1 (top) on the drawing.
const axes = (ox, oy, x0, x1, y0, y1, xl = '*x*', yl = '*y*', origin = '*O*') => arrow(x0, oy, x1, oy) + arrow(ox, y0, ox, y1) + text(x1 - 4, oy + 28, xl) + right(ox - 12, y1 + 14, yl) + (origin ? right(ox - 8, oy + 24, origin) : '');
// Graph paper: main lines every (gx, gy) pixels, with five small squares in each.
function grid(x, y, w, h, gx, gy) {
  let out = '';
  for (let i = 0; i <= (w / gx) * 5 + 0.01; i++) out += line(x + (i * gx) / 5, y, x + (i * gx) / 5, y + h, { class: i % 5 ? 'g1' : 'g2' });
  for (let i = 0; i <= (h / gy) * 5 + 0.01; i++) out += line(x, y + (i * gy) / 5, x + w, y + (i * gy) / 5, { class: i % 5 ? 'g1' : 'g2' });
  return out;
}
const cross = (x, y, s = 6) => line(x - s, y - s, x + s, y + s) + line(x - s, y + s, x + s, y - s);

export const FIGURES = {
  /* ---------- Mathematics ---------- */
  ellipse() {
    const s = 26; const X = (x) => 170 + s * x; const Y = (y) => 160 - s * y;
    // x² + xy + y² = 12: x + y = u, x - y = w gives 3u² + w² = 48.
    const d = param((t) => { const u = 4 * Math.cos(t); const w = Math.sqrt(48) * Math.sin(t); return [X((u + w) / 2), Y((u - w) / 2)]; }, 0, 2 * Math.PI);
    return svg(340, 320, axes(170, 160, 20, 325, 305, 12), path(d, { 'stroke-width': 2.4 }), rect(X(-4), Y(4), 8 * s, 8 * s));
  },
  trough() {
    const [a, b, c] = [[40, 60], [200, 60], [120, 180]];
    const o = [230, -40];
    const m = (p) => [p[0] + o[0], p[1] + o[1]];
    const at = (k) => [[c[0] - 80 * k, c[1] - 120 * k], [c[0] + 80 * k, c[1] - 120 * k]];
    const [p, q] = at(0.6); const [p2, q2] = [m(p), m(q)];
    return svg(480, 220, '<g transform="translate(50 10)">', path(`M${p}L${q}L${q2}L${p2}Z`, { fill: '#e4e4e4', class: 'thin' }), path(`M${p}L${q}L${c}Z`, { fill: '#d2d2d2', class: 'thin' }),
      path(`M${a}L${b}L${c}Z`), path(`M${a}L${m(a)}L${m(b)}L${b}M${m(b)}L${m(c)}L${c}`), dash(...m(a), ...m(c)),
      both(40, 40, 200, 40), text(112, 30, '80 cm'), both(20, 60, 20, 180), text(-8, 126, '60 cm'), dash(20, 180, 120, 180), both(135, 180 - 72, 135, 178), left(150, 163, '*h* cm'),
      both(136, 196, 366, 156), left(268, 200, '2 m'), '</g>');
  },
  lifeguard() {
    const [A, P, B, y] = [[70, 40], [250, 150], [470, 260], 150];
    return svg(560, 310, `<rect x="30" y="150" width="500" height="150" fill="#ececec" style="stroke:none"/>`, line(30, y, 530, y), left(350, 142, 'sand'), left(310, 285, 'water'),
      line(...A, ...P), line(...P, ...B), dash(70, 40, 70, 150), dash(470, 150, 470, 260), dash(250, 60, 250, 240),
      dot(...A), dot(...B), dot(...P), text(52, 38, '*A*'), left(482, 268, '*B*'), left(258, 142, '*P*'), text(52, 104, '*a*'), left(482, 214, '*b*'),
      arc(250, 150, 46, 90, 149), text(222, 94, '*θ*'), arc(250, 150, 46, 270, 333), text(280, 222, '*ϕ*'),
      both(72, 290, 248, 290), text(160, 280, '*x*'), both(72, 20, 468, 20), text(270, 14, '*d*'), dash(70, 150, 70, 300), dash(470, 20, 470, 150), dash(250, 240, 250, 300));
  },
  tancurves() {
    const s = 190; const X = (x) => 60 + s * 1.5 * x; const Y = (y) => 250 - 105 * y;
    const e = Math.PI / 4; const up = curve((x) => 1 + Math.tan(x), 0, e, X, Y); const dn = curve((x) => 1 - Math.tan(x), 0, e, X, Y);
    const back = curve((x) => 1 - Math.tan(x), e, 0, X, Y).replace('M', 'L');
    return svg(430, 290, path(`${up}${back}Z`, { fill: '#dcdcdc', style: 'stroke:none' }), axes(60, 250, 40, 380, 270, 14), path(up, { 'stroke-width': 2.4 }), path(dn, { 'stroke-width': 2.4 }), line(X(e), 250, X(e), Y(2)),
      text(X(e), 280, 'π/4'), right(50, Y(1) + 7, '1'), right(186, 78, '*y* = 1 + tan *x*'), left(76, 226, '*y* = 1 − tan *x*'));
  },
  circleseg() {
    const X = (x) => 60 + 70 * x; const Y = (y) => 250 - 70 * y;
    const f = (x) => Math.sqrt(Math.max(0, 9 - x * x));
    return svg(360, 290, path(`${curve(f, 0, 1.5, X, Y)}L${X(1.5)} 250L60 250Z`, { fill: '#dcdcdc', style: 'stroke:none' }), axes(60, 250, 40, 335, 270, 14), path(curve(f, 0, 3, X, Y, 400), { 'stroke-width': 2.4 }), line(X(1.5), 250, X(1.5), Y(f(1.5))), text(X(1.5), 280, '3/2'), text(X(3), 280, '3'), right(50, Y(3) + 14, '3'), left(218, 90, '*y* = √(9 − *x*²)'));
  },
  lnvase() {
    const X = (x) => 230 + 58 * x; const Y = (y) => 230 - 80 * y; const E = Math.E;
    const wall = curve((x) => 2 * Math.log(x), 1, E, X, Y); const mirror = curve((x) => 2 * Math.log(x), 1, E, (x) => X(-x), Y);
    const hx = Math.exp(0.55);
    const water = `${curve((x) => 2 * Math.log(x), 1, hx, X, Y)}L${X(-hx)} ${Y(1.1)}${curve((x) => 2 * Math.log(x), hx, 1, (x) => X(-x), Y).replace('M', 'L')}Z`;
    return svg(470, 270, path(water, { fill: '#e0e0e0', style: 'stroke:none' }), axes(230, 230, 40, 440, 250, 14, '*x*', '*y*', ''), path(wall, { 'stroke-width': 2.6 }), path(mirror, { class: 'dash' }), ellipse(230, Y(2), 58 * E, 12), ellipse(230, Y(1.1), 58 * hx, 9, { class: 'thin' }), ellipse(230, 230, 58, 8, { class: 'thin' }),
      left(X(E) + 10, Y(2) + 6, '*y* = 2'), left(X(2.1), Y(1.2), '*y* = 2 ln *x*'), both(196, Y(1.1) + 1, 196, 229), left(203, 192, '*h*'), text(X(1), 262, '1'));
  },
  arctan() {
    const X = (x) => 60 + 130 * x; const Y = (y) => 230 - 180 * y; const q = Math.PI / 4;
    return svg(420, 270, path(`${curve(Math.atan, 0, 1, X, Y)}L60 ${Y(q)}Z`, { fill: '#dcdcdc', style: 'stroke:none' }), axes(60, 230, 40, 390, 250, 14), path(curve(Math.atan, 0, 2.35, X, Y), { 'stroke-width': 2.4 }), line(60, Y(q), 340, Y(q)), text(100, 122, '*R*'), right(50, Y(q) + 6, 'π/4'), left(300, 82, '*y* = π/4'), dash(X(1), Y(q), X(1), 230), text(X(1), 258, '1'), left(185, 30, '*y* = tan⁻¹ *x*'));
  },
  modgraph() {
    const X = (x) => 260 + 19 * x; const Y = (y) => 300 - 15 * y; const f = (x) => Math.abs((x * x + x + 2) / (x - 2));
    const a = curve(f, -12, 1.35, X, Y, 500); const b = curve(f, 2.56, 13, X, Y, 500);
    return svg(540, 340, axes(260, 300, 20, 525, 330, 14), path(a, { 'stroke-width': 2.4 }), path(b, { 'stroke-width': 2.4 }), dash(X(2), 20, X(2), 325), dash(X(-3), Y(0), X(13), Y(16)), dash(X(-3), Y(0), X(-12), Y(9)), left(X(2) + 5, 326, '*x* = 2'), left(X(9.3), Y(9.3), '*y* = *x* + 3'), left(24, Y(11.2), '*y* = −*x* − 3'), dot(X(2 - 2 * Math.SQRT2), Y(4 * Math.SQRT2 - 5)), dot(X(2 + 2 * Math.SQRT2), Y(5 + 4 * Math.SQRT2)));
  },
  fprime() {
    const X = (x) => 180 + 62 * x; const Y = (y) => 170 - 38 * y;
    return svg(380, 290, axes(180, 170, 20, 345, 280, 14), path(curve((x) => 3 - 3 * x * x, -1.38, 1.38, X, Y), { 'stroke-width': 2.4 }), text(X(-1) - 24, 196, '−1'), text(X(1) + 20, 196, '1'), left(190, Y(3) - 6, '3'), left(X(1.42), 246, '*y* = *f* ′(*x*)'));
  },
  parallelepiped() {
    const A = [70, 220]; const u = [210, 10]; const v = [90, -70]; const w = [40, -120];
    const p = (...k) => [A[0] + k.reduce((s, q) => s + q[0], 0), A[1] + k.reduce((s, q) => s + q[1], 0)];
    const L = (a, b) => line(...a, ...b); const D = (a, b) => dash(...a, ...b);
    return svg(480, 260, L(A, p(u)), D(A, p(v)), L(A, p(w)), L(p(u), p(u, v)), D(p(v), p(u, v)), L(p(w), p(w, u)), L(p(w), p(w, v)), L(p(u), p(u, w)), L(p(u, w), p(u, v, w)), L(p(v, w), p(u, v, w)), D(p(v), p(v, w)), L(p(u, v), p(u, v, w)),
      dot(...A), dot(...p(u)), dot(...p(v)), dot(...p(w)), right(60, 230, '*A*'), left(288, 246, '*B*'), text(152, 142, '*C*'), right(100, 96, '*D*'));
  },
  mirror() {
    const P = [270, 190];
    return svg(560, 350, hatch(60, 190, 500, 190, 1), left(410, 180, 'mirror'), arrow(120, 40, 200, 120), line(200, 120, ...P), arrow(...P, 350, 110), line(350, 110, 420, 40), dash(120, 40, 120, 340), dash(120, 340, ...P), corner(120, 190, 1, -1),
      dot(120, 40), dot(120, 340), dot(...P), right(108, 46, '*A*'), right(108, 346, '*A*′'), text(270, 228, '*P*'));
  },
  argand() {
    const s = 58; const X = (x) => 190 + s * x; const Y = (y) => 170 - s * y; const q = Math.sqrt(3);
    return svg(400, 340, axes(190, 170, 20, 370, 325, 14, 'Re', 'Im', ''), circle(190, 170, 2 * s, 'none', { 'stroke-width': 2.4 }), line(X(1), 20, X(1), 320, { 'stroke-width': 2.4 }), dot(X(1), Y(q), 5), dot(X(1), Y(-q), 5), dot(X(-2), 170, 5), left(X(1) + 10, Y(q) - 6, '1 + √3 i'), left(X(1) + 10, Y(-q) + 22, '1 − √3 i'), right(X(-2) - 4, 160, '−2'), left(X(2) + 5, 162, '2'), left(X(1) + 6, 193, '1'));
  },
  /* ---------- Mechanics ---------- */
  forcetime() {
    const X = (x) => 60 + 260 * x; const Y = (y) => 190 - 560 * y;
    return svg(400, 230, axes(60, 190, 40, 375, 210, 14, '*t*', '*F*'), path(curve((x) => x * (1 - x), 0, 1, X, Y), { 'stroke-width': 2.4 }), text(320, 220, '*T*'));
  },
  trucks() {
    const t = (x, fill) => rect(x, 60, 70, 36, fill) + circle(x + 18, 104, 8) + circle(x + 52, 104, 8);
    return svg(640, 150, hatch(20, 113, 620, 113, 1), t(40, '#d6d6d6'), t(220, '#fff'), t(370, '#fff'), t(520, '#fff'), arrow(50, 40, 110, 40), text(80, 28, '*u*'), both(292, 78, 368, 78), text(330, 68, '*d*'), both(442, 78, 518, 78), text(480, 68, '*d*'));
  },
  blockspring() {
    return svg(560, 180, hatch(20, 120, 520, 120, 1), hatch(520, 30, 520, 120, -1), rect(60, 80, 56, 40, '#dcdcdc'), text(88, 107, '2 kg'), arrow(62, 58, 114, 58), left(60, 44, '4 m s⁻¹'), spring(360, 100, 520, 100), both(118, 145, 358, 145), text(238, 170, '1 m'), dash(116, 122, 116, 152), dash(360, 106, 360, 152));
  },
  pulleyslope() {
    const a = 30; const [bx, by] = [60, 250]; const len = 330; const top = [bx + len * Math.cos(rad(a)), by - len * Math.sin(rad(a))];
    const at = (s, n) => [bx + s * Math.cos(rad(a)) - n * Math.sin(rad(a)), by - s * Math.sin(rad(a)) - n * Math.cos(rad(a))];
    const c = [top[0] + 12, top[1] - 16];
    return svg(480, 300, path(`M${bx} ${by}H${top[0]}V${top[1]}Z`), line(top[0], top[1], c[0], c[1]), circle(c[0], c[1], 14, '#fff'), dot(c[0], c[1], 2.5), `<g transform="rotate(${-a} ${at(130, 0)})">${rect(at(130, 0)[0], at(130, 0)[1] - 34, 50, 34, '#dcdcdc')}</g>`,
      text(...[at(155, 10)[0], at(155, 10)[1]], '*B*'), line(...at(180, 18), c[0] - 14 * Math.sin(rad(a)), c[1] - 14 * Math.cos(rad(a))), line(c[0] + 14, c[1], c[0] + 14, 130), rect(c[0] - 8, 130, 44, 40, '#dcdcdc'), text(c[0] + 14, 157, '*A*'), hatch(top[0], by, 470, by, 1), both(c[0] + 14, 172, c[0] + 14, 248), left(c[0] + 24, 218, '1.5 m'), arc(bx, by, 60, 0, a), text(bx + 82, by - 12, '30°'));
  },
  plank() {
    const X = (m) => 50 + 90 * m;
    return svg(640, 190, rect(50, 70, 540, 12, '#dcdcdc'), path(`M${X(1)} 82l-14 30h28zM${X(4.5)} 82l-14 30h28z`), text(40, 62, '*A*'), text(600, 62, '*B*'), text(X(1), 136, '*C*'), text(X(4.5), 136, '*D*'), both(50, 150, X(1), 150), text(X(0.5), 176, '1 m'), both(50, 40, X(4.5), 40), text(X(2.25), 30, '4.5 m'), dash(50, 34, 50, 156), dash(X(4.5), 34, X(4.5), 68));
  },
  crate() {
    return svg(400, 290, hatch(40, 240, 360, 240, 1), rect(160, 60, 80, 180, '#e4e4e4'), arrow(80, 110, 158, 110), text(100, 100, '*P*'), both(140, 112, 140, 238), right(132, 186, '*h*'), both(262, 60, 262, 238), left(272, 156, '1.8 m'), both(161, 272, 239, 272), left(250, 279, '0.8 m'));
  },
  laminacurve() {
    const X = (x) => 60 + 60 * x; const Y = (y) => 260 - 25 * y;
    return svg(330, 300, path(`${curve((x) => x * x, 0, 3, X, Y)}L${X(3)} 260Z`, { fill: '#dcdcdc', style: 'stroke:none' }), axes(60, 260, 40, 310, 280, 14), path(curve((x) => x * x, 0, 3, X, Y), { 'stroke-width': 2.4 }), line(X(3), 260, X(3), Y(9)), text(X(3), 288, '*B*'), left(X(3) + 8, Y(9) + 6, '*C*'), right(X(2.1), 130, '*y* = *x*²'));
  },
  discwithhole() {
    return svg(360, 280, circle(170, 140, 120, '#dcdcdc'), circle(235, 140, 55, '#fff'), dot(170, 140), dot(290, 140), right(162, 147, '*O*'), left(300, 147, '*T*'), arrow(170, 140, 85, 55), text(112, 104, '*a*'), dot(235, 140, 3), arrow(235, 140, 235, 86), left(240, 118, '*ka*'));
  },
  shelf() {
    return svg(380, 280, hatch(70, 20, 70, 270, 1), rect(70, 214, 240, 10, '#dcdcdc'), line(310, 219, 70, 39), dot(70, 39), dot(70, 219), dot(310, 219), right(52, 46, '*C*'), right(52, 226, '*A*'), left(320, 226, '*B*'), both(74, 250, 308, 250), text(190, 274, '2 m'), left(80, 140, '1.5 m'));
  },
  twostrings() {
    const s = 72; const P = [60, 40]; const Q = [60 + 5 * s, 40]; const R = [60 + 1.8 * s, 40 + 2.4 * s];
    return svg(480, 300, hatch(30, 40, 450, 40, -1), line(...P, ...R), line(...Q, ...R), dot(...P), dot(...Q), text(46, 66, '*P*'), text(Q[0] + 16, 66, '*Q*'), right(108, 146, '3 m'), left(326, 146, '4 m'), circle(R[0], R[1] + 14, 14, '#dcdcdc'), text(236, 292, 'Figure 1'), text(240, 70, '5 m'));
  },
  ringstring() {
    const s = 72; const P = [60, 40]; const Q = [60 + 5 * s, 40]; const R = [60, 40 + (12 / 7) * s];
    return svg(480, 290, hatch(30, 40, 450, 40, -1), line(...P, ...R), line(...Q, ...R), dot(...P), dot(...Q), text(42, 66, '*P*'), text(Q[0] + 16, 66, '*Q*'), circle(R[0], R[1], 8, '#fff', { 'stroke-width': 3 }), line(60, R[1] + 8, 60, R[1] + 34), circle(60, R[1] + 48, 14, '#dcdcdc'), arrow(R[0] - 10, R[1], R[0] - 54, R[1]), text(18, R[1] - 12, '*F*'), text(240, 70, '5 m'), left(80, R[1] + 56, '*W*'), text(236, 282, 'Figure 2'));
  },
  inclinepush() {
    const a = 35; const [bx, by] = [90, 250]; const w = 270; const p = (s, n) => [bx + s * Math.cos(rad(a)) - n * Math.sin(rad(a)), by - s * Math.sin(rad(a)) - n * Math.cos(rad(a))];
    const c = p(160, 20);
    return svg(420, 280, path(`M${bx} ${by}H${bx + w}V${r1(by - w * Math.tan(rad(a)))}Z`), `<g transform="rotate(${-a} ${p(130, 0)})">${rect(p(130, 0)[0], p(130, 0)[1] - 40, 60, 40, '#dcdcdc')}</g>`, arrow(c[0] - 130, c[1], c[0] - 32, c[1]), text(c[0] - 108, c[1] - 12, '*P*'), arc(bx, by, 60, 0, a), text(bx + 78, by - 16, '*θ*'));
  },
  ladder() {
    return svg(300, 330, hatch(230, 30, 230, 290, -1), hatch(50, 290, 230, 290, 1), line(105, 290, 230, 40, { 'stroke-width': 6 }), arc(105, 290, 44, 0, 63), text(162, 272, '*θ*'), right(156, 160, '2*a*'));
  },
  twoblocks() {
    return svg(420, 170, hatch(20, 130, 400, 130, 1), rect(70, 80, 240, 50, '#e6e6e6'), rect(110, 36, 90, 44, '#d2d2d2'), text(155, 66, '*A* 2 kg'), text(190, 113, '*B* 3 kg'), both(72, 60, 108, 60), left(18, 50, '0.5 m'));
  },
  twopaths() {
    const X = (x) => 50 + 8.4 * x; const Y = (y) => 270 - 8.4 * y; const f = (T) => (x) => x * T - 0.00784 * x * x * (1 + T * T);
    return svg(560, 325, arrow(30, 270, 540, 270), path(curve(f(3.576), 0, 33, X, Y), { 'stroke-width': 2 }), path(curve(f(0.676), 0, 56, X, Y), { 'stroke-width': 2 }), dot(50, 270), right(44, 296, '*O*'), dot(X(30), Y(10), 5), left(X(30) + 12, Y(10) - 6, '*T*'), dash(X(30), Y(10), X(30), 270), right(X(30) - 8, 236, '10 m'), both(52, 290, X(30), 290), text(176, 316, '30 m'));
  },
  dome() {
    const [ox, oy, a] = [200, 230, 160]; const t = 40; const P = [ox + a * Math.sin(rad(t)), oy - a * Math.cos(rad(t))];
    return svg(440, 270, hatch(20, 230, 420, 230, 1), path(`M${ox - a} ${oy}A${a} ${a} 0 0 1 ${ox + a} ${oy}Z`, { fill: '#ececec' }), dash(ox, oy, ox, 50), line(ox, oy, ...P), circle(P[0] + 6, P[1] - 8, 10, '#777'), dot(ox, oy), text(ox - 14, oy - 8, '*O*'), arc(ox, oy, 56, 90 - t, 90), text(ox + 26, oy - 68, '*θ*'), left(258, 176, '*a*'));
  },
  poletwostrings() {
    const s = 130; const A = [120, 40]; const B = [120, 40 + 1.5 * s]; const P = [120 + s, 40 + 0.75 * s];
    return svg(400, 280, line(120, 16, 120, 268, { 'stroke-width': 6 }), line(...A, ...P), line(...B, ...P), circle(...P, 9, '#777'), right(108, 47, '*A*'), right(108, B[1] + 7, '*B*'), both(60, 42, 60, B[1] - 2), right(52, 144, '1.5 m'), left(196, 80, '1.25 m'), left(196, 204, '1.25 m'), left(270, 145, '0.5 kg'), arc(120, 40, 44, 215, 325, { 'marker-end': 'url(#tip)' }));
  },
  dampedwave() {
    const X = (x) => 60 + 62 * x; const Y = (y) => 130 - 300 * y; const f = (x) => Math.exp(-x) * Math.sin(x);
    return svg(470, 190, axes(60, 130, 40, 455, 180, 14, '*t*', '*x*'), path(curve(f, 0, 6.2, X, Y, 300), { 'stroke-width': 2.4 }));
  },
  dragcrate() {
    return svg(400, 180, hatch(20, 145, 380, 145, 1), rect(100, 85, 100, 60, '#dcdcdc'), text(150, 122, '*m*'), arrow(200, 100, 310, 45), left(316, 44, '*P*'), dash(200, 100, 320, 100), arc(200, 100, 52, 0, 26.6), text(268, 92, '*θ*'));
  },
  slidingladder() {
    return svg(330, 300, hatch(80, 20, 80, 250, 1), hatch(80, 250, 310, 250, 1), line(80, 80, 208, 250, { 'stroke-width': 5 }), left(156, 156, '5 m'), right(56, 176, '*y*'), text(144, 288, '*x*'), arc(208, 250, 36, 127, 180), text(158, 238, '*θ*'), arrow(222, 236, 290, 236), left(222, 222, '0.5 m s⁻¹'));
  },
  paraboloid() {
    const X = (x) => 50 + 30 * x; const Y = (y) => 140 - 18 * y; const f = (x) => 2 * Math.sqrt(Math.max(0, x));
    return svg(410, 280, path(`${param((t) => [X(t * t), Y(2 * t)], -3, 3)}Z`, { fill: '#ececec', style: 'stroke:none' }), ellipse(X(9), 140, 20, 108, { fill: '#d6d6d6' }), arrow(20, 140, 390, 140), arrow(50, 260, 50, 14), text(384, 168, '*x*'), right(40, 28, '*y*'), right(42, 164, '*O*'), path(param((t) => [X(t * t), Y(2 * t)], 0, 3), { 'stroke-width': 2.6 }), path(param((t) => [X(t * t), Y(-2 * t)], 0, 3)), left(118, 44, '*y*² = 4*x*'), left(344, 162, '9'));
  },
  rotatingtube() {
    return svg(460, 260, `<g transform="rotate(-25 230 130)">${rect(40, 117, 380, 26, '#f0f0f0')}${circle(340, 130, 11, '#777')}${arrow(330, 160, 276, 160)}</g>`, dot(230, 130), text(218, 116, '*O*'), both(238, 111, 324, 71), text(272, 74, '*x*'), left(306, 142, '*u*'), arc(230, 130, 150, 190, 230, { 'marker-end': 'url(#tip)' }));
  },
  /* ---------- Physics ---------- */
  atgraph() {
    const [x, y, gx, gy] = [90, 30, 50, 50];
    return svg(560, 290, grid(x, y, 8 * gx, 4 * gy, gx, gy), arrow(x, y + 200, x + 425, y + 200), arrow(x, y + 200, x, 8), line(x, y, x + 400, y + 200, { 'stroke-width': 2.6 }), [0, 3, 6, 9, 12].map((v) => right(x - 10, y + 207 - (v * 200) / 12, String(v))).join(''), [2, 4, 6, 8].map((v) => text(x + v * gx, y + 226, `${v}.0`)).join(''), left(x + 8, 20, '*a* (m s⁻²)'), text(x + 200, y + 252, '*t* (s)'));
  },
  verticalcircle() {
    return svg(360, 330, circle(170, 165, 110, 'none', { class: 'dash' }), line(170, 165, 170, 55), dot(170, 165), circle(170, 55, 12, '#aaa'), circle(170, 275, 12, '#aaa'), arrow(184, 55, 250, 55), left(256, 62, '*v*~1~'), arrow(156, 275, 90, 275), right(82, 282, '*v*~2~'), left(178, 118, '*r*'));
  },
  chairride() {
    const t = 35; const end = [330 + 170 * Math.sin(rad(t)), 60 + 170 * Math.cos(rad(t))];
    return svg(490, 290, '<g transform="translate(45 0)">', line(200, 40, 200, 270, { 'stroke-width': 8 }), rect(70, 50, 260, 12, '#dcdcdc'), line(330, 60, ...end), line(70, 60, 400 - end[0], end[1]), rect(end[0] - 14, end[1], 28, 20, '#aaa'), rect(400 - end[0] - 14, end[1], 28, 20, '#aaa'), dash(330, 60, 330, 220), arc(330, 60, 70, 270, 305), text(352, 158, '*θ*'), left(390, 124, '6.0 m'), both(204, 34, 328, 34), text(266, 24, '4.0 m'), arc(200, 190, 60, 240, 300, { 'marker-end': 'url(#tip)' }), '</g>');
  },
  rodclay() {
    return svg(380, 300, hatch(130, 30, 250, 30, -1), rect(183, 36, 14, 210, '#dcdcdc'), dot(190, 40, 5), right(174, 62, 'pivot'), circle(80, 238, 12, '#777'), arrow(96, 238, 156, 238), text(100, 214, '12 m s⁻¹'), both(230, 40, 230, 246), left(240, 150, '0.50 m'));
  },
  yoyo() {
    return svg(320, 280, hatch(70, 30, 230, 30, -1), circle(170, 190, 70, '#ececec'), circle(170, 190, 16, '#bbb'), line(154, 30, 154, 190), arrow(170, 190, 219.5, 140.5), left(212, 172, '*R*'), dot(170, 190, 2.5), arrow(262, 160, 262, 230), left(272, 202, '*a*'), text(196, 212, '*r*'));
  },
  potentialhill() {
    const E = 6.0e24; const M = 7.3e22; const D = 3.84e8; const f = (x) => -6.67e-11 * (E / x + M / (D - x)) / 1e6;
    const X = (x) => 60 + (x / D) * 480; const Y = (v) => 50 - v * 13;
    return svg(620, 290, arrow(60, 50, 600, 50), arrow(60, 270, 60, 14), left(70, 26, '*V* (J kg⁻¹)'), right(50, 57, '0'), text(520, 40, 'distance'), path(curve(f, 2.45e7, 3.8e8 - 1.2e6 + 3.5e6, X, Y, 500), { 'stroke-width': 2.4 }), dot(X(3.4585e8), Y(-1.285), 4.5), text(X(3.4585e8), 95, '*X*'), dash(X(3.823e8), 50, X(3.823e8), 240), text(X(3.823e8) - 10, 264, 'surface of the Moon'));
  },
  rocketclocks() {
    const c = (x, l) => circle(x, 110, 20, '#fff') + line(x, 110, x, 96) + line(x, 110, x + 9, 114) + text(x, 74, l);
    return svg(600, 210, path('M90 50H430Q520 60 560 110Q520 160 430 170H90Z', { fill: '#f0f0f0' }), path('M90 70L50 60V160L90 150'), c(130, '*Q*'), c(450, '*P*'), both(152, 132, 428, 132), text(290, 158, '120 m'), arrow(230, 24, 360, 24), left(370, 31, 'acceleration'));
  },
  blackbody() {
    const B = (T) => (l) => 1 / (l ** 5 * (Math.exp(14.388 / (l * T)) - 1)); const X = (l) => 70 + 230 * l; const m = B(9)(0.322); const Y = (v) => 230 - (v / m) * 180;
    return svg(560, 280, arrow(70, 230, 540, 230), arrow(70, 230, 70, 14), path(curve((l) => B(9)(l), 0.06, 1.9, X, Y, 300), { 'stroke-width': 2.4 }), left(200, 80, 'star *Y* (9000 K)'), text(400, 260, 'wavelength'), left(80, 24, 'power per unit area per unit wavelength'));
  },
  helix() {
    const d = param((t) => [150 + 13.5 * t, 120 - 42 * Math.sin(t)], 0, 27, 500);
    return svg(620, 230, [60, 100, 140, 180].map((y) => line(20, y, 600, y, { class: 'g2' })).join(''), arrow(540, 60, 600, 60), left(560, 48, '*B*'), arrow(40, 160, 104, 123), dash(104, 123, 150, 97), dash(40, 160, 130, 160), arc(40, 160, 50, 0, 30), text(108, 152, '30°'), circle(40, 160, 7, '#777'), left(14, 192, 'proton'), path(d, { 'stroke-width': 2.2 }), both(150 + 13.5 * 2.5 * Math.PI, 200, 150 + 13.5 * 4.5 * Math.PI, 200), text(150 + 13.5 * 3.5 * Math.PI, 224, '*d*'), dash(256, 82, 256, 206), dash(341, 82, 341, 206));
  },
  spectrometer() {
    const cr = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) cr.push(cross(300 + i * 46, 42 + j * 46, 4)); // the field goes into the page
    const y = 268;
    return svg(620, 300, rect(278, 20, 280, 236), cr.join(''), text(420, 288, 'uniform field, 0.25 T'), arrow(20, 236, 90, 236), left(16, 214, 'ions'), line(100, 214, 250, 214, { 'stroke-width': 5 }), line(100, 258, 250, 258, { 'stroke-width': 5 }), text(175, 288, 'velocity selector'), line(90, 236, 278, 236), path('M278 236A80 80 0 0 0 278 76', { 'stroke-width': 2.2 }), path('M278 236A98 98 0 0 0 278 40', { 'stroke-width': 2.2 }), line(278, 20, 278, 222, { 'stroke-width': 5 }), right(200, 130, 'detector'), arrow(204, 124, 270, 124), both(262, 42, 262, 74), right(252, 66, '∆*x*'));
  },
  earthtunnel() {
    return svg(340, 300, circle(170, 150, 125, '#ececec'), rect(162, 26, 16, 248, '#fff'), dot(170, 150, 3), circle(170, 84, 8, '#777'), both(196, 88, 196, 150), left(204, 126, '*x*'), line(170, 150, 210, 150, { class: 'thin' }), arrow(170, 150, 258.4, 238.4), left(210, 222, '*R*'));
  },
  energygraph() {
    const [x, y, g] = [90, 34, 50]; const cx = x + 4 * g; const f = (d) => 0.05 * (1 - (d / 0.08) ** 2);
    const X = (d) => cx + (d / 0.02) * g;
    const Y2 = (e) => y + 200 - e * 4000;
    return svg(560, 300, grid(x, y, 8 * g, 200, g, 40), arrow(x - 10, y + 200, x + 425, y + 200), arrow(cx, y + 200, cx, 10), path(curve(f, -0.08, 0.08, X, Y2), { 'stroke-width': 2.6 }), [1, 2, 3, 4, 5].map((v) => right(x - 8, y + 207 - 40 * v, `0.0${v}0`)).join(''), [-8, -4, 0, 4, 8].map((v) => text(cx + v * 25, y + 226, v ? `${v < 0 ? '−' : ''}0.0${Math.abs(v)}0` : '0')).join(''), left(cx + 10, 22, 'kinetic energy (J)'), text(cx, y + 254, 'displacement (m)'));
  },
  stringpulley() {
    const f = (x) => 26 * Math.sin((2 * Math.PI * (x - 120)) / 340); const id = (v) => v;
    return svg(600, 250, rect(50, 90, 70, 60, '#dcdcdc'), text(86, 176, 'vibration'), text(86, 198, 'generator'), path(curve((x) => 100 - f(x), 120, 460, id, id)), path(curve((x) => 100 + f(x), 120, 460, id, id), { class: 'dash' }), circle(464, 116, 16, '#fff'), dot(464, 116, 2.5), line(464, 116, 440, 156), hatch(390, 156, 452, 156, 1), line(480, 116, 480, 176), rect(462, 176, 36, 36, '#aaa'), both(122, 46, 458, 46), text(290, 36, '1.20 m'), dash(120, 44, 120, 88), dash(460, 44, 460, 96));
  },
  wedge() {
    return svg(560, 200, line(40, 150, 500, 150, { 'stroke-width': 7 }), `<g transform="rotate(-4 40 143)">${line(40, 143, 500, 143, { 'stroke-width': 7 })}</g>`, circle(484, 129, 15, '#aaa'), left(508, 134, 'wire'), [150, 240, 330].map((x) => arrow(x, 30, x, 92)).join(''), left(346, 48, '589 nm'), both(42, 176, 482, 176), text(260, 198, '0.100 m'));
  },
  doubleslitfilm() {
    return svg(600, 270, arrow(20, 130, 90, 130), left(14, 112, '633 nm'), line(110, 20, 110, 88, { 'stroke-width': 5 }), line(110, 98, 110, 162, { 'stroke-width': 5 }), line(110, 172, 110, 240, { 'stroke-width': 5 }), rect(114, 76, 9, 34, '#bbb'), left(130, 66, 'plastic'), dash(110, 130, 520, 130), line(520, 20, 520, 240, { 'stroke-width': 5 }), left(532, 137, '*O*'), text(520, 264, 'screen'), text(110, 264, 'slits'), both(130, 222, 516, 222), text(320, 212, '2.40 m'));
  },
  threefilters() {
    const f = (x, ang, l) => ellipse(x, 100, 26, 60, { fill: '#ececec' }) + `<g transform="translate(${x} 100) skewY(0) scale(0.45 1) rotate(${-ang})">${both(-50, 0, 50, 0)}</g>` + text(x, 190, l);
    return svg(600, 220, arrow(20, 100, 118, 100), left(10, 78, 'unpolarised'), left(10, 132, '8.0 W m⁻²'), f(160, 90, '*A*'), line(186, 100, 294, 100), f(320, 45, '*C*'), line(346, 100, 454, 100), f(480, 0, '*B*'), arrow(506, 100, 580, 100));
  },
  brewster() {
    const O = [280, 150]; const p = (a, r) => [O[0] + r * Math.sin(rad(a)), O[1] - r * Math.cos(rad(a))];
    const q = (a, r) => [O[0] + r * Math.sin(rad(a)), O[1] + r * Math.cos(rad(a))];
    return svg(560, 290, `<rect x="110" y="150" width="340" height="120" fill="#ececec"/>`, line(...p(-56, 170), ...p(-56, 80)), arrow(...p(-56, 170), ...p(-56, 85)), line(...p(-56, 85), ...O), arrow(...O, ...p(56, 170)), arrow(...O, ...q(34, 118)), dash(280, 20, 280, 262), arc(280, 150, 50, 34, 146), text(302, 88, '112°').replace('302', '308'), left(120, 260, 'plastic'), right(140, 84, 'incident'), left(420, 84, 'reflected'), left(354, 240, 'refracted'));
  },
  chargedspheres() {
    const s = 210; const t = 16; const T = [190, 40]; const x = s * Math.sin(rad(t)); const y = s * Math.cos(rad(t));
    return svg(400, 290, hatch(110, 40, 270, 40, -1), line(...T, T[0] - x, T[1] + y), line(...T, T[0] + x, T[1] + y), dash(190, 40, 190, 270), circle(T[0] - x, T[1] + y, 13, '#ccc'), circle(T[0] + x, T[1] + y, 13, '#ccc'), text(T[0] - x, T[1] + y + 36, '*Q*'), text(T[0] + x, T[1] + y + 36, '*Q*'), arc(190, 40, 84, 254, 286), text(166, 218, '8.0°'), text(214, 218, '8.0°'), left(248, 126, '0.50 m'));
  },
  floatingwire() {
    return svg(520, 200, line(40, 70, 440, 70, { 'stroke-width': 5 }), line(40, 150, 440, 150, { 'stroke-width': 5 }), left(452, 77, '*W*~2~'), left(452, 157, '*W*~1~'), text(110, 54, '20.0 A'), text(110, 184, '50.0 A'), both(260, 74, 260, 146), left(270, 118, '*r*'));
  },
  rlcircuit() {
    return svg(600, 220, line(70, 50, 150, 50), line(150, 50, 186, 30), dot(150, 50, 3), dot(192, 50, 3), text(170, 22, '*S*'), line(192, 50, 240, 50), rect(240, 38, 80, 24, '#fff'), text(280, 28, '24 Ω'), line(320, 50, 400, 50), line(400, 50, 400, 90), path('M400 90a10 10 0 0 1 0 20a10 10 0 0 1 0 20a10 10 0 0 1 0 20a10 10 0 0 1 0 20'), line(400, 170, 400, 200), line(400, 200, 70, 200), line(70, 200, 70, 131), line(70, 119, 70, 50), line(50, 119, 90, 119), line(59, 131, 81, 131, { 'stroke-width': 4 }), left(100, 132, '12 V'), right(388, 137, '0.60 H'), dot(400, 72, 3), dot(400, 186, 3), line(400, 72, 490, 72), line(490, 72, 490, 114), circle(490, 130, 16, '#fff'), line(490, 114, 490, 125), line(490, 135, 490, 146), line(482, 125, 498, 125), line(482, 135, 498, 135), line(490, 146, 490, 186), line(490, 186, 400, 186), left(516, 137, 'neon lamp'));
  },
  defibrillator() {
    return svg(560, 240, line(60, 50, 110, 50), rect(110, 38, 70, 24, '#fff'), text(145, 28, 'resistor'), line(180, 50, 240, 50), dot(244, 50, 3), line(270, 80, 247, 52), dot(290, 50, 3), line(270, 80, 270, 118), line(246, 118, 294, 118, { 'stroke-width': 3 }), line(246, 130, 294, 130, { 'stroke-width': 3 }), line(270, 130, 270, 200), left(304, 131, '150 µF'), line(290, 50, 450, 50), line(450, 50, 450, 90), rect(438, 90, 24, 70, '#fff'), left(472, 120, 'patient'), left(472, 144, '50 Ω'), line(450, 160, 450, 200), line(450, 200, 60, 200), line(60, 200, 60, 140), line(60, 100, 60, 50), dot(60, 104, 3), dot(60, 136, 3), left(72, 128, '2.0 kV'));
  },
  slidingmasses() {
    return svg(560, 170, rect(60, 76, 440, 8, '#dcdcdc'), rect(120, 60, 40, 40, '#aaa'), rect(400, 60, 40, 40, '#aaa'), text(140, 50, '*m*'), text(420, 50, '*m*'), circle(280, 80, 9, '#fff'), dot(280, 80, 3), text(280, 60, 'axle'), both(140, 126, 278, 126), both(282, 126, 420, 126), text(210, 152, '*d*'), text(350, 152, '*d*'), dash(280, 90, 280, 134), dash(140, 100, 140, 134), dash(420, 100, 420, 134));
  },
  inertiagraph() {
    const [x, y, g] = [100, 30, 60]; const X = (v) => x + (v / 0.005) * g; const Y = (v) => y + 5 * g - (v / 3) * g;
    const pts = [[0.0025, 2.24], [0.0064, 3.75], [0.01, 5.26], [0.0144, 6.96], [0.0196, 9.12], [0.0256, 11.48]];
    return svg(600, 400, grid(x, y, 7 * g, 5 * g, g, g), arrow(x, y + 5 * g, x + 7 * g + 20, y + 5 * g), arrow(x, y + 5 * g, x, 6), line(X(0), Y(1.21), X(0.03), Y(1.21 + 402 * 0.03), { 'stroke-width': 2 }), pts.map(([a, b]) => cross(X(a), Y(b))).join(''), [0, 3, 6, 9, 12, 15].map((v) => right(x - 10, Y(v) + 7, String(v))).join(''), [1, 2, 3, 4, 5, 6, 7].map((v) => text(x + v * g, y + 5 * g + 26, (v * 0.005).toFixed(3))).join(''), left(x + 10, 20, '*I* (× 10⁻³ kg m²)'), text(x + 3.5 * g, y + 5 * g + 56, '*d*² (m²)'));
  },
  loggraph() {
    const [x, y, g] = [100, 30, 60]; const X = (v) => x + ((v - 8.4) / 0.2) * g; const Y = (v) => y + 5 * g - ((v - 5) / 0.3) * g;
    const pts = [[4.22e8, 1.53e5], [6.71e8, 3.07e5], [1.07e9, 6.18e5], [1.88e9, 1.44e6]].map((p) => p.map(Math.log10));
    return svg(560, 400, grid(x, y, 6 * g, 5 * g, g, g), arrow(x, y + 5 * g, x + 6 * g + 20, y + 5 * g), arrow(x, y + 5 * g, x, 6), line(X(8.52), Y(1.5 * 8.52 - 7.754), X(9.4), Y(1.5 * 9.4 - 7.754), { 'stroke-width': 2 }), pts.map(([a, b]) => cross(X(a), Y(b))).join(''), [5, 5.3, 5.6, 5.9, 6.2, 6.5].map((v) => right(x - 10, Y(v) + 7, v.toFixed(1))).join(''), [8.4, 8.6, 8.8, 9, 9.2, 9.4, 9.6].map((v) => text(X(v), y + 5 * g + 26, v.toFixed(1))).join(''), left(x + 10, 20, 'lg *T*'), text(x + 3 * g, y + 5 * g + 56, 'lg *r*'));
  },
  dropgraph() {
    const [x, y, g] = [100, 30, 60]; const X = (v) => x + (v / 0.2) * g; const Y = (v) => y + 5 * g - (v / 0.1) * g;
    const pts = [[0.316, 0.158], [0.447, 0.217], [0.632, 0.301], [0.775, 0.365], [0.894, 0.419]];
    return svg(560, 400, grid(x, y, 5 * g, 5 * g, g, g), arrow(x, y + 5 * g, x + 5 * g + 20, y + 5 * g), arrow(x, y + 5 * g, x, 6), line(X(0), Y(0.015), X(1), Y(0.467), { 'stroke-width': 2 }), pts.map(([a, b]) => cross(X(a), Y(b))).join(''), [0, 1, 2, 3, 4, 5].map((v) => right(x - 10, y + 5 * g - v * g + 7, (v / 10).toFixed(1))).join(''), [1, 2, 3, 4, 5].map((v) => text(x + v * g, y + 5 * g + 26, (v / 5).toFixed(1))).join(''), left(x + 10, 20, '*t* (s)'), text(x + 2.5 * g, y + 5 * g + 56, '√*s* (m^½^)'));
  },
};
