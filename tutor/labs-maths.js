/* The Maths experiments. How one is written is explained in labs.js. */

const CURVES = {
  cubic: { name: 'y = x³ − 3x', f: (x) => x ** 3 - 3 * x, d: (x) => 3 * x * x - 3, dd: (x) => 6 * x, tex: ['x^3-3x', '3x^2-3', '6x'], x: [-2.5, 2.5], y: [-6, 6] },
  exp: { name: 'y = eˣ', f: Math.exp, d: Math.exp, dd: Math.exp, tex: ['e^x', 'e^x', 'e^x'], x: [-3, 2.2], y: [-1, 9] },
  sin: {
    name: 'y = sin 2x',
    f: (x) => Math.sin(2 * x),
    d: (x) => 2 * Math.cos(2 * x),
    dd: (x) => -4 * Math.sin(2 * x),
    tex: ['\\sin2x', '2\\cos2x', '-4\\sin2x'],
    x: [-3.2, 3.2],
    y: [-2.4, 2.4],
  },
  atan: {
    name: 'y = tan⁻¹ x',
    f: Math.atan,
    d: (x) => 1 / (1 + x * x),
    dd: (x) => (-2 * x) / (1 + x * x) ** 2,
    tex: ['\\tan^{-1}x', '\\dfrac{1}{1+x^2}', '\\dfrac{-2x}{(1+x^2)^2}'],
    x: [-5, 5],
    y: [-2, 2],
  },
};
lab('tangent', {
  title: 'Slide along the curve',
  about: 'The green curve is the gradient. Its height is the slope of the blue one.',
  controls: [
    ['c', 'Curve', Object.entries(CURVES).map(([k, c]) => [k, c.name]), 'cubic'],
    ['x', 'Position along it (0 to 100)', 0, 100, 1, 25, '%'],
    ['h', 'Gap h to a second point', 0, 1, 0.01, 0.6, ''],
  ],
  toggles: [['d', 'Show the gradient curve', true]],
  draw(g, v) {
    const { c, x, d } = onCurve(v);
    const ax = g.axes([34, 14, g.W - 12, g.H - 26], c.x, c.y);
    if (v.d) g.plot(ax, c.d, 'c3 dash');
    g.plot(ax, c.f, 'c1 thick');
    const m = c.d(x);
    g.plot(ax, (q) => c.f(x) + m * (q - x), 'c2');
    if (v.h > 0) {
      const s = (c.f(x + v.h) - c.f(x)) / v.h;
      g.plot(ax, (q) => c.f(x) + s * (q - x), 'c4 dash').dot(ax.X(x + v.h), ax.Y(c.f(x + v.h)), 5, 'c4');
    }
    if (v.d) g.line(ax.X(x), ax.Y(0), ax.X(x), ax.Y(d), 'c3 thin').dot(ax.X(x), ax.Y(d), 4, 'c3');
    g.dot(ax.X(x), ax.Y(c.f(x)), 6, 'c2');
  },
  now(v) {
    const { c, x, d } = onCurve(v);
    return [
      ['x', fx(x)],
      ['Gradient of the tangent (orange)', fx(d)],
      ['Gradient of the line through both points (pink)', v.h ? fx((c.f(x + v.h) - c.f(x)) / v.h) : 'needs two points'],
      ['Second derivative', `${fx(c.dd(x))}${c.dd(x) > 0.02 ? ', curving up' : c.dd(x) < -0.02 ? ', curving down' : ''}`],
    ];
  },
  work(v) {
    const { c, x, d } = onCurve(v);
    return [
      `$y=${c.tex[0]}$ gives $\\dfrac{dy}{dx}=${c.tex[1]}$ and $\\dfrac{d^2y}{dx^2}=${c.tex[2]}$`,
      `At $x=${tx(x)}$: height $${tx(c.f(x))}$, gradient $${tx(d)}$`,
      `Tangent: $y-(${tx(c.f(x))})=${tx(d)}(x-(${tx(x)}))$`,
    ];
  },
  tries: [
    [
      'Shrink h to almost nothing. What happens to the pink line?',
      { c: 'cubic', x: 70, h: 0.05 },
      'It turns into the orange one. That is what differentiating **is**: the slope between two points, as the gap closes.',
    ],
    ['Slide until the tangent is flat. Where is the green curve?', { c: 'cubic', x: 30, h: 0 }, 'Crossing the x-axis. A stationary point is where $\\dfrac{dy}{dx}=0$.'],
    ['Look at y = eˣ. Where is its gradient curve?', { c: 'exp', x: 60, h: 0 }, 'Right on top of it. $e^x$ is the function whose slope equals its height.'],
  ],
});
function onCurve(v) {
  const c = CURVES[v.c];
  const x = c.x[0] + ((c.x[1] - c.x[0]) * v.x) / 100;
  return { c, x, d: c.d(x) };
}

const SHAPES = {
  sqrt: {
    name: 'y = √x',
    f: (x) => Math.sqrt(Math.max(0, x)),
    sq: 'x',
    V: (b) => (Math.PI * b * b) / 2,
    F: '\\tfrac12x^2',
    A: (b) => (2 / 3) * b ** 1.5,
    Fa: '\\tfrac23x^{3/2}',
    t: '\\sqrt x',
  },
  line: { name: 'y = x ÷ 2', f: (x) => x / 2, sq: '\\tfrac14x^2', V: (b) => (Math.PI * b ** 3) / 12, F: '\\tfrac1{12}x^3', A: (b) => (b * b) / 4, Fa: '\\tfrac14x^2', t: '\\tfrac12x' },
  exp: {
    name: 'y = e^(−x/2)·2',
    f: (x) => 2 * Math.exp(-x / 2),
    sq: '4e^{-x}',
    V: (b) => 4 * Math.PI * (1 - Math.exp(-b)),
    F: '-4e^{-x}',
    A: (b) => 4 * (1 - Math.exp(-b / 2)),
    Fa: '-4e^{-x/2}',
    t: '2e^{-x/2}',
  },
};
lab('discs', {
  title: 'Spin an area into a solid',
  about: 'Each slice is a thin disc of radius y. Its volume is π × radius² × thickness, so y is squared before you integrate.',
  controls: [
    ['c', 'Curve', Object.entries(SHAPES).map(([k, s]) => [k, s.name]), 'sqrt'],
    ['b', 'From x = 0 to x =', 0.5, 4, 0.1, 4, ''],
    ['n', 'Number of slices', 1, 40, 1, 6, ''],
    ['s', 'How far round it has spun', 0, 360, 10, 360, '°'],
  ],
  draw(g, v) {
    const s = SHAPES[v.c];
    const ax = g.axes([30, 14, g.W - 14, g.H - 14], [-0.4, 4.6], [-2.4, 2.4], { ticks: false, x: 'x', y: 'y' });
    const w = v.b / v.n;
    const turn = v.s / 360;
    const q = (x) => Math.max(2, s.f(x) * 0.16 * (ax.X(1) - ax.X(0)));
    for (let i = 0; i < v.n; i++) {
      const x = (i + 0.5) * w;
      const y = s.f(x);
      const [l, r] = [ax.X(i * w), ax.X((i + 1) * w)];
      const low = ax.Y(-y * Math.min(1, turn * 2 > 1 ? turn : 0));
      g.rect(l, ax.Y(y), r - l, (turn > 0.5 ? ax.Y(-y * (turn - 0.5) * 2) : ax.Y(0)) - ax.Y(y), 'c1 wash');
      if (turn === 1) g.ellipse(r, ax.Y(0), q(x), ax.Y(0) - ax.Y(y), 'c1 thin');
      void low;
    }
    g.plot(ax, s.f, 'c2 thick', 0, 4.5);
    if (turn > 0.5) g.plot(ax, (x) => -s.f(x) * (turn - 0.5) * 2, 'c2 dash', 0, v.b);
    const x = ax.X(v.b * 0.7);
    g.line(x, ax.Y(0), x, ax.Y(s.f(v.b * 0.7)), 'c3 thick').text(x + 8, ax.Y(s.f(v.b * 0.7) / 2) + 4, 'radius = y', 'c3', 'start');
  },
  now(v) {
    const s = SHAPES[v.c];
    const w = v.b / v.n;
    let sum = 0;
    for (let i = 0; i < v.n; i++) sum += Math.PI * s.f((i + 0.5) * w) ** 2 * w;
    return [
      [`${v.n === 1 ? '1 disc adds' : `${v.n} discs add`} up to`, fx(sum, 3)],
      ['Exact volume', fx(s.V(v.b), 3)],
      ['Area under the curve', fx(s.A(v.b), 3)],
    ];
  },
  work(v) {
    const s = SHAPES[v.c];
    return [
      `$V=\\displaystyle\\pi\\int_0^{${tx(v.b)}}y^2\\,dx=\\pi\\int_0^{${tx(v.b)}}${s.sq}\\,dx$. Here $y=${s.t}$ was **squared first**`,
      `$=\\pi\\Big[${s.F}\\Big]_0^{${tx(v.b)}}=${tx(s.V(v.b), 3)}$`,
    ];
  },
  tries: [
    ['Go from 6 slices to 40.', { n: 40, s: 360 }, 'The total closes in on the exact volume. The integral is what it becomes when the slices are endlessly thin.'],
    ['Is the volume just π times the area?', { c: 'line', b: 4, n: 10, s: 360 }, 'No. Compare the two numbers. You must square $y$ inside the integral, not square the answer.'],
  ],
});

lab('accumulate', {
  title: 'Area that counts below as minus',
  about: 'The lower curve is the running total. Its slope at any point is the height of the upper one.',
  controls: [
    ['a', 'Start at a', -3, 3, 0.1, 0, ''],
    ['b', 'Stop at b', -3, 3, 0.1, 2, ''],
    [
      'c',
      'Function',
      [
        ['0', 'y = x³ − 3x  (odd)'],
        ['1', 'y = x² − 1  (even)'],
        ['2', 'y = cos x'],
      ],
      '0',
    ],
  ],
  draw(g, v) {
    const c = SUMS[v.c];
    const m = g.H / 2;
    const ax = g.axes([34, 12, g.W - 12, m - 14], [-3, 3], c.y);
    const up = (x) => Math.max(0, c.f(x));
    const dn = (x) => Math.min(0, c.f(x));
    g.area(ax, up, v.a, v.b, 'c3 wash')
      .area(ax, dn, v.a, v.b, 'c4 wash')
      .plot(ax, c.f, 'c1 thick')
      .line(ax.X(v.a), ax.top, ax.X(v.a), ax.b, 'mut dash')
      .line(ax.X(v.b), ax.top, ax.X(v.b), ax.b, 'ink dash')
      .text(ax.X(v.a), ax.b + 12, 'a', 'mut')
      .text(ax.X(v.b), ax.b + 12, 'b');
    const bx = g.axes([34, m + 14, g.W - 12, g.H - 16], [-3, 3], c.Y, { y: 'total from a to x' });
    const T = (x) => c.F(x) - c.F(v.a);
    g.plot(bx, T, 'c2 thick').dot(bx.X(v.b), clamp(bx.Y(T(v.b)), bx.top, bx.b), 6, 'c2');
  },
  now(v) {
    const c = SUMS[v.c];
    let area = 0;
    const n = 600;
    for (let i = 0; i < n; i++) area += (Math.abs(c.f(v.a + ((i + 0.5) * (v.b - v.a)) / n)) * Math.abs(v.b - v.a)) / n;
    return [
      ['The integral', fx(c.F(v.b) - c.F(v.a))],
      ['The real area', fx(area)],
      ['Height of the curve at b', fx(c.f(v.b))],
    ];
  },
  work(v) {
    const c = SUMS[v.c];
    return [
      `$\\displaystyle\\int_{${tx(v.a)}}^{${tx(v.b)}}${c.tex}\\,dx=\\Big[${c.Tex}\\Big]_{${tx(v.a)}}^{${tx(v.b)}}=${tx(c.F(v.b))}-(${tx(c.F(v.a))})=${tx(c.F(v.b) - c.F(v.a))}$`,
      v.b < v.a ? 'You went backwards, from right to left, so the sign is swapped' : 'Green counts as plus, pink counts as minus',
    ];
  },
  tries: [
    [
      'With the odd function, go from −2 to 2. What is the integral?',
      { a: -2, b: 2, c: '0' },
      'Zero. An odd function has a pink copy of every green piece. The real **area** is not zero, so split it where the curve crosses the axis.',
    ],
    ['Now the even one, from −2 to 2.', { a: -2, b: 2, c: '1' }, 'Both halves are the same, so it is twice the integral from 0 to 2.'],
  ],
});
const SUMS = [
  { f: (x) => x ** 3 - 3 * x, F: (x) => x ** 4 / 4 - 1.5 * x * x, tex: '(x^3-3x)', Tex: '\\tfrac14x^4-\\tfrac32x^2', y: [-5, 5], Y: [-5, 7] },
  { f: (x) => x * x - 1, F: (x) => x ** 3 / 3 - x, tex: '(x^2-1)', Tex: '\\tfrac13x^3-x', y: [-2, 6], Y: [-7, 7] },
  { f: Math.cos, F: Math.sin, tex: '\\cos x', Tex: '\\sin x', y: [-1.5, 1.5], Y: [-2.2, 2.2] },
];

lab('parametric', {
  title: 'A point that draws a curve',
  about: 'x and y each depend on t. Watch the two arrows: the slope is the up arrow divided by the across arrow.',
  controls: [
    [
      'c',
      'Path',
      [
        ['0', 'x = 3cos t, y = 2sin t'],
        ['1', 'x = t² − 2, y = t³ − 3t'],
        ['2', 'x = t − sin t, y = 1 − cos t  (a rolling wheel)'],
      ],
      '0',
    ],
    ['t', 't', 0, 100, 1, 15, '%'],
  ],
  toggles: [['parts', 'dx/dt and dy/dt', true]],
  draw(g, v) {
    const { c, t } = onPath(v);
    const k = Math.min((g.W - 30) / (c.X[1] - c.X[0]), (g.H - 30) / (c.Y[1] - c.Y[0]));
    const mx = (c.X[0] + c.X[1]) / 2;
    const my = (c.Y[0] + c.Y[1]) / 2;
    const hw = (g.W - 30) / 2 / k;
    const hh = (g.H - 30) / 2 / k;
    const ax = g.axes([15, 15, g.W - 15, g.H - 15], [mx - hw, mx + hw], [my - hh, my + hh], { x: 'x', y: 'y' });
    const at = (q) => [ax.X(c.x(q)), ax.Y(c.y(q))];
    g.poly(
      Array.from({ length: 161 }, (_, i) => at(c.t[0] + ((c.t[1] - c.t[0]) * i) / 160)),
      'c1 thick',
    );
    const [x, y] = at(t);
    const [dx, dy] = [c.dx(t), c.dy(t)];
    const n = Math.hypot(dx, dy);
    if (n > 0.02) g.line(x - (dx / n) * 90, y + (dy / n) * 90, x + (dx / n) * 90, y - (dy / n) * 90, 'mut dash');
    const z = Math.min(26, 80 / Math.max(1, n));
    if (v.parts) g.arrow(x, y, dx * z, 0, 'c2', 'dx/dt').arrow(x + dx * z, y, 0, -dy * z, 'c3', 'dy/dt');
    g.dot(x, y, 6);
  },
  now(v) {
    const { c, t } = onPath(v);
    const [dx, dy] = [c.dx(t), c.dy(t)];
    return [
      ['t', fx(t)],
      ['dx/dt', fx(dx)],
      ['dy/dt', fx(dy)],
      ['Slope dy/dx', Math.abs(dx) < 0.03 ? 'vertical tangent' : fx(dy / dx)],
      ['Speed', fx(Math.hypot(dx, dy))],
    ];
  },
  work(v) {
    const { c, t } = onPath(v);
    return [
      `$\\dfrac{dx}{dt}=${c.tex[0]}$ and $\\dfrac{dy}{dt}=${c.tex[1]}$, so $\\dfrac{dy}{dx}=\\dfrac{${c.tex[1]}}{${c.tex[0]}}$`,
      `$\\dfrac{d^2y}{dx^2}=\\dfrac{d}{dt}\\left(\\dfrac{dy}{dx}\\right)\\div\\dfrac{dx}{dt}=${c.tex[2]}$. You must divide by $\\dfrac{dx}{dt}$ **again**`,
      Math.abs(c.dx(t)) < 0.03 ? 'Here $\\dfrac{dx}{dt}=0$, so the tangent is vertical' : `At $t=${tx(t)}$ the slope is $${tx(c.dy(t) / c.dx(t))}$`,
    ];
  },
  tries: [
    ['Find a flat tangent on the loop curve. Which derivative is zero?', { c: '1', t: 72 }, '$\\dfrac{dy}{dt}=0$, at $t=1$ and $t=-1$. A vertical tangent is $\\dfrac{dx}{dt}=0$ instead.'],
    ['On the wheel, when is the point not moving at all?', { c: '2', t: 0 }, 'When it touches the ground: both derivatives are zero there.'],
  ],
});
const PATHS = [
  {
    x: (t) => 3 * Math.cos(t),
    y: (t) => 2 * Math.sin(t),
    dx: (t) => -3 * Math.sin(t),
    dy: (t) => 2 * Math.cos(t),
    t: [0, 2 * Math.PI],
    X: [-3.6, 3.6],
    Y: [-2.6, 2.6],
    tex: ['-3\\sin t', '2\\cos t', '-\\dfrac{2}{9\\sin^3t}'],
  },
  {
    x: (t) => t * t - 2,
    y: (t) => t ** 3 - 3 * t,
    dx: (t) => 2 * t,
    dy: (t) => 3 * t * t - 3,
    t: [-2.1, 2.1],
    X: [-2.4, 2.8],
    Y: [-3.2, 3.2],
    tex: ['2t', '3t^2-3', '\\dfrac{3t^2+3}{4t^3}'],
  },
  {
    x: (t) => t - Math.sin(t),
    y: (t) => 1 - Math.cos(t),
    dx: (t) => 1 - Math.cos(t),
    dy: Math.sin,
    t: [0, 4 * Math.PI],
    X: [-0.5, 13],
    Y: [-0.6, 2.6],
    tex: ['1-\\cos t', '\\sin t', '-\\dfrac{1}{(1-\\cos t)^2}'],
  },
];
function onPath(v) {
  const c = PATHS[v.c];
  return { c, t: c.t[0] + ((c.t[1] - c.t[0]) * v.t) / 100 };
}

lab('implicit', {
  title: 'Slope on a curve you cannot untangle',
  about: 'x² + xy + y² = 12. The slope needs both x and y, so put both coordinates in.',
  controls: [['q', 'Go round the curve', 0, 360, 1, 40, '°']],
  draw(g, v) {
    const s = tilted(v);
    const k = Math.min(g.W - 30, g.H - 30) / 10;
    const hw = (g.W - 30) / 2 / k;
    const hh = (g.H - 30) / 2 / k;
    const ax = g.axes([15, 15, g.W - 15, g.H - 15], [-hw, hw], [-hh, hh], { x: 'x', y: 'y' });
    g.poly(
      Array.from({ length: 121 }, (_, i) => {
        const p = tilted({ q: i * 3 });
        return [ax.X(p.x), ax.Y(p.y)];
      }),
      'c1 thick',
    );
    const n = Math.hypot(s.up, s.dn);
    const [ux, uy] = [s.dn / n, s.up / n];
    const [x, y] = [ax.X(s.x), ax.Y(s.y)];
    g.line(x - ux * 110, y + uy * 110, x + ux * 110, y - uy * 110, 'c2').dot(x, y, 6);
  },
  now(v) {
    const s = tilted(v);
    return [
      ['x', fx(s.x)],
      ['y', fx(s.y)],
      ['Slope', Math.abs(s.dn) < 0.06 ? 'vertical' : fx(s.up / s.dn)],
    ];
  },
  work(v) {
    const s = tilted(v);
    return [
      'Differentiate every term with respect to $x$: $2x+\\left(y+x\\dfrac{dy}{dx}\\right)+2y\\dfrac{dy}{dx}=0$',
      'Collect: $\\dfrac{dy}{dx}(x+2y)=-(2x+y)$, so $\\dfrac{dy}{dx}=-\\dfrac{2x+y}{x+2y}$',
      Math.abs(s.dn) < 0.06
        ? 'Here $x+2y=0$, so the tangent is vertical'
        : `At $(${tx(s.x)},\\,${tx(s.y)})$: $\\dfrac{dy}{dx}=-\\dfrac{${tx(2 * s.x + s.y)}}{${tx(s.x + 2 * s.y)}}=${tx(s.up / s.dn)}$`,
    ];
  },
  tries: [
    ['Find a flat tangent. What is true about x and y there?', { q: 117 }, 'The top line is zero: $2x+y=0$, so $y=-2x$. Put that back in the curve: $x^2-2x^2+4x^2=12$, so $x=\\pm2$.'],
    ['Find a vertical tangent.', { q: 333 }, 'The bottom line is zero: $x=-2y$. The points are $(4,-2)$ and $(-4,2)$.'],
  ],
});
function tilted(v) {
  const a = rad(v.q);
  const r = Math.sqrt(12 / (1 + Math.sin(a) * Math.cos(a)));
  const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
  return { x, y, up: -(2 * x + y), dn: x + 2 * y };
}

lab('conerate', {
  title: 'Filling a cone',
  about: 'Water goes in at a steady rate, but the level rises more and more slowly, because the cone gets wider.',
  controls: [
    ['q', 'Water going in', 1, 20, 1, 8, 'cm³ s⁻¹'],
    ['R', 'Radius of the top', 3, 10, 1, 5, 'cm'],
    ['H', 'Height of the cone', 8, 20, 1, 15, 'cm'],
  ],
  time: (v) => (Math.PI * v.R ** 2 * v.H) / 3 / v.q,
  speed: 6,
  draw(g, v, t) {
    const s = funnel(v, t);
    const wide = g.W > 420;
    const w = wide ? g.W * 0.42 : g.W * 0.5;
    const k = Math.min((w - 20) / (2 * v.R), (g.H - 50) / v.H);
    const cx = w / 2;
    const y0 = g.H - 16;
    g.poly(
      [
        [cx - s.r * k, y0 - s.h * k],
        [cx, y0],
        [cx + s.r * k, y0 - s.h * k],
      ],
      'c1 wash',
      true,
    )
      .ellipse(cx, y0 - s.h * k, s.r * k, s.r * k * 0.2, 'c1')
      .poly(
        [
          [cx - v.R * k, y0 - v.H * k],
          [cx, y0],
          [cx + v.R * k, y0 - v.H * k],
        ],
        'ink',
      )
      .ellipse(cx, y0 - v.H * k, v.R * k, v.R * k * 0.2, 'mut')
      .line(cx, y0, cx, y0 - s.h * k, 'c3')
      .text(cx + 6, y0 - (s.h * k) / 2, 'h', 'c3', 'start')
      .line(cx, y0 - s.h * k, cx + s.r * k, y0 - s.h * k, 'c2')
      .text(cx + (s.r * k) / 2, y0 - s.h * k - 6, 'r', 'c2');
    const T = this.time(v);
    const ax = g.axes([w + 40, 18, g.W - 10, g.H - 32], [0, T], [0, v.H], { x: 't (s)', y: 'h (cm)' });
    g.plot(ax, (q) => funnel(v, q).h, 'c3 thick').dot(ax.X(Math.min(t, T)), ax.Y(s.h), 5, 'c3');
  },
  now(v, t) {
    const s = funnel(v, t);
    return [
      ['Depth h', `${fx(s.h)} cm`],
      ['Volume', `${fx(s.V, 1)} cm³`],
      ['dV/dt', `${v.q} cm³ s⁻¹`],
      ['dh/dt', s.h < 0.4 ? 'very big' : `${fx(s.dh, 3)} cm s⁻¹`],
    ];
  },
  work(v) {
    const r = v.R / v.H;
    const h = Math.round(v.H / 2);
    const dv = Math.PI * r * r * h * h;
    return [
      `Similar triangles get rid of $r$: $\\dfrac rh=\\dfrac{${v.R}}{${v.H}}$, so $V=\\tfrac13\\pi r^2h=\\tfrac13\\pi\\left(\\tfrac{${v.R}}{${v.H}}\\right)^2h^3$`,
      `$\\dfrac{dV}{dh}=\\pi\\left(\\tfrac{${v.R}}{${v.H}}\\right)^2h^2$, which is ${tx(dv)} when $h=${h}$`,
      `Chain rule: $\\dfrac{dh}{dt}=\\dfrac{dV}{dt}\\div\\dfrac{dV}{dh}=\\dfrac{${v.q}}{${tx(dv)}}=${tx(v.q / dv, 3)}$ cm s$^{-1}$ when $h=${h}$`,
    ];
  },
  tries: [
    ['When the depth doubles, how does dh/dt change?', { q: 8, R: 5, H: 15 }, 'It becomes a quarter, because $\\dfrac{dV}{dh}$ has $h^2$ in it.'],
    ['If water was leaking out instead, what would change?', { q: 8, R: 5, H: 15 }, '$\\dfrac{dV}{dt}$ would be **negative**. That missing minus sign cost marks in 2026.'],
  ],
});
function funnel(v, t) {
  const V = Math.min(v.q * t, (Math.PI * v.R ** 2 * v.H) / 3);
  const r = v.R / v.H;
  const h = Math.cbrt((3 * V) / (Math.PI * r * r));
  return { V, h, r: h * r, dh: v.q / (Math.PI * r * r * h * h) };
}

lab('asymptote', {
  title: 'What the curve heads for',
  about: 'Zoom out. The remainder dies away, and only the whole part of the division is left.',
  controls: [
    [
      'c',
      'Function',
      [
        ['0', '(x² + bx + c) ÷ (x − d)'],
        ['1', '(2x² + bx + c) ÷ (x² − d²)'],
        ['2', '(bx + c) ÷ (x − d)'],
      ],
      '0',
    ],
    ['b', 'b', -4, 4, 1, 1, ''],
    ['k', 'c', -6, 6, 1, -4, ''],
    ['d', 'd', 1, 4, 1, 2, ''],
    ['z', 'Zoom out', 1, 8, 0.5, 1, '×'],
  ],
  draw(g, v) {
    const s = ratio(v);
    const Z = 8 * v.z;
    const ax = g.axes([24, 12, g.W - 12, g.H - 20], [-Z, Z], [-Z * 1.2, Z * 1.2]);
    g.plot(ax, s.line, 'c3 dash');
    for (const x of s.vert) g.line(ax.X(x), ax.top, ax.X(x), ax.b, 'c4 dash');
    const e = [-Z, ...s.vert, Z];
    for (let i = 0; i + 1 < e.length; i++) g.plot(ax, s.f, 'c1 thick', e[i] + Z / 900, e[i + 1] - Z / 900, 500);
  },
  now(v) {
    const s = ratio(v);
    const Z = 8 * v.z;
    return [
      ['Vertical asymptote', s.vert.length ? `x = ${s.vert.map((x) => fx(x, 0)).join(' and x = ')}` : 'none'],
      ['Other asymptote', s.words],
      ['Gap at the right edge', fx(Math.abs(s.f(Z) - s.line(Z)), 3)],
    ];
  },
  work(v) {
    const s = ratio(v);
    return [
      s.tex,
      'The bottom is zero at a vertical asymptote. As $x\\to\\pm\\infty$ the fraction left over goes to 0',
      ...(s.hole ? ['But here the top is zero there too, so the factor cancels and there is a hole, not an asymptote'] : []),
    ];
  },
  tries: [
    ['Zoom out 8 times. What does the first curve look like?', { c: '0', z: 8 }, 'A straight line. That slanted line is the asymptote, and you find it by **dividing**, not by guessing.'],
    ['When is the asymptote flat instead of slanted?', { c: '1', z: 3 }, 'When the top has the same power as the bottom. When the top is one power higher, it slants.'],
  ],
});
function ratio(v) {
  const { b, k, d } = v;
  if (v.c === '0') {
    const r = d * d + b * d + k;
    return {
      f: (x) => (x * x + b * x + k) / (x - d),
      line: (x) => x + b + d,
      vert: r ? [d] : [],
      hole: !r,
      words: `y = x${b + d ? ` ${b + d > 0 ? '+' : '−'} ${Math.abs(b + d)}` : ''}`,
      tex: `Divide: $\\dfrac{x^2${signed(b)}x${signed(k)}}{x-${d}}=x${b + d ? signed(b + d) : ''}+\\dfrac{${r}}{x-${d}}$`,
    };
  }
  if (v.c === '1') {
    const top = (x) => 2 * x * x + b * x + k;
    const vert = [-d, d].filter((x) => top(x));
    return {
      f: (x) => top(x) / (x * x - d * d),
      line: () => 2,
      vert,
      hole: vert.length < 2,
      words: 'y = 2',
      tex: `Divide: $\\dfrac{2x^2${signed(b)}x${signed(k)}}{x^2-${d * d}}=2+\\dfrac{${b}x${signed(k + 2 * d * d)}}{x^2-${d * d}}$`,
    };
  }
  const r = b * d + k;
  return {
    f: (x) => (b * x + k) / (x - d),
    line: () => b,
    vert: r ? [d] : [],
    hole: !r,
    words: `y = ${fx(b, 0)}`,
    tex: `Divide: $\\dfrac{${b}x${signed(k)}}{x-${d}}=${b}+\\dfrac{${r}}{x-${d}}$`,
  };
}

lab('binomial', {
  title: 'Find the term you want',
  about: 'Each bar is one term of the expansion. The power of x changes by the same step each time.',
  controls: [
    ['n', 'Power n', 2, 12, 1, 9, ''],
    ['a', 'Number in front of x', 1, 4, 1, 2, ''],
    ['b', 'Number in the second term', -4, 4, 1, -3, ''],
    [
      'p',
      'Second term is',
      [
        ['0', 'just the number'],
        ['1', 'number ÷ x'],
        ['2', 'number ÷ x²'],
      ],
      '2',
    ],
    ['r', 'Look at r =', 0, 12, 1, 3, ''],
  ],
  draw(g, v) {
    const s = terms(v);
    const w = (g.W - 30) / (v.n + 1);
    const big = Math.max(...s.all.map((c) => Math.log10(1 + Math.abs(c.c)))) || 1;
    const y = g.H * 0.52;
    const k = g.H * 0.36;
    g.line(12, y, g.W - 12, y, 'axis');
    s.all.forEach((c, r) => {
      const h = (Math.log10(1 + Math.abs(c.c)) / big) * k;
      g.rect(15 + r * w + 3, c.c < 0 ? y : y - h, w - 6, h, `${r === s.r ? 'c2 fill' : c.p === 0 ? 'c3 fill' : 'c1 wash'}`, 3);
      if (w > 20 || r % 2 === 0)
        g.text(15 + (r + 0.5) * w, g.H - 24, c.p === 0 ? '1' : c.p === 1 ? 'x' : `x${sup(c.p)}`, r === s.r ? 'c2' : 'mut').text(15 + (r + 0.5) * w, g.H - 7, `${r}`, 'tick');
    });
  },
  now(v) {
    const s = terms(v);
    const c = s.all[s.r];
    const zero = s.all.find((q) => q.p === 0);
    return [
      ['Term with r =', `${s.r}`],
      ['Its power of x', fx(c.p, 0)],
      ['Its coefficient', fx(c.c, 0)],
      ['Term with no x', zero ? `r = ${zero.r}: ${fx(zero.c, 0)}` : 'there is none'],
    ];
  },
  work(v) {
    const s = terms(v);
    const q = Number(v.p);
    const c = s.all[s.r];
    const sec = q ? `\\dfrac{${v.b}}{x${q > 1 ? '^2' : ''}}` : `(${v.b})`;
    return [
      `General term: $\\dbinom{${v.n}}{r}(${v.a === 1 ? '' : v.a}x)^{${v.n}-r}\\left(${sec}\\right)^r$`,
      `Gather the numbers and the $x$ parts: $\\dbinom{${v.n}}{r}${v.a}^{${v.n}-r}(${v.b})^r\\;x^{${v.n}-${q + 1 === 1 ? '' : q + 1}r}$`,
      `At $r=${s.r}$: $\\dbinom{${v.n}}{${s.r}}\\times${v.a}^{${v.n - s.r}}\\times(${v.b})^{${s.r}}=${c.c}$, with $x^{${c.p}}$`,
    ];
  },
  tries: [
    ['Which r gives the term with no x?', { n: 9, a: 2, b: -3, p: '2', r: 3 }, 'Set the power to zero: $9-3r=0$, so $r=3$. Never expand the whole thing to find one term.'],
    ['Now try n = 10.', { n: 10, a: 2, b: -3, p: '2', r: 3 }, 'There is no such term: $10-3r=0$ has no whole number answer. Saying that is a full answer.'],
    [
      'Make the second number negative. Which terms change sign?',
      { n: 6, a: 1, b: -2, p: '0', r: 3 },
      'The ones with odd $r$. Keep the minus inside the bracket: $(-2)^3$, not $-2^3$ by luck.',
    ],
  ],
});
const choose = (n, r) => {
  let c = 1;
  for (let i = 0; i < r; i++) c = (c * (n - i)) / (i + 1);
  return Math.round(c);
};
function terms(v) {
  const q = Number(v.p);
  return { r: Math.min(v.r, v.n), all: Array.from({ length: v.n + 1 }, (_, r) => ({ r, p: v.n - r * (q + 1), c: choose(v.n, r) * v.a ** (v.n - r) * v.b ** r })) };
}

lab('sums', {
  title: 'Add up a sequence',
  about: 'Bars are the terms. Dots are the total so far. Only a ratio between −1 and 1 settles down.',
  controls: [
    [
      'k',
      'Kind',
      [
        ['a', 'Arithmetic: add d each time'],
        ['g', 'Geometric: multiply by r each time'],
      ],
      'g',
    ],
    ['a', 'First term a', -10, 10, 1, 8, ''],
    ['d', 'd (arithmetic)', -5, 5, 0.5, -2, ''],
    ['r', 'r (geometric)', -1.2, 1.2, 0.05, 0.6, ''],
    ['n', 'Number of terms', 1, 20, 1, 10, ''],
  ],
  draw(g, v) {
    const s = seq(v);
    const all = [...s.u, ...s.S, 0, ...(s.inf === null ? [] : [s.inf])];
    const hi = Math.max(...all, 1) * 1.12;
    const lo = Math.min(...all, 0) * 1.12;
    const ax = g.axes([48, 14, g.W - 12, g.H - 28], [0, 20.8], [lo, hi], { x: 'n' });
    const w = (ax.r - ax.l) / 26;
    s.u.forEach((u, i) => g.rect(ax.X(i + 1) - w / 2, Math.min(ax.Y(0), ax.Y(u)), w, Math.abs(ax.Y(u) - ax.Y(0)), 'c1 wash'));
    g.poly(
      s.S.map((q, i) => [ax.X(i + 1), ax.Y(q)]),
      'c2 thin',
    );
    s.S.forEach((q, i) => g.dot(ax.X(i + 1), ax.Y(q), 4, 'c2'));
    if (s.inf !== null) g.line(ax.l, ax.Y(s.inf), ax.r, ax.Y(s.inf), 'c3 dash').text(ax.r, ax.Y(s.inf) - 7, `S∞ = ${fx(s.inf)}`, 'c3', 'end');
  },
  now(v) {
    const s = seq(v);
    return [
      [`Term ${v.n}`, fx(s.u[v.n - 1], 3)],
      [`Sum of ${v.n}`, fx(s.S[v.n - 1], 3)],
      ['Sum to infinity', s.inf === null ? 'does not exist' : fx(s.inf, 3)],
    ];
  },
  work(v) {
    const s = seq(v);
    const n = v.n;
    if (v.k === 'a')
      return [`$u_{${n}}=a+(n-1)d=${v.a}+${n - 1}(${tx(v.d)})=${tx(s.u[n - 1])}$`, `$S_{${n}}=\\tfrac n2[2a+(n-1)d]=\\tfrac{${n}}2[${2 * v.a}+${n - 1}(${tx(v.d)})]=${tx(s.S[n - 1])}$`];
    return [
      `$u_{${n}}=ar^{n-1}=${v.a}(${tx(v.r)})^{${n - 1}}=${tx(s.u[n - 1], 4)}$`,
      Math.abs(v.r - 1) < 1e-9
        ? `$r=1$, so every term is the same and $S_{${n}}=${n}\\times${v.a}$`
        : `$S_{${n}}=\\dfrac{a(1-r^n)}{1-r}=\\dfrac{${v.a}(1-(${tx(v.r)})^{${n}})}{${tx(1 - v.r)}}=${tx(s.S[n - 1], 4)}$`,
      s.inf === null ? `$${tx(v.r)}$ is not between $-1$ and $1$, so there is **no** sum to infinity` : `$-1<${tx(v.r)}<1$, so $S_\\infty=\\dfrac{a}{1-r}=${tx(s.inf, 3)}$`,
    ];
  },
  tries: [
    ['Make r negative.', { k: 'g', a: 8, r: -0.6, n: 14 }, 'The terms swap sides, and the total hops over the limit and back, closer each time.'],
    ['Double the first term. What happens to S∞?', { k: 'g', a: 4, r: 0.6, n: 14 }, 'It doubles too, since $S_\\infty=\\dfrac{a}{1-r}$. But $r$ does not change. SQA asked this in 2025.'],
    ['Set r to 1.05. Does it settle?', { k: 'g', a: 4, r: 1.05, n: 20 }, 'No. The terms grow, so the total runs away.'],
  ],
});
function seq(v) {
  const u = Array.from({ length: v.n }, (_, i) => (v.k === 'a' ? v.a + i * v.d : v.a * v.r ** i));
  let t = 0;
  const S = u.map((x) => (t += x));
  return { u, S, inf: v.k === 'g' && Math.abs(v.r) < 1 - 1e-9 ? v.a / (1 - v.r) : null };
}

lab('maclaurin', {
  title: 'Build a curve out of powers',
  about: 'Each new term makes the polynomial hug the curve for longer.',
  controls: [
    [
      'c',
      'Function',
      [
        ['exp', 'eˣ'],
        ['sin', 'sin x'],
        ['cos', 'cos x'],
        ['ln', 'ln(1 + x)'],
        ['atan', 'tan⁻¹ x'],
      ],
      'sin',
    ],
    ['n', 'Go up to the power', 0, 13, 1, 3, ''],
    ['x', 'Check at x =', -3, 3, 0.1, 1, ''],
  ],
  draw(g, v) {
    const s = SERIES[v.c];
    const ax = g.axes([28, 12, g.W - 12, g.H - 24], [-5, 5], s.y);
    const P = (x) => polySum(s, v.n, x);
    if (s.lim) g.rect(ax.X(-1), ax.top, ax.X(1) - ax.X(-1), ax.b - ax.top, 'c3 pale').text(ax.X(0) + 6, ax.b - 6, 'works in here', 'c3', 'start');
    g.plot(ax, s.f, 'c1 thick', -5, 5, 500).plot(ax, P, 'c2');
    if (Number.isFinite(s.f(v.x))) g.line(ax.X(v.x), clamp(ax.Y(s.f(v.x)), ax.top, ax.b), ax.X(v.x), clamp(ax.Y(P(v.x)), ax.top, ax.b), 'c4 thick');
    g.dot(ax.X(v.x), clamp(ax.Y(P(v.x)), ax.top, ax.b), 5, 'c2');
  },
  now(v) {
    const s = SERIES[v.c];
    const p = polySum(s, v.n, v.x);
    return [
      ['The real value', Number.isFinite(s.f(v.x)) ? fx(s.f(v.x), 5) : 'not defined'],
      ['The polynomial', fx(p, 5)],
      ['Out by', Number.isFinite(s.f(v.x)) ? fx(Math.abs(p - s.f(v.x)), 5) : 'cannot say'],
    ];
  },
  work(v) {
    const s = SERIES[v.c];
    const out = [];
    for (let i = 0; i <= v.n; i++) if (s.c(i)) out.push(s.t(i));
    return [
      `$f(x)=f(0)+f'(0)x+\\dfrac{f''(0)}{2!}x^2+\\dfrac{f'''(0)}{3!}x^3+\\dots$`,
      `$${s.name}\\approx ${out.length ? out.join('').replace(/^\+/, '') : '0'}$`,
      s.lim ? 'It only works for $x$ up to 1 in size. Outside that, more terms make it **worse**' : 'It works for every $x$, if you take enough terms',
    ];
  },
  tries: [
    ['For ln(1 + x), go to power 13 and look past x = 1.', { c: 'ln', n: 13, x: 1.4 }, 'It gets worse with more terms. The series is only good for $-1<x\\le1$.'],
    ['Why do some powers do nothing for sin x?', { c: 'sin', n: 4, x: 2 }, '$\\sin x$ is odd, so it only has odd powers. The even derivatives are all zero at 0.'],
  ],
});
const fact = (n) => (n < 2 ? 1 : n * fact(n - 1));
const pm = (s) => (s < 0 ? '-' : '+');
const xp = (i) => (i === 0 ? '' : i === 1 ? 'x' : `x^{${i}}`);
const SERIES = {
  exp: { name: 'e^x', f: Math.exp, c: (i) => 1 / fact(i), t: (i) => (i === 0 ? '1' : i === 1 ? '+x' : `+\\dfrac{${xp(i)}}{${i}!}`), y: [-3, 12] },
  sin: {
    name: '\\sin x',
    f: Math.sin,
    c: (i) => (i % 2 ? (-1) ** ((i - 1) / 2) / fact(i) : 0),
    t: (i) => `${pm((-1) ** ((i - 1) / 2))}${i === 1 ? 'x' : `\\dfrac{${xp(i)}}{${i}!}`}`,
    y: [-3, 3],
  },
  cos: { name: '\\cos x', f: Math.cos, c: (i) => (i % 2 ? 0 : (-1) ** (i / 2) / fact(i)), t: (i) => (i === 0 ? '1' : `${pm((-1) ** (i / 2))}\\dfrac{${xp(i)}}{${i}!}`), y: [-3, 3] },
  ln: {
    name: '\\ln(1+x)',
    f: (x) => (x > -1 ? Math.log(1 + x) : NaN),
    c: (i) => (i ? (-1) ** (i + 1) / i : 0),
    t: (i) => `${pm((-1) ** (i + 1))}${i === 1 ? 'x' : `\\dfrac{${xp(i)}}{${i}}`}`,
    y: [-4, 4],
    lim: true,
  },
  atan: {
    name: '\\tan^{-1}x',
    f: Math.atan,
    c: (i) => (i % 2 ? (-1) ** ((i - 1) / 2) / i : 0),
    t: (i) => `${pm((-1) ** ((i - 1) / 2))}${i === 1 ? 'x' : `\\dfrac{${xp(i)}}{${i}}`}`,
    y: [-3, 3],
    lim: true,
  },
};
function polySum(s, n, x) {
  let t = 0;
  for (let i = 0; i <= n; i++) t += s.c(i) * x ** i;
  return t;
}

lab('euclid', {
  title: 'Fill a rectangle with squares',
  about: 'Keep taking out the biggest squares. The last square size that fits is the greatest common divisor.',
  controls: [
    ['a', 'First number', 2, 240, 1, 132, ''],
    ['b', 'Second number', 2, 240, 1, 84, ''],
  ],
  draw(g, v) {
    const s = euclid(v);
    const k = Math.min((g.W - 24) / s.a, (g.H - 34) / s.b);
    let [x, y] = [(g.W - s.a * k) / 2, 8];
    let across = true;
    s.steps.forEach((q, i) => {
      for (let j = 0; j < q.q; j++) {
        const z = q.b * k;
        if (z > 1.5) g.rect(x, y, z, z, `c${(i % 4) + 1} wash`);
        if (z > 26) g.text(x + z / 2, y + z / 2 + 4, `${q.b}`);
        if (across) x += z;
        else y += z;
      }
      across = !across;
    });
    g.text(g.W / 2, g.H - 8, `${s.a} across, ${s.b} down`, 'mut');
  },
  now(v) {
    const s = euclid(v);
    return [
      ['Greatest common divisor', `${s.g}`],
      ['Steps', `${s.steps.length}`],
      ['Solves ax + by = gcd', `x = ${fx(s.x, 0)}, y = ${fx(s.y, 0)}`],
    ];
  },
  work(v) {
    const s = euclid(v);
    return [
      ...s.steps.map((q) => `$${q.a}=${q.q}\\times${q.b}+${q.r}$`),
      `The last remainder that is not 0 is **${s.g}**${s.steps.length === 1 ? ' (here the smaller number itself)' : ''}`,
      `Working back up: $${s.a}\\times(${s.x})+${s.b}\\times(${s.y})=${s.g}$`,
    ];
  },
  tries: [
    ['Try 144 and 89. Why does it take so many steps?', { a: 144, b: 89 }, 'Only one square fits each time, so the numbers fall slowly. Their gcd is 1: they have no common factor.'],
    ['How do you check your back substitution?', { a: 132, b: 84 }, 'Multiply it out. $132\\times2+84\\times(-3)=264-252=12$. It takes ten seconds and catches the usual sign slip.'],
  ],
});
function euclid(v) {
  const A = Math.max(v.a, v.b);
  const B = Math.min(v.a, v.b);
  const steps = [];
  let [a, b, x0, y0, x1, y1] = [A, B, 1, 0, 0, 1];
  while (b) {
    const q = Math.floor(a / b);
    steps.push({ a, q, b, r: a - q * b });
    [a, b, x0, y0, x1, y1] = [b, a - q * b, x1, y1, x0 - q * x1, y0 - q * y1];
  }
  return { a: A, b: B, g: a, x: x0, y: y0, steps };
}

lab('lines2', {
  title: 'Where do two equations meet?',
  about: 'One crossing, none, or the same line twice. If the lines are nearly parallel, a tiny change moves the answer a long way.',
  controls: [
    ['m', 'Slope of the second line', -2, 2, 0.05, -0.5, ''],
    ['c', 'Height of the second line', -4, 4, 0.1, 3, ''],
    ['e', 'Nudge the second line up by', 0, 0.5, 0.05, 0, ''],
  ],
  draw(g, v) {
    const ax = g.axes([20, 12, g.W - 12, g.H - 20], [-10, 10], [-8, 8]);
    g.plot(ax, (x) => x + 1, 'c1 thick').plot(ax, (x) => v.m * x + v.c, `c2 thick${v.e ? ' faint' : ''}`);
    const s = meet(v, 0);
    const n = meet(v, v.e);
    if (v.e) {
      g.plot(ax, (x) => v.m * x + v.c + v.e, 'c4 dash');
      if (n) g.dot(ax.X(n[0]), ax.Y(n[1]), Math.abs(n[0]) < 10 ? 6 : 0, 'c4');
    }
    if (s && Math.abs(s[0]) < 10 && Math.abs(s[1]) < 8) g.dot(ax.X(s[0]), ax.Y(s[1]), 6);
    g.text(12, 22, s ? 'One solution' : Math.abs(v.c - 1) < 1e-9 ? 'The same line: infinitely many' : 'Parallel: no solution', s ? 'c3 big' : 'c2 big', 'start');
  },
  now(v) {
    const s = meet(v, 0);
    const n = meet(v, v.e);
    return [
      ['They meet at', s ? `(${fx(s[0])}, ${fx(s[1])})` : 'nowhere, or everywhere'],
      ['After the nudge', n ? `(${fx(n[0])}, ${fx(n[1])})` : 'nowhere'],
      ['x moved by', s && n ? fx(Math.abs(n[0] - s[0])) : 'cannot say'],
    ];
  },
  work(v) {
    const k = 1 - v.m;
    const r = v.c - 1;
    return [
      'First line: $-x+y=1$',
      `Second line: $${tx(-v.m)}x+y=${tx(v.c)}$`,
      `Take the first from the second: $${tx(k)}x=${tx(r)}$`,
      Math.abs(k) > 1e-9
        ? `So $x=${tx(r / k, 3)}$. One solution`
        : Math.abs(r) < 1e-9
          ? '$0=0$: always true, so there are **infinitely many** solutions'
          : `$0=${tx(r)}$: impossible, so there are **no** solutions. The system is inconsistent`,
    ];
  },
  tries: [
    [
      'Make the lines nearly parallel, then nudge by 0.5.',
      { m: 0.95, c: 1.2, e: 0.5 },
      'The answer jumps by 10. That is **ill-conditioned**: a small change in the numbers makes a big change in the answer.',
    ],
    ['Make the last row read 0 = 0.', { m: 1, c: 1, e: 0 }, 'The second equation is the first one again, so one unknown is free: infinitely many solutions.'],
    ['Make the last row read 0 = something.', { m: 1, c: 3, e: 0 }, 'Parallel lines never meet: no solutions.'],
  ],
});
function meet(v, e) {
  const k = 1 - v.m;
  if (Math.abs(k) < 1e-9) return null;
  const x = (v.c + e - 1) / k;
  return [x, x + 1];
}

lab('matrix', {
  title: 'What a matrix does to a square',
  about: 'The first column is where the blue arrow lands. The second column is where the orange one lands. The area is the determinant.',
  controls: [
    ['a', 'a, top left', -3, 3, 0.5, 2, ''],
    ['b', 'b, top right', -3, 3, 0.5, 1, ''],
    ['c', 'c, bottom left', -3, 3, 0.5, 0, ''],
    ['d', 'd, bottom right', -3, 3, 0.5, 1.5, ''],
    ['s', 'How far through the change', 0, 100, 5, 100, '%'],
  ],
  draw(g, v) {
    const s = v.s / 100;
    const M = (x, y) => {
      const X = v.a * x + v.b * y;
      const Y = v.c * x + v.d * y;
      return [x + (X - x) * s, y + (Y - y) * s];
    };
    const k = Math.min(g.W, g.H) / 9;
    const hw = g.W / 2 / k;
    const hh = g.H / 2 / k;
    const ax = g.axes([0, 0, g.W, g.H], [-hw, hw], [-hh, hh], { ticks: false });
    const P = (x, y) => {
      const [p, q] = M(x, y);
      return [ax.X(p), ax.Y(q)];
    };
    for (let i = -8; i <= 8; i++) g.line(...P(i, -8), ...P(i, 8), 'grid').line(...P(-8, i), ...P(8, i), 'grid');
    g.poly(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(([x, y]) => [ax.X(x), ax.Y(y)]),
      'mut dash',
      true,
    ).poly([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], `${v.a * v.d - v.b * v.c < 0 && s > 0.5 ? 'c4' : 'c3'} wash`, true);
    const [i0, j0] = [P(1, 0), P(0, 1)];
    const [ox, oy] = P(0, 0);
    g.arrow(ox, oy, i0[0] - ox, i0[1] - oy, 'c1', '').arrow(ox, oy, j0[0] - ox, j0[1] - oy, 'c2', '');
  },
  now(v) {
    const D = v.a * v.d - v.b * v.c;
    return [
      ['Determinant ad − bc', fx(D)],
      ['Area of the new shape', fx(Math.abs(D))],
      ['Inverse', D ? 'exists' : 'does not exist'],
      ['Flipped over?', D < 0 ? 'yes' : 'no'],
    ];
  },
  work(v) {
    const D = v.a * v.d - v.b * v.c;
    const m = (p, q, r, s) => `\\begin{pmatrix}${p}&${q}\\\\${r}&${s}\\end{pmatrix}`;
    return [
      `$A=${m(v.a, v.b, v.c, v.d)}$ sends $\\begin{pmatrix}1\\\\0\\end{pmatrix}$ to $\\begin{pmatrix}${v.a}\\\\${v.c}\\end{pmatrix}$ and $\\begin{pmatrix}0\\\\1\\end{pmatrix}$ to $\\begin{pmatrix}${v.b}\\\\${v.d}\\end{pmatrix}$`,
      `$\\det A=(${v.a})(${v.d})-(${v.b})(${v.c})=${tx(D)}$`,
      D ? `$A^{-1}=\\dfrac{1}{${tx(D)}}${m(v.d, tx(-v.b), tx(-v.c), v.a)}$` : 'The determinant is 0. The square is squashed flat, so nothing can undo it: **no inverse**',
    ];
  },
  tries: [
    ['Make a = 0, b = −1, c = 1, d = 0.', { a: 0, b: -1, c: 1, d: 0, s: 100 }, 'A quarter turn anticlockwise. Its columns are where the two arrows went.'],
    ['Squash the square flat.', { a: 2, b: 1, c: 2, d: 1, s: 100 }, 'One column is a multiple of the other, so the determinant is 0.'],
    ['What does a = 1, d = −1 do?', { a: 1, b: 0, c: 0, d: -1, s: 100 }, 'A reflection in the x-axis. The determinant is $-1$: same area, flipped over.'],
  ],
});

lab('cross', {
  title: 'Two vectors make a third',
  about: 'a × b points at right angles to both. Its length is the area of the parallelogram.',
  controls: [
    ['a1', 'a: x', -3, 3, 1, 3, ''],
    ['a2', 'a: y', -3, 3, 1, 0, ''],
    ['a3', 'a: z', -3, 3, 1, 0, ''],
    ['b1', 'b: x', -3, 3, 1, 1, ''],
    ['b2', 'b: y', -3, 3, 1, 2, ''],
    ['b3', 'b: z', -3, 3, 1, 0, ''],
    ['t', 'Walk round it', 0, 360, 5, 300, '°'],
  ],
  draw(g, v) {
    const [a, b, n] = triple(v);
    const P = view3d(g.W / 2, g.H * 0.56, Math.min(g.W, g.H) / 11, v.t);
    const o = P(0, 0, 0);
    for (const [q, s] of [
      [[4, 0, 0], 'x'],
      [[0, 4, 0], 'y'],
      [[0, 0, 4], 'z'],
    ]) {
      const e = P(...q);
      g.line(...P(...q.map((z) => -z)), ...e, 'axis').text(e[0], e[1] - 6, s, 'mut');
    }
    g.poly([o, P(...a), P(a[0] + b[0], a[1] + b[1], a[2] + b[2]), P(...b)], 'c3 wash', true);
    const ar = (q, c, s) => {
      const e = P(...q);
      g.arrow(o[0], o[1], e[0] - o[0], e[1] - o[1], c, s);
    };
    const L = Math.hypot(...n);
    const z = L > 4.5 ? 4.5 / L : 1;
    ar(a, 'c1', 'a');
    ar(b, 'c2', 'b');
    ar(
      n.map((q) => q * z),
      'c4',
      'a × b',
    );
  },
  now(v) {
    const [a, b, n] = triple(v);
    const dot = a.reduce((s, q, i) => s + q * b[i], 0);
    const [A, B] = [Math.hypot(...a), Math.hypot(...b)];
    return [
      ['a × b', `(${n.map((q) => fx(q, 0)).join(', ')})`],
      ['Its length, the area', fx(Math.hypot(...n))],
      ['a · b', fx(dot, 0)],
      ['Angle between them', A && B ? `${fx(deg(Math.acos(clamp(dot / A / B, -1, 1))), 1)}°` : 'none'],
    ];
  },
  work(v) {
    const [a, b, n] = triple(v);
    return [
      `$\\mathbf a\\times\\mathbf b=\\begin{vmatrix}\\mathbf i&\\mathbf j&\\mathbf k\\\\${a.join('&')}\\\\${b.join('&')}\\end{vmatrix}$`,
      `$\\mathbf i$: $(${a[1]})(${b[2]})-(${a[2]})(${b[1]})=${n[0]}$. $\\mathbf j$, **with a minus in front**: $-[(${a[0]})(${b[2]})-(${a[2]})(${b[0]})]=${n[1]}$. $\\mathbf k$: $(${a[0]})(${b[1]})-(${a[1]})(${b[0]})=${n[2]}$`,
      `Check with a dot product: $\\mathbf a\\cdot(\\mathbf a\\times\\mathbf b)=${a.reduce((s, q, i) => s + q * n[i], 0)}$, as it must be`,
    ];
  },
  tries: [
    [
      'Make b a multiple of a.',
      { a1: 1, a2: 1, a3: 0, b1: 2, b2: 2, b3: 0 },
      'The parallelogram has no area, so $\\mathbf a\\times\\mathbf b=\\mathbf 0$. That is a test for parallel vectors.',
    ],
    [
      'How do you use this to get the equation of a plane?',
      { a1: 3, a2: 0, a3: 1, b1: 1, b2: 2, b3: 0, t: 40 },
      'Take two directions lying in the plane. Their cross product is the **normal**, and its parts are the $a$, $b$, $c$ in $ax+by+cz=d$.',
    ],
  ],
});
function triple(v) {
  const a = [v.a1, v.a2, v.a3];
  const b = [v.b1, v.b2, v.b3];
  return [a, b, [a[1] * b[2] - a[2] * b[1], -(a[0] * b[2] - a[2] * b[0]), a[0] * b[1] - a[1] * b[0]].map((q) => q + 0 || 0)];
}

lab('planeline', {
  title: 'A line meets a plane',
  about: 'The angle with the plane is 90° minus the angle with its normal.',
  controls: [
    ['p', 'Line direction: x', -3, 3, 1, 1, ''],
    ['q', 'Line direction: y', -3, 3, 1, 1, ''],
    ['r', 'Line direction: z', -3, 3, 1, 2, ''],
    ['h', 'Plane height: z =', 0, 3, 0.5, 1, ''],
    ['t', 'Walk round it', 0, 360, 5, 25, '°'],
  ],
  draw(g, v) {
    const P = view3d(g.W / 2, g.H * 0.6, Math.min(g.W, g.H) / 10, v.t, 18);
    const s = hitPlane(v);
    g.poly(
      [
        [-3, -3],
        [3, -3],
        [3, 3],
        [-3, 3],
      ].map(([x, y]) => P(x, y, v.h)),
      'c1 wash',
      true,
    );
    const L = Math.hypot(v.p, v.q, v.r) || 1;
    const u = [v.p / L, v.q / L, v.r / L];
    const at = (k) => P(u[0] * k, u[1] * k, u[2] * k);
    g.line(...at(-4), ...at(4.5), 'c2 thick')
      .dot(...P(0, 0, 0), 5, 'mut')
      .text(P(0, 0, 0)[0] + 10, P(0, 0, 0)[1] + 14, 'origin', 'mut', 'start');
    const n0 = P(...(s.at || [0, 0, v.h]));
    const n1 = P((s.at || [0])[0], (s.at || [0, 0])[1], v.h + 2);
    g.arrow(n0[0], n0[1], n1[0] - n0[0], n1[1] - n0[1], 'c3', 'normal');
    if (s.at && Math.hypot(...s.at) < 6) g.dot(...n0, 6);
  },
  now(v) {
    const s = hitPlane(v);
    return [
      ['Angle with the normal', `${fx(s.n, 1)}°`],
      ['Angle with the plane', `${fx(90 - s.n, 1)}°`],
      ['They meet at', s.at ? `(${s.at.map((q) => fx(q)).join(', ')})` : v.h ? 'never: parallel' : 'everywhere: it lies in the plane'],
    ];
  },
  work(v) {
    const s = hitPlane(v);
    return [
      `Line: $x=${v.p}t,\\;y=${v.q}t,\\;z=${v.r}t$. Plane: $z=${v.h}$, with normal $\\mathbf n=\\mathbf k$`,
      v.r
        ? `Put the line into the plane: $${v.r}t=${v.h}$, so $t=${tx(v.h / v.r, 3)}$ and the point is $(${s.at.map((q) => tx(q)).join(',\\,')})$`
        : `$${v.r}t=${v.h}$ gives $0=${v.h}$: ${v.h ? 'impossible, so they never meet' : 'always true, so the line lies in the plane'}`,
      `$\\cos\\theta=\\dfrac{|\\mathbf d\\cdot\\mathbf n|}{|\\mathbf d||\\mathbf n|}=\\dfrac{${Math.abs(v.r)}}{${tx(Math.hypot(v.p, v.q, v.r), 3)}}$, so $\\theta=${tx(s.n, 1)}\\degree$. That is the angle with the **normal**, so with the plane it is $${tx(90 - s.n, 1)}\\degree$`,
    ];
  },
  tries: [['Set the z direction to 0. What happens?', { p: 1, q: 1, r: 0, h: 1 }, 'The line is at right angles to the normal, so it runs along beside the plane and never meets it.']],
});
function hitPlane(v) {
  const L = Math.hypot(v.p, v.q, v.r);
  return { n: L ? deg(Math.acos(Math.abs(v.r) / L)) : 90, at: v.r ? [v.p, v.q, v.r].map((d) => (d * v.h) / v.r) : null };
}

lab('argand', {
  title: 'Powers and roots on the Argand diagram',
  about: 'Powers multiply the angle. Roots share out the circle equally.',
  controls: [
    ['r', 'Modulus r', 0.5, 2, 0.05, 1.15, ''],
    ['a', 'Argument θ', -180, 180, 5, 40, '°'],
    ['n', 'n', 2, 8, 1, 3, ''],
    [
      'k',
      'Show',
      [
        ['pow', 'Powers z, z², … zⁿ'],
        ['root', 'The n solutions of wⁿ = z'],
      ],
      'pow',
    ],
  ],
  draw(g, v) {
    const s = argand(v);
    const big = Math.max(1.3, ...s.pts.map((p) => p.r), v.r) * 1.15;
    const k = (Math.min(g.W, g.H) - 30) / 2 / big;
    const [cx, cy] = [g.W / 2, g.H / 2];
    const P = (r, a) => [cx + k * r * Math.cos(rad(a)), cy - k * r * Math.sin(rad(a))];
    g.line(8, cy, g.W - 8, cy, 'axis')
      .line(cx, 8, cx, g.H - 8, 'axis')
      .text(g.W - 8, cy - 7, 'Re', 'mut', 'end')
      .text(cx + 8, 16, 'Im', 'mut', 'start')
      .circle(cx, cy, k, 'mut dash thin');
    if (v.k === 'root')
      g.circle(cx, cy, k * s.pts[0].r, 'c3 dash').poly(
        s.pts.map((p) => P(p.r, p.a)),
        'c3 thin',
        true,
      );
    s.pts.forEach((p, i) => {
      const [x, y] = P(p.r, p.a);
      g.line(cx, cy, x, y, `${v.k === 'pow' ? 'c1' : 'c3'} thin`).dot(x, y, 5, v.k === 'pow' ? 'c1' : 'c3');
      const [lx, ly] = [x + 14 * Math.cos(rad(p.a)), y - 14 * Math.sin(rad(p.a)) + 4];
      g.text(lx, ly, v.k === 'pow' ? `z${i ? sup(i + 1) : ''}` : `w${'₀₁₂₃₄₅₆₇'[i]}`, 'mut');
    });
    const [zx, zy] = P(v.r, v.a);
    g.dot(zx, zy, 6, 'c2');
    if (v.k === 'root') g.text(zx + 14 * Math.cos(rad(v.a)), zy - 14 * Math.sin(rad(v.a)) + 4, 'z', 'c2');
    g.angle(cx, cy, 26, 0, v.a, 'c2');
  },
  now(v) {
    const s = argand(v);
    const z = v.k === 'pow' ? s.pts[v.n - 1] : s.pts[0];
    return [
      ['z', `${fx(v.r * Math.cos(rad(v.a)))} ${Math.sin(rad(v.a)) < -1e-9 ? '−' : '+'} ${fx(Math.abs(v.r * Math.sin(rad(v.a))))}i`],
      [v.k === 'pow' ? `|z${sup(v.n)}|` : 'Modulus of each root', fx(z.r, 3)],
      [v.k === 'pow' ? `arg z${sup(v.n)}` : 'Angle between roots', v.k === 'pow' ? `${fx(wrap(z.a), 0)}°` : `${fx(360 / v.n, 1)}°`],
    ];
  },
  work(v) {
    if (v.k === 'pow')
      return [
        `De Moivre: $z^n=r^n(\\cos n\\theta+i\\sin n\\theta)$`,
        `$z^{${v.n}}=${tx(v.r)}^{${v.n}}\\left(\\cos(${v.n}\\times${v.a}\\degree)+i\\sin(${v.n}\\times${v.a}\\degree)\\right)=${tx(v.r ** v.n, 3)}(\\cos${v.n * v.a}\\degree+i\\sin${v.n * v.a}\\degree)$`,
        `Written between $-180\\degree$ and $180\\degree$ the argument is $${wrap(v.n * v.a)}\\degree$`,
      ];
    return [
      `$w=r^{1/n}\\left(\\cos\\dfrac{\\theta+360k}{n}+i\\sin\\dfrac{\\theta+360k}{n}\\right)$ for $k=0$ to $${v.n - 1}$`,
      `Modulus of every root: $${tx(v.r)}^{1/${v.n}}=${tx(v.r ** (1 / v.n), 3)}$. Add the $360\\degree$ **before** you divide`,
      `Arguments: $${argand(v)
        .pts.map((p) => `${tx(wrap(p.a), 1)}\\degree`)
        .join(',\\;')}$`,
    ];
  },
  tries: [
    ['Set r = 1 and look at the powers.', { r: 1, a: 45, n: 8, k: 'pow' }, 'They walk round the unit circle in equal steps and land back on 1.'],
    ['Find the cube roots of a number. Where are they?', { r: 1, a: 0, n: 3, k: 'root' }, 'On a triangle with equal sides. One real root, and the other two are a conjugate pair.'],
    ['Make r less than 1.', { r: 0.8, a: 35, n: 8, k: 'pow' }, 'The powers spiral inwards, because $r^n$ shrinks.'],
  ],
});
const wrap = (a) => {
  const q = (((a % 360) + 540) % 360) - 180;
  return q === -180 ? 180 : q;
};
function argand(v) {
  return { pts: Array.from({ length: v.n }, (_, i) => (v.k === 'pow' ? { r: v.r ** (i + 1), a: v.a * (i + 1) } : { r: v.r ** (1 / v.n), a: (v.a + 360 * i) / v.n })) };
}

lab('locus', {
  title: 'All the points that fit a rule',
  about: 'Read |z − a| as "the distance from z to a". Drag the point until it fits.',
  controls: [
    [
      'k',
      'Rule',
      [
        ['c', '|z − (a + bi)| = r'],
        ['b', '|z − (a + bi)| = |z|'],
        ['a', 'arg z = θ'],
      ],
      'c',
    ],
    ['a', 'a', -3, 3, 0.5, 2, ''],
    ['b', 'b', -3, 3, 0.5, 1, ''],
    ['r', 'r', 0.5, 3, 0.5, 2, ''],
    ['q', 'θ', -170, 180, 10, 50, '°'],
    ['x', 'Test point: real part', -5, 5, 0.25, 1, ''],
    ['y', 'Test point: imaginary part', -4, 4, 0.25, 2, ''],
  ],
  draw(g, v) {
    const k = Math.min(g.W / 11, g.H / 10);
    const hw = g.W / 2 / k;
    const hh = g.H / 2 / k;
    const ax = g.axes([4, 4, g.W - 4, g.H - 4], [-hw, hw], [-hh, hh], { x: 'Re', y: 'Im' });
    const P = (x, y) => [ax.X(x), ax.Y(y)];
    const s = locus(v);
    if (v.k === 'c')
      g.circle(...P(v.a, v.b), v.r * (ax.X(1) - ax.X(0)), 'c1 thick')
        .dot(...P(v.a, v.b), 4, 'c1')
        .line(...P(v.a, v.b), ...P(v.x, v.y), 'c2 dash');
    if (v.k === 'b') {
      const m = [v.a / 2, v.b / 2];
      const n = Math.hypot(v.a, v.b) || 1;
      const d = [-v.b / n, v.a / n];
      if (v.a || v.b) g.line(...P(m[0] - 9 * d[0], m[1] - 9 * d[1]), ...P(m[0] + 9 * d[0], m[1] + 9 * d[1]), 'c1 thick');
      g.dot(...P(v.a, v.b), 4, 'c1')
        .dot(...P(0, 0), 4, 'c1')
        .line(...P(v.a, v.b), ...P(v.x, v.y), 'c2 dash')
        .line(...P(0, 0), ...P(v.x, v.y), 'c3 dash');
    }
    if (v.k === 'a') {
      g.line(...P(0, 0), ...P(9 * Math.cos(rad(v.q)), 9 * Math.sin(rad(v.q))), 'c1 thick')
        .circle(...P(0, 0), 5, 'c1')
        .angle(...P(0, 0), 28, 0, v.q, 'mut');
    }
    g.dot(...P(v.x, v.y), 6, s.on ? 'c3' : 'c2').text(P(v.x, v.y)[0] + 10, P(v.x, v.y)[1] - 8, s.on ? 'z fits!' : 'z', s.on ? 'c3' : 'c2', 'start');
  },
  now(v) {
    const s = locus(v);
    return [
      [v.k === 'a' ? 'arg z for your point' : 'Distance to a + bi', s.left],
      [v.k === 'c' ? 'Should be r' : v.k === 'b' ? 'Distance to 0' : 'Should be θ', s.right],
      ['Does it fit?', s.on ? 'yes' : 'no'],
    ];
  },
  work(v) {
    const Z = `(x${v.a ? signed(-v.a) : ''})^2+(y${v.b ? signed(-v.b) : ''})^2`;
    if (v.k === 'c') return ['Put $z=x+iy$ and use $|p+iq|^2=p^2+q^2$', `$${Z}=${tx(v.r * v.r)}$: a **circle**, centre $(${v.a},${v.b})$, radius $${v.r}$`];
    if (v.k === 'b')
      return [
        'Same distance from two points, so it is the **perpendicular bisector** of the line joining them',
        `$${Z}=x^2+y^2$. The squares cancel`,
        v.a || v.b ? `$${tx(2 * v.a)}x${signed(2 * v.b)}y=${tx(v.a ** 2 + v.b ** 2)}$` : 'Both points are the origin, so every $z$ fits',
      ];
    return [
      'A **half-line** from the origin, not a full line. The origin itself is left out, because 0 has no argument',
      Math.abs(v.q) === 90 ? '$x=0$, with $y$ on one side only' : `$y=${tx(Math.tan(rad(v.q)), 3)}x$, on one side only`,
    ];
  },
  tries: [
    ['Which rule gives a straight line?', { k: 'b', a: 2, b: 1, x: 1.25, y: 0 }, 'Equal distances from two points. The $x^2$ and $y^2$ cancel. Test $z=1.25$: it is 1.25 away from both.'],
    ['For |z − (2 + i)| = 2, is the centre at (−2, −1)?', { k: 'c', a: 2, b: 1, r: 2, x: 2, y: 3 }, 'No, at $(2,1)$. The minus sign is part of the rule, so $|z+3|$ has its centre at $-3$.'],
  ],
});
function locus(v) {
  const d = Math.hypot(v.x - v.a, v.y - v.b);
  if (v.k === 'c') return { left: fx(d), right: fx(v.r), on: Math.abs(d - v.r) < 0.02 };
  if (v.k === 'b') {
    const e = Math.hypot(v.x, v.y);
    return { left: fx(d), right: fx(e), on: Math.abs(d - e) < 0.02 };
  }
  const a = deg(Math.atan2(v.y, v.x));
  return { left: v.x || v.y ? `${fx(a, 1)}°` : 'none', right: `${v.q}°`, on: !!(v.x || v.y) && Math.abs(wrap(a - v.q)) < 1.5 };
}

lab('partial', {
  title: 'Split a fraction in two',
  about: 'Move A and B until the orange sum lies exactly on the blue curve.',
  controls: [
    ['p', 'Numerator: number × x', -3, 6, 1, 5, ''],
    ['q', 'Numerator: plus', -6, 6, 1, 1, ''],
    ['A', 'Your A', -6, 6, 0.5, 1, ''],
    ['B', 'Your B', -6, 6, 0.5, 1, ''],
  ],
  toggles: [['parts', 'Show the two parts', false]],
  draw(g, v) {
    const ax = g.axes([24, 12, g.W - 12, g.H - 20], [-5, 5], [-10, 10]);
    const e = [-5, -2, 1, 5];
    const pl = (f, c) => {
      for (let i = 0; i < 3; i++) g.plot(ax, f, c, e[i] + 0.01, e[i + 1] - 0.01, 300);
    };
    g.line(ax.X(-2), ax.top, ax.X(-2), ax.b, 'mut dash').line(ax.X(1), ax.top, ax.X(1), ax.b, 'mut dash');
    if (v.parts) {
      pl((x) => v.A / (x - 1), 'c3 thin');
      pl((x) => v.B / (x + 2), 'c4 thin');
    }
    pl((x) => (v.p * x + v.q) / (x - 1) / (x + 2), 'c1 thick');
    pl((x) => v.A / (x - 1) + v.B / (x + 2), 'c2 dash');
  },
  now(v) {
    const s = split(v);
    return [
      ['With your A and B, the top is', `${fx(v.A + v.B, 1)}x ${2 * v.A - v.B < 0 ? '−' : '+'} ${fx(Math.abs(2 * v.A - v.B), 1)}`],
      ['It should be', `${fx(v.p, 0)}x ${v.q < 0 ? '−' : '+'} ${Math.abs(v.q)}`],
      ['Matched?', Math.abs(s.A - v.A) < 0.01 && Math.abs(s.B - v.B) < 0.01 ? 'yes' : 'not yet'],
    ];
  },
  work(v) {
    const s = split(v);
    return [
      `$\\dfrac{${v.p}x${signed(v.q)}}{(x-1)(x+2)}=\\dfrac{A}{x-1}+\\dfrac{B}{x+2}$, so $${v.p}x${signed(v.q)}=A(x+2)+B(x-1)$`,
      `Let $x=1$, which kills $B$: $${v.p + v.q}=3A$, so $A=${tx(s.A, 3)}$`,
      `Let $x=-2$, which kills $A$: $${-2 * v.p + v.q}=-3B$, so $B=${tx(s.B, 3)}$`,
    ];
  },
  tries: [['Near x = 1, which part is in charge?', { p: 5, q: 1, A: 2, B: 3, parts: true }, 'Only $\\dfrac{A}{x-1}$ blows up there. That is why putting $x=1$ finds $A$ on its own.']],
});
function split(v) {
  return { A: (v.p + v.q) / 3, B: (2 * v.p - v.q) / 3 };
}

lab('substitute', {
  title: 'Why dx has to change too',
  about: 'Changing to u stretches the strips. Each one gets wider and shorter by the same factor, so its area stays the same.',
  controls: [
    ['n', 'Number of strips', 2, 30, 1, 8, ''],
    ['b', 'Top limit for x', 0.5, 2, 0.1, 1.5, ''],
    ['i', 'Look at strip', 1, 30, 1, 6, ''],
  ],
  draw(g, v) {
    const m = g.H / 2;
    const f = (x) => 2 * x * Math.cos(x * x);
    const ax = g.axes([34, 14, g.W - 12, m - 18], [0, 2], [-3, 2.2], { x: 'x', y: '2x cos(x²)' });
    const bx = g.axes([34, m + 14, g.W - 12, g.H - 20], [0, 4], [-1.2, 1.2], { x: 'u = x²', y: 'cos u' });
    const w = v.b / v.n;
    const at = Math.min(v.i, v.n) - 1;
    for (let i = 0; i < v.n; i++) {
      const [a, b] = [i * w, (i + 1) * w];
      const x = (a + b) / 2;
      const c = i === at ? 'c2 fill' : 'c1 wash';
      const [y, z] = [f(x), Math.cos(x * x)];
      g.rect(ax.X(a), Math.min(ax.Y(0), ax.Y(y)), ax.X(b) - ax.X(a), Math.abs(ax.Y(y) - ax.Y(0)), c).rect(
        bx.X(a * a),
        Math.min(bx.Y(0), bx.Y(z)),
        bx.X(b * b) - bx.X(a * a),
        Math.abs(bx.Y(z) - bx.Y(0)),
        c,
      );
    }
    g.plot(ax, f, 'ink').plot(bx, Math.cos, 'ink');
  },
  now(v) {
    const w = v.b / v.n;
    const i = Math.min(v.i, v.n) - 1;
    const x = (i + 0.5) * w;
    return [
      ['Strip in x: width × height', `${fx(w, 3)} × ${fx(2 * x * Math.cos(x * x), 3)} = ${fx(w * 2 * x * Math.cos(x * x), 3)}`],
      ['Same strip in u', `${fx(2 * x * w, 3)} × ${fx(Math.cos(x * x), 3)} = ${fx(2 * x * w * Math.cos(x * x), 3)}`],
      ['Stretched by 2x', fx(2 * x, 3)],
    ];
  },
  work(v) {
    return [
      '$u=x^2$, so $\\dfrac{du}{dx}=2x$ and $du=2x\\,dx$',
      `Limits change as well: $x=0\\to u=0$ and $x=${tx(v.b)}\\to u=${tx(v.b * v.b)}$`,
      `$\\displaystyle\\int_0^{${tx(v.b)}}2x\\cos(x^2)\\,dx=\\int_0^{${tx(v.b * v.b)}}\\cos u\\,du=\\sin${tx(v.b * v.b)}=${tx(Math.sin(v.b * v.b), 3)}$`,
    ];
  },
  tries: [
    ['What goes wrong if you keep the old limits?', { b: 1.5, n: 8, i: 8 }, 'You would stop the lower picture at 1.5 instead of 2.25 and miss the last pieces. New variable, new limits.'],
  ],
});

lab('dominoes', {
  title: 'Induction as dominoes',
  about: 'You need two things: the first one falls, and each one knocks over the next.',
  controls: [
    ['s', 'First domino you push', 0, 5, 1, 1, ''],
    ['g', 'One link that does not work, after domino', 0, 11, 1, 0, ''],
  ],
  toggles: [
    ['push', 'Base case proved', true],
    ['link', 'Step proved: if k falls, k + 1 falls', true],
  ],
  time: () => 5,
  speed: 1.4,
  draw(g, v, t) {
    const n = 12;
    const w = (g.W - 40) / n;
    const y = g.H * 0.66;
    const h = Math.min(90, w * 2.4);
    g.line(8, y, g.W - 8, y, 'mut thick');
    for (let i = 1; i <= n; i++) {
      const falls = fallsAt(v, i);
      const q = clamp((t - 0.35 * (i - Math.max(1, v.s))) * 3, 0, 1);
      const a = falls ? rad(68) * q : 0;
      const x = 20 + (i - 0.5) * w;
      const th = Math.max(5, w * 0.22);
      const R = (px, py) => [x + px * Math.cos(a) + py * Math.sin(a), y + px * Math.sin(a) - py * Math.cos(a)];
      g.poly([R(-th, 0), R(0, 0), R(0, h), R(-th, h)], falls ? 'c3 wash' : 'c4 wash', true).text(x - th / 2, y + 18, `${i}`, 'tick');
    }
    g.text(
      12,
      22,
      !v.push
        ? 'Nobody pushed the first one'
        : !v.link
          ? 'It falls, but knocks nothing over'
          : v.g >= Math.max(1, v.s)
            ? `It stops after ${v.g}`
            : v.s > 1
              ? `Proved for n ≥ ${v.s} only`
              : 'Proved for every n ≥ 1',
      v.push && v.link && v.g < Math.max(1, v.s) ? 'c3 big' : 'c2 big',
      'start',
    );
  },
  now(v) {
    const c = Array.from({ length: 12 }, (_, i) => fallsAt(v, i + 1)).filter(Boolean).length;
    return [
      ['Dominoes that fall', `${c} of the 12 shown`],
      ['Base case', v.push ? `n = ${Math.max(1, v.s)}` : 'missing'],
      ['Inductive step', v.link ? 'there' : 'missing'],
    ];
  },
  work(v) {
    return [
      `**Base.** Show it is true for $n=${Math.max(1, v.s)}$. Work out both sides`,
      '**Assume** it is true for $n=k$',
      '**Show** it is true for $n=k+1$, and use the assumption to do it',
      `**Say it.** If true for $n=k$ then true for $n=k+1$. Since it is true for $n=${Math.max(1, v.s)}$, it is true for all $n\\ge${Math.max(1, v.s)}$ by induction`,
    ];
  },
  tries: [
    ['Take away the base case but keep the step.', { push: false, link: true, s: 1, g: 0 }, 'Nothing falls. A perfect step proves nothing without a start.'],
    ['Start at 4.', { push: true, link: true, s: 4, g: 0 }, 'It is proved from 4 upwards. This is normal: $2^n>n^2$ needs $n\\ge5$. Always start where the question says.'],
  ],
});
function fallsAt(v, i) {
  const s = Math.max(1, v.s);
  if (!v.push || i < s) return false;
  if (i === s) return true;
  return v.link && !(v.g >= s && i > v.g);
}

lab('slopefield', {
  title: 'See every solution at once',
  about: 'Each short line shows the slope there. The starting point picks one curve out of the whole family.',
  controls: [
    [
      'c',
      'Equation',
      [
        ['0', 'dy/dx = 0.5y'],
        ['1', 'dy/dx = 0.5y(1 − y/4)'],
        ['2', 'dy/dx + y = x'],
        ['3', 'dy/dx = −x/y'],
      ],
      '1',
    ],
    ['y', 'Start at y =', -3, 5, 0.25, 0.5, ''],
    ['x', 'when x =', -3, 3, 0.5, 0, ''],
  ],
  draw(g, v) {
    const e = FIELDS[v.c];
    const ax = g.axes([26, 12, g.W - 12, g.H - 24], [-4, 6], [-4, 6]);
    for (let i = 0; i <= 20; i++)
      for (let j = 0; j <= 20; j++) {
        const [x, y] = [-4 + i / 2, -4 + j / 2];
        const m = e.f(x, y);
        if (!Number.isFinite(m)) continue;
        const kx = ax.X(1) - ax.X(0);
        const ky = ax.Y(0) - ax.Y(1);
        const n = Math.hypot(kx, m * ky);
        const L = Math.min(kx, ky) * 0.19;
        g.line(ax.X(x) - (L * kx) / n, ax.Y(y) + (L * m * ky) / n, ax.X(x) + (L * kx) / n, ax.Y(y) - (L * m * ky) / n, 'c1 thin');
      }
    for (const d of [1, -1]) {
      let [x, y] = [v.x, v.y];
      const p = [[ax.X(x), ax.Y(y)]];
      for (let i = 0; i < 1000; i++) {
        const h = d * 0.01;
        const k1 = e.f(x, y);
        const k2 = e.f(x + h / 2, y + (h / 2) * k1);
        if (!Number.isFinite(k2) || Math.abs(k2) > 60) break;
        const y2 = y + h * k2;
        if (v.c === '3' && y2 * y <= 0) break;
        x += h;
        y = y2;
        if (x < -4 || x > 6 || y < -4 || y > 6) break;
        p.push([ax.X(x), ax.Y(y)]);
      }
      g.poly(p, 'c2 thick');
    }
    g.dot(ax.X(v.x), ax.Y(v.y), 6);
  },
  now(v) {
    const e = FIELDS[v.c];
    const m = e.f(v.x, v.y);
    return [
      ['Slope at the start', Number.isFinite(m) ? fx(m) : 'not defined'],
      ['Constant for this curve', e.C(v.x, v.y)],
      ['Type', e.type],
    ];
  },
  work(v) {
    return FIELDS[v.c].tex;
  },
  tries: [
    [
      'In the second one, start anywhere above 0. Where does it end up?',
      { c: '1', y: 0.5, x: 0 },
      'At 4, always. The slope is zero when $y=4$. That is the limit SQA asks you to "write down" for a population.',
    ],
    ['Start with y negative.', { c: '1', y: -0.5, x: 0 }, 'It runs away from 0. The constant $A$ changes sign, which is why you keep the $\\pm$ until you use the starting values.'],
    ['What shapes does the last one make?', { c: '3', y: 3, x: 0 }, 'Circles. Separating gives $x^2+y^2=C$.'],
  ],
});
const FIELDS = [
  {
    f: (x, y) => 0.5 * y,
    C: (x, y) => `A = ${fx(y * Math.exp(-x / 2), 3)}`,
    type: 'separable',
    tex: ['Separate: $\\displaystyle\\int\\frac{dy}{y}=\\int0.5\\,dx$', '$\\ln|y|=0.5x+c$, so $y=Ae^{0.5x}$ with $A=\\pm e^c$'],
  },
  {
    f: (x, y) => 0.5 * y * (1 - y / 4),
    C: (x, y) => (Math.abs(4 - y) < 1e-9 ? 'y stays at 4' : `A = ${fx((y / (4 - y)) * Math.exp(-x / 2), 3)}`),
    type: 'separable, with partial fractions',
    tex: [
      'Separate: $\\displaystyle\\int\\frac{4}{y(4-y)}\\,dy=\\int0.5\\,dx$',
      'Partial fractions: $\\dfrac{4}{y(4-y)}=\\dfrac1y+\\dfrac1{4-y}$',
      '$\\ln|y|-\\ln|4-y|=0.5x+c$. The **minus** comes from the $-y$ in $4-y$',
      '$\\dfrac{y}{4-y}=Ae^{0.5x}$, so $y=\\dfrac{4Ae^{0.5x}}{1+Ae^{0.5x}}$',
    ],
  },
  {
    f: (x, y) => x - y,
    C: (x, y) => `c = ${fx((y - x + 1) * Math.exp(x), 3)}`,
    type: 'first order linear',
    tex: [
      'Already in the form $\\dfrac{dy}{dx}+Py=Q$, with $P=1$',
      'Integrating factor: $e^{\\int1\\,dx}=e^x$',
      '$\\dfrac{d}{dx}(ye^x)=xe^x$, so $ye^x=xe^x-e^x+c$',
      '$y=x-1+ce^{-x}$. The $c$ gets multiplied by $e^{-x}$ too',
    ],
  },
  {
    f: (x, y) => (Math.abs(y) < 1e-6 ? NaN : -x / y),
    C: (x, y) => `C = ${fx(x * x + y * y)}`,
    type: 'separable',
    tex: ['Separate: $\\displaystyle\\int y\\,dy=-\\int x\\,dx$', '$\\tfrac12y^2=-\\tfrac12x^2+c$, so $x^2+y^2=C$'],
  },
];

lab('second', {
  title: 'Second order: three kinds of answer',
  about: 'y″ + by′ + cy = 0. The number b² − 4c decides which kind you get.',
  controls: [
    ['b', 'b', 0, 6, 0.25, 1, ''],
    ['c', 'c', 1, 9, 0.5, 4, ''],
    ['y', 'Start height y(0)', -3, 3, 0.5, 2, ''],
    ['s', 'Start slope y′(0)', -4, 4, 0.5, 0, ''],
    ['f', 'Constant on the right-hand side', -8, 8, 1, 0, ''],
  ],
  draw(g, v) {
    const s = solve2(v);
    const ax = g.axes([28, 12, g.W - 12, g.H - 24], [0, 8], [-4, 4], { x: 'x', y: 'y' });
    if (v.f) g.line(ax.l, ax.Y(s.P), ax.r, ax.Y(s.P), 'c3 dash').text(ax.r, ax.Y(s.P) - 7, 'particular integral', 'c3', 'end');
    if (s.D < -1e-9) for (const q of [1, -1]) g.plot(ax, (x) => s.P + q * s.amp * Math.exp((-v.b * x) / 2), 'mut dash thin');
    g.plot(ax, s.f, 'c1 thick').dot(ax.X(0), ax.Y(v.y), 5, 'c2');
    g.text(g.W / 2, 22, s.words, 'c2 big');
  },
  now(v) {
    const s = solve2(v);
    return [
      ['b² − 4c', fx(s.D)],
      ['Roots of m² + bm + c = 0', s.roots],
      ['Settles at', v.b ? fx(s.P) : 'never settles'],
    ];
  },
  work(v) {
    const s = solve2(v);
    return [
      `Auxiliary equation: $m^2+${tx(v.b)}m+${tx(v.c)}=0$, with $b^2-4ac=${tx(s.D)}$`,
      `So the complementary function is $y=${s.tex}$`,
      ...(v.f ? [`Particular integral, try $y=k$: $${tx(v.c)}k=${v.f}$, so $k=${tx(s.P, 3)}$. Add it **before** you use the starting values`] : []),
      `Use $y(0)=${v.y}$ and $y'(0)=${v.s}$ to get $A=${tx(s.A, 3)}$ and $B=${tx(s.B, 3)}$`,
    ];
  },
  tries: [
    ['Set b to 0.', { b: 0, c: 4, y: 2, s: 0, f: 0 }, 'Pure waves, for ever: $y=A\\cos2x+B\\sin2x$. This is SHM.'],
    ['Find where the waves just disappear for c = 4.', { b: 4, c: 4, y: 2, s: 0, f: 0 }, 'At $b=4$, where $b^2-4c=0$: a repeated root, and you need the extra $x$ in $(A+Bx)e^{-2x}$.'],
  ],
});
function solve2(v) {
  const D = v.b * v.b - 4 * v.c;
  const P = v.f / v.c;
  const y0 = v.y - P;
  const p = -v.b / 2;
  if (D < -1e-9) {
    const q = Math.sqrt(-D) / 2;
    const A = y0;
    const B = (v.s - p * A) / q;
    return {
      D,
      P,
      A,
      B,
      amp: Math.hypot(A, B),
      words: 'Complex roots: it waves',
      roots: `${fx(p)} ± ${fx(q)}i`,
      tex: `${v.b ? `e^{${tx(p)}x}(` : ''}A\\cos${tx(q)}x+B\\sin${tx(q)}x${v.b ? ')' : ''}`,
      f: (x) => P + Math.exp(p * x) * (A * Math.cos(q * x) + B * Math.sin(q * x)),
    };
  }
  if (D < 1e-9) {
    const A = y0;
    const B = v.s - p * A;
    return { D, P, A, B, words: 'Equal roots', roots: `${fx(p)} twice`, tex: `(A+Bx)e^{${tx(p)}x}`, f: (x) => P + (A + B * x) * Math.exp(p * x) };
  }
  const [m1, m2] = [p + Math.sqrt(D) / 2, p - Math.sqrt(D) / 2];
  const B = (v.s - m1 * y0) / (m2 - m1);
  const A = y0 - B;
  return { D, P, A, B, words: 'Two real roots', roots: `${fx(m1)} and ${fx(m2)}`, tex: `Ae^{${tx(m1)}x}+Be^{${tx(m2)}x}`, f: (x) => P + A * Math.exp(m1 * x) + B * Math.exp(m2 * x) };
}

lab('graphmoves', {
  title: 'Change the function, change the graph',
  about: 'Outside the bracket changes height. Inside the bracket changes x, and does the opposite of what you expect.',
  controls: [
    [
      'c',
      'f(x)',
      [
        ['0', 'x³ − 3x  (odd)'],
        ['1', 'x² − 2  (even)'],
        ['2', 'x² − 2x − 1  (neither)'],
        ['3', 'eˣ − 2  (has an inverse)'],
      ],
      '2',
    ],
    [
      'm',
      'Draw',
      [
        ['abs', '|f(x)|'],
        ['neg', 'f(−x)'],
        ['inv', 'the inverse, f⁻¹(x)'],
        ['in', 'f(x + a)'],
        ['out', 'f(x) + a'],
        ['str', 'f(ax)'],
      ],
      'abs',
    ],
    ['a', 'a', -3, 3, 0.5, 2, ''],
  ],
  draw(g, v) {
    const [f] = FUNS[v.c];
    const k = Math.min(g.W, g.H) / 9;
    const hw = g.W / 2 / k;
    const hh = g.H / 2 / k;
    const ax = g.axes([4, 4, g.W - 4, g.H - 4], [-hw, hw], [-hh, hh], { x: 'x', y: 'y' });
    g.plot(ax, f, 'c1 dash', -hw, hw, 500);
    if (v.m === 'inv') {
      g.line(ax.X(-9), ax.Y(-9), ax.X(9), ax.Y(9), 'mut dash thin');
      const p = [];
      for (let i = 0; i <= 400; i++) {
        const x = -hw + (2 * hw * i) / 400;
        const y = f(x);
        if (Math.abs(y) < hw && Math.abs(x) < hh) p.push([ax.X(y), ax.Y(x)]);
      }
      g.poly(p, 'c2 thick');
    } else g.plot(ax, moved(v), 'c2 thick', -hw, hw, 500);
  },
  now(v) {
    const [f, kind] = FUNS[v.c];
    const q = 1.5;
    return [
      ['f(1.5)', fx(f(q))],
      ['f(−1.5)', fx(f(-q))],
      ['So f is', kind],
      ...(v.m === 'inv' ? [['Is the reflection a function?', v.c === '3' ? 'yes: one y for each x' : 'no: some x have more than one y']] : []),
    ];
  },
  work(v) {
    const [, , t] = FUNS[v.c];
    const a = v.a;
    return [
      `$f(x)=${t[0]}$`,
      `$f(-x)=${t[1]}$`,
      {
        abs: '$|f(x)|$: fold up everything under the x-axis. A crossing turns into a sharp corner, where there is no derivative',
        neg: '$f(-x)$: reflect in the y-axis. Even means nothing changes. Odd means it is the same as turning it upside down',
        inv: 'The inverse swaps $x$ and $y$, so it is the reflection in $y=x$. Domain and range swap as well',
        in: `$f(x${signed(a)})$ moves ${a > 0 ? 'left' : 'right'} by ${Math.abs(a)}`,
        out: `$f(x)${signed(a)}$ moves ${a > 0 ? 'up' : 'down'} by ${Math.abs(a)}`,
        str: a ? `$f(${tx(a)}x)$ divides every $x$ by $${tx(a)}$` : '$f(0x)$ is just the constant $f(0)$',
      }[v.m],
    ];
  },
  tries: [
    ['Is a function that is not odd always even?', { c: '2', m: 'neg' }, 'No. This one is **neither**: $f(-x)$ matches neither $f(x)$ nor $-f(x)$. Many lost marks on this in 2024.'],
    ['Try f(x + 2). Which way did it go?', { c: '2', m: 'in', a: 2 }, 'Left. You need a smaller $x$ to get the same value.'],
  ],
});
const FUNS = [
  [(x) => x ** 3 - 3 * x, 'odd', ['x^3-3x', '-x^3+3x=-f(x)']],
  [(x) => x * x - 2, 'even', ['x^2-2', 'x^2-2=f(x)']],
  [(x) => x * x - 2 * x - 1, 'neither', ['x^2-2x-1', 'x^2+2x-1']],
  [(x) => Math.exp(x) - 2, 'neither', ['e^x-2', 'e^{-x}-2']],
];
function moved(v) {
  const f = FUNS[v.c][0];
  const a = v.a;
  return { abs: (x) => Math.abs(f(x)), neg: (x) => f(-x), in: (x) => f(x + a), out: (x) => f(x) + a, str: (x) => f(a * x) }[v.m];
}

lab('primes', {
  title: 'Factors, evens and remainders',
  about: 'Every whole number is built from primes in exactly one way. Proofs about "divides by" come from this.',
  controls: [
    ['n', 'n', 2, 200, 1, 60, ''],
    ['m', 'Divide by', 2, 12, 1, 4, ''],
  ],
  draw(g, v) {
    const f = factors(v.n);
    const cols = v.m;
    const rows = Math.ceil(v.n / cols);
    const k = Math.min(22, (g.W * 0.44) / cols, (g.H - 40) / rows);
    g.text(12, 20, `${v.n} dots in rows of ${v.m}`, 'mut', 'start');
    for (let i = 0; i < v.n; i++) {
      const r = Math.floor(i / cols);
      g.dot(20 + (i % cols) * k, 40 + r * k, Math.min(6, k * 0.34), r < Math.floor(v.n / cols) ? 'c1' : 'c2');
    }
    const x0 = g.W * 0.72;
    let n = v.n;
    let y = 34;
    const dy = Math.min(46, (g.H - 60) / Math.max(1, f.length));
    g.text(x0, y, `${n}`, 'big');
    for (const p of f.slice(0, -1)) {
      n /= p;
      g.line(x0, y + 5, x0 - 26, y + dy - 14, 'mut')
        .line(x0, y + 5, x0 + 14, y + dy - 14, 'mut')
        .text(x0 - 30, y + dy, `${p}`, 'c3 big')
        .text(x0 + 18, y + dy, `${n}`, 'big');
      y += dy;
    }
  },
  now(v) {
    return [
      ['Prime factors', factors(v.n).join(' × ')],
      ['Whole rows', `${Math.floor(v.n / v.m)}`],
      ['Left over', `${v.n % v.m}`],
    ];
  },
  work(v) {
    return [
      `$${v.n}=${v.m}\\times${Math.floor(v.n / v.m)}+${v.n % v.m}$`,
      `So $${v.n}$ has the form $${v.m}k${v.n % v.m ? `+${v.n % v.m}` : ''}$`,
      `$${v.n}=${factors(v.n).join('\\times')}$, and there is no other way to do it`,
    ];
  },
  tries: [
    [
      'Is every odd number of the form 4k + 1 or 4k + 3?',
      { n: 63, m: 4 },
      'Yes. Rows of 4 leave 0, 1, 2 or 3. If 0 or 2 are left the number is even. This is how you split a proof into cases.',
    ],
    ['A square number: what is special about its prime factors?', { n: 144, m: 12 }, 'Each prime appears an even number of times. That is why $\\sqrt2$ cannot be a fraction.'],
  ],
});
function factors(n) {
  const out = [];
  let p = 2;
  while (n > 1) {
    while (n % p === 0) {
      out.push(p);
      n /= p;
    }
    p++;
    if (p * p > n && n > 1) {
      out.push(n);
      break;
    }
  }
  return out;
}
