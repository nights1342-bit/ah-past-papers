/* The Mechanics experiments, many of them also used by Physics and Maths. How one is written is explained in labs.js. */

lab('projectile', {
  title: 'Throw it and see',
  about: 'Watch the sideways arrow. It never changes. Only the up-and-down one does.',
  controls: [
    ['u', 'Launch speed', 5, 40, 1, 24, 'm s⁻¹'],
    ['a', 'Angle of projection', 5, 85, 1, 40, '°'],
    ['h', 'Height of the launch point', 0, 30, 1, 0, 'm'],
  ],
  toggles: [
    ['parts', 'Velocity parts', true],
    ['ghost', 'The other angle, 90° − θ', false],
  ],
  time: (v) => flight(v).T,
  draw(g, v, t) {
    const { T, R, H, vx, vy } = flight(v);
    const twin = flight({ ...v, a: 90 - v.a });
    const wide = Math.max(R, v.ghost ? twin.R : 0, v.land ? v.land[1] : 0) * 1.08 + 1;
    const high = Math.max(H, v.ghost ? twin.H : 0, v.wall ? v.wall[1] : 0) * 1.15 + 1;
    const k = Math.min((g.W - 64) / wide, (g.H - 56) / high);
    const X = (x) => 34 + x * k;
    const Y = (y) => g.H - 28 - y * k;
    const path = (f, cls) =>
      g.poly(
        Array.from({ length: 61 }, (_, i) => {
          const s = (f.T * i) / 60;
          return [X(f.vx * s), Y(v.h + f.vy * s - (G / 2) * s * s)];
        }),
        cls,
      );
    g.line(8, Y(0), g.W - 8, Y(0), 'mut');
    // A wall to clear and a strip to land on, when a target asks for them (goals.js).
    if (v.land) g.rect(X(v.land[0]), Y(0) - 3, (v.land[1] - v.land[0]) * k, 6, 'c3 fill').text(X((v.land[0] + v.land[1]) / 2), Y(0) - 10, 'land here', 'c3');
    if (v.wall) g.line(X(v.wall[0]), Y(0), X(v.wall[0]), Y(v.wall[1]), 'c4 bar').text(X(v.wall[0]), Y(v.wall[1]) - 10, `${v.wall[1]} m`, 'c4');
    if (v.h) g.rect(8, Y(v.h), 26, v.h * k, 'mut wash');
    if (v.ghost) path(twin, 'c4 dash');
    path({ T, vx, vy }, 'c1 dash');
    const top = vy / G;
    g.line(X(vx * top), Y(H), X(vx * top), Y(0), 'mut dash thin').text(X(vx * top), Y(H) - 8, `H = ${fx(H, 1)} m`, 'c3');
    g.text(X(R), Y(0) + 17, `R = ${fx(R, 1)} m`, 'c2');
    g.angle(X(0), Y(v.h), 30, 0, v.a, 'mut', `${v.a}°`);
    const s = Math.min(t, T);
    const [x, y, w] = [vx * s, v.h + vy * s - (G / 2) * s * s, vy - G * s];
    if (v.parts) {
      const q = 70 / 24;
      g.arrow(X(x), Y(y), vx * q, 0, 'c2', 'vₓ');
      g.arrow(X(x), Y(y), 0, -w * q, 'c3', 'vᵧ');
    }
    g.dot(X(x), Y(Math.max(0, y)), 7);
  },
  now(v, t) {
    const f = flight(v);
    const s = Math.min(t, f.T);
    const w = f.vy - G * s;
    return [
      ['Time', `${fx(s)} s`],
      ['Speed', `${fx(Math.hypot(f.vx, w), 1)} m s⁻¹`],
      ['Sideways velocity', `${fx(f.vx, 1)} m s⁻¹`],
      ['Upward velocity', `${fx(w, 1)} m s⁻¹`],
    ];
  },
  work(v) {
    const f = flight(v);
    const [u, a] = [v.u, v.a];
    return [
      `Split the velocity first: $u_x=${u}\\cos${a}\\degree=${tx(f.vx)}$ and $u_y=${u}\\sin${a}\\degree=${tx(f.vy)}$`,
      `Top of the path, where $v_y=0$: $0=${tx(f.vy)}^2-2(9.8)s$, so it rises $s=${tx(f.vy ** 2 / 19.6)}$ m${v.h ? ` above the launch point` : ''}`,
      v.h ? `Landing, $s=-${v.h}$: $-${v.h}=${tx(f.vy)}t-4.9t^2$, so $t=${tx(f.T)}$ s` : `Landing, $s=0$: $0=${tx(f.vy)}t-4.9t^2$, so $t=${tx(f.T)}$ s`,
      `Range: $R=u_xt=${tx(f.vx)}\\times${tx(f.T)}=${tx(f.R)}$ m`,
    ];
  },
  tries: [
    [
      'The ball is thrown at 40° and lands. Which other angle lands in the same place?',
      { u: 24, a: 40, h: 0, ghost: true },
      '50°, because $\\sin2\\theta$ is the same for $\\theta$ and $90\\degree-\\theta$. Turn on "The other angle" to see it.',
    ],
    ['Double the launch speed from 15 to 30. Does the range double?', { u: 30, a: 45, h: 0 }, 'It becomes **four** times as big. $R=\\dfrac{u^2\\sin2\\theta}{g}$ has $u^2$ in it.'],
    [
      'From the top of a 30 m cliff, is 45° still the best angle?',
      { u: 20, a: 45, h: 30 },
      'No. Try 32° to 34°. The rule "45° goes furthest" only works when it lands at the height it started from.',
    ],
  ],
});
function flight(v) {
  const vx = v.u * Math.cos(rad(v.a));
  const vy = v.u * Math.sin(rad(v.a));
  const T = (vy + Math.sqrt(vy * vy + 2 * G * v.h)) / G;
  return { vx, vy, T, R: vx * T, H: v.h + (vy * vy) / (2 * G) };
}

lab('strings', {
  title: 'Two strings holding a weight',
  about: 'The steeper string always does more of the work. Flat strings need huge tensions.',
  controls: [
    ['a', 'Left string, angle to the horizontal', 5, 85, 1, 30, '°'],
    ['b', 'Right string, angle to the horizontal', 5, 85, 1, 60, '°'],
    ['m', 'Mass', 1, 20, 1, 5, 'kg'],
  ],
  toggles: [
    ['parts', 'Show the components', false],
    ['tri', 'Triangle of forces', true],
  ],
  draw(g, v) {
    const { T1, T2, W } = twoStrings(v);
    const full = v.tri && g.W > 520;
    const w = full ? g.W * 0.62 : g.W;
    const [ta, tb] = [Math.tan(rad(v.a)), Math.tan(rad(v.b))];
    const d = Math.min(g.H * 0.46, (w - 50) / (1 / ta + 1 / tb));
    const span = d * (1 / ta + 1 / tb);
    const lx = (w - span) / 2;
    const top = 26;
    const px = lx + d / ta;
    const py = top + d;
    g.line(8, top, w - 8, top, 'mut thick')
      .line(lx, top, px, py, 'mut')
      .line(lx + span, top, px, py, 'mut');
    const k = Math.min(130, g.H - py - 34) / Math.max(T1, T2, W);
    const [ax, ay, bx, by] = [T1 * Math.cos(rad(v.a)) * k, T1 * Math.sin(rad(v.a)) * k, T2 * Math.cos(rad(v.b)) * k, T2 * Math.sin(rad(v.b)) * k];
    g.line(px - 60, py, px + 60, py, 'mut dash thin')
      .angle(px, py, 44, 180 - v.a, 180, 'mut')
      .angle(px, py, 44, 0, v.b, 'mut')
      .text(px - 52, py + 17, `${v.a}°`, 'mut word', 'end')
      .text(px + 52, py + 17, `${v.b}°`, 'mut word', 'start');
    if (v.parts)
      g.arrow(px, py, -ax, 0, 'c1 faint')
        .arrow(px, py, 0, -ay, 'c1 faint')
        .arrow(px, py, bx, 0, 'c2 faint')
        .arrow(px + 4, py, 0, -by, 'c2 faint');
    g.arrow(px, py, -ax, -ay, 'c1', 'T₁')
      .arrow(px, py, bx, -by, 'c2', 'T₂')
      .arrow(px, py, 0, W * k, 'c3', 'mg')
      .dot(px, py, 8);
    if (full) {
      const q = Math.min(120 / Math.max(T1, T2, W), (g.H - 90) / W);
      const x0 = w + (g.W - w) * 0.62;
      const y0 = 60;
      g.text(w + (g.W - w) / 2, 26, 'Nose to tail, they close up', 'mut')
        .arrow(x0, y0, 0, W * q, 'c3', '')
        .arrow(x0, y0 + W * q, (bx / k) * q, (-by / k) * q, 'c2', '')
        .arrow(x0 + (bx / k) * q, y0 + W * q - (by / k) * q, (-ax / k) * q, (-ay / k) * q, 'c1', '');
    }
  },
  now(v) {
    const s = twoStrings(v);
    return [
      ['Left tension T₁', `${fx(s.T1, 1)} N`],
      ['Right tension T₂', `${fx(s.T2, 1)} N`],
      ['Weight', `${fx(s.W, 1)} N`],
      ['T₁ + T₂', `${fx(s.T1 + s.T2, 1)} N`],
    ];
  },
  work(v) {
    const s = twoStrings(v);
    return [
      `Across: $T_1\\cos${v.a}\\degree=T_2\\cos${v.b}\\degree$, so $T_1=${tx(Math.cos(rad(v.b)) / Math.cos(rad(v.a)), 3)}\\,T_2$`,
      `Up and down: $T_1\\sin${v.a}\\degree+T_2\\sin${v.b}\\degree=${v.m}\\times9.8=${tx(s.W)}$`,
      `Put the first into the second: $T_2=${tx(s.T2)}$ N and $T_1=${tx(s.T1)}$ N`,
      `Or Lami: $\\dfrac{T_1}{\\sin${90 + v.b}\\degree}=\\dfrac{T_2}{\\sin${90 + v.a}\\degree}=\\dfrac{${tx(s.W)}}{\\sin${180 - v.a - v.b}\\degree}$`,
    ];
  },
  tries: [
    [
      'Both strings at 30°. Is each tension half of the weight?',
      { a: 30, b: 30, m: 5 },
      'No. Each one **equals** the weight. Only the vertical parts share the weight, and $\\sin30\\degree=\\tfrac12$.',
    ],
    [
      'Pull the strings nearly flat, 5° each. Could they ever be completely flat?',
      { a: 5, b: 5, m: 5 },
      'Never. A flat string has no vertical part, so nothing would hold the weight up. The tension grows without limit.',
    ],
    [
      'One string at 20°, the other at 80°. Which has the bigger tension?',
      { a: 20, b: 80, m: 5 },
      'The steep one. The horizontal parts must be equal, so the steep string, which has little horizontal part, has to pull harder.',
    ],
  ],
});
function twoStrings(v) {
  const W = v.m * G;
  const s = Math.sin(rad(v.a + v.b));
  return { W, T1: (W * Math.cos(rad(v.b))) / s, T2: (W * Math.cos(rad(v.a))) / s };
}

lab('incline', {
  title: 'Block on a rough slope',
  about: 'Friction only pushes as hard as it needs to, until it reaches its limit μR.',
  controls: [
    ['a', 'Angle of the slope', 0, 60, 1, 25, '°'],
    ['mu', 'Coefficient of friction μ', 0, 1.2, 0.05, 0.6, ''],
    ['m', 'Mass', 1, 20, 1, 5, 'kg'],
    ['P', 'Pull up the slope', 0, 200, 1, 0, 'N'],
  ],
  toggles: [['parts', 'Split the weight', true]],
  draw(g, v) {
    const s = slope(v);
    const a = rad(v.a);
    const [cs, sn] = [Math.cos(a), Math.sin(a)];
    const L = Math.min((g.W - 60) / Math.max(cs, 0.5), (g.H - 70) / Math.max(sn, 0.35));
    const x0 = (g.W - L * cs) / 2;
    const y0 = g.H - 32;
    g.poly(
      [
        [x0, y0],
        [x0 + L * cs, y0 - L * sn],
        [x0 + L * cs, y0],
      ],
      'mut wash',
      true,
    )
      .poly(
        [
          [x0, y0],
          [x0 + L * cs, y0 - L * sn],
        ],
        'mut thick',
      )
      .angle(x0, y0, 44, 0, v.a, 'mut', `${v.a}°`);
    const at = (along, up) => [x0 + along * cs - up * sn, y0 - along * sn - up * cs];
    const mid = L * 0.55;
    const b = 38;
    g.poly([at(mid - b / 2, 0), at(mid + b / 2, 0), at(mid + b / 2, b * 0.8), at(mid - b / 2, b * 0.8)], 'ink wash', true);
    const [cx, cy] = at(mid, b * 0.4);
    const k = 88 / Math.max(s.W, v.P, 30);
    const along = (F, cls, name, lift = 0) => {
      const [x, y] = at(mid, b * 0.4 + lift);
      g.arrow(x, y, F * k * cs, -F * k * sn, cls, name);
    };
    if (v.parts) {
      along(-s.W * sn, 'c3 faint', 'mg sin θ', 14);
      g.arrow(cx, cy, s.W * cs * sn * k, s.W * cs * cs * k, 'c3 faint', 'mg cos θ');
    }
    g.arrow(cx, cy, 0, s.W * k, 'c3', 'mg').arrow(cx, cy, -s.R * sn * k, -s.R * cs * k, 'c1', 'R');
    along(s.F, 'c2', Math.abs(s.F) > 0.5 ? 'F' : '', -b * 0.35);
    if (v.P) along(v.P, 'c4', 'P');
    g.text(12, 20, s.a === 0 ? 'It stays still' : `It ${s.a > 0 ? 'goes up' : 'slides down'} at ${fx(Math.abs(s.a))} m s⁻²`, s.a === 0 ? 'c3 big' : 'c2 big', 'start');
  },
  now(v) {
    const s = slope(v);
    return [
      ['Normal reaction R', `${fx(s.R, 1)} N`],
      ['Most friction can be, μR', `${fx(s.max, 1)} N`],
      ['Friction it needs now', `${fx(Math.abs(s.F), 1)} N ${Math.abs(s.F) < 0.05 ? '' : s.F > 0 ? 'up the slope' : 'down the slope'}`],
      ['Acceleration', `${fx(s.a)} m s⁻²`],
    ];
  },
  work(v) {
    const s = slope(v);
    const d = s.W * Math.sin(rad(v.a));
    return [
      `At right angles to the slope: $R=mg\\cos\\theta=${tx(s.W)}\\cos${v.a}\\degree=${tx(s.R)}$`,
      `Most friction possible: $\\mu R=${tx(v.mu)}\\times${tx(s.R)}=${tx(s.max)}$`,
      `Along the slope, without friction: $P-mg\\sin\\theta=${v.P}-${tx(d)}=${tx(v.P - d)}$ N`,
      s.a === 0
        ? `Friction can match ${tx(Math.abs(v.P - d))} N because it is no more than ${tx(s.max)} N. **It stays still.**`
        : `Friction cannot match that, so it moves with $F=\\mu R$ against the motion: $${v.m}a=${tx(v.P - d)}${s.F < 0 ? '-' : '+'}${tx(s.max)}$, and $a=${tx(s.a)}$ m s$^{-2}$`,
    ];
  },
  tries: [
    ['μ is 0.6. At what angle does it start to slide with no pull?', { a: 31, mu: 0.6, P: 0 }, 'At $\\tan\\theta=\\mu$, so $\\theta=\\tan^{-1}0.6=31\\degree$. One degree more and it goes.'],
    [
      'Now make the block four times heavier. Does it slip sooner?',
      { a: 30, mu: 0.6, m: 20, P: 0 },
      'No. Both the pull down the slope and the friction limit grow with $m$, so $m$ cancels.',
    ],
    [
      'Pull up the slope harder and harder. What does friction do?',
      { a: 25, mu: 0.6, m: 5, P: 21 },
      'It shrinks to zero, then turns round and points **down** the slope. It always opposes the way the block would move.',
    ],
  ],
});
function slope(v) {
  const W = v.m * G;
  const R = W * Math.cos(rad(v.a));
  const max = v.mu * R;
  const drive = v.P - W * Math.sin(rad(v.a));
  const still = Math.abs(drive) <= max + 1e-9;
  const F = still ? -drive : -Math.sign(drive) * max;
  return { W, R, max, F, a: still ? 0 : (drive + F) / v.m };
}

lab('collision', {
  title: 'Two trolleys collide',
  about: 'Change anything you like. The total momentum bar is the same before and after.',
  controls: [
    ['m1', 'Mass of A', 1, 10, 1, 4, 'kg'],
    ['m2', 'Mass of B', 1, 10, 1, 2, 'kg'],
    ['u1', 'Velocity of A before', 0, 8, 0.5, 5, 'm s⁻¹'],
    ['u2', 'Velocity of B before', -8, 0, 0.5, -2, 'm s⁻¹'],
    [
      'e',
      'After they hit',
      [
        [0, 'They stick together'],
        [0.5, 'They bounce a little'],
        [1, 'They bounce with no energy lost'],
      ],
      0,
    ],
  ],
  time: () => 4,
  draw(g, v, t) {
    const c = crash(v);
    const y = g.H * 0.4;
    const hit = 1.6;
    const k = Math.min(20, g.W / 30);
    const mid = g.W * 0.5;
    const size = (m) => 24 + m * 3.4;
    const [w1, w2] = [size(v.m1), size(v.m2)];
    const s = t - hit;
    const [a, b] = s < 0 ? [v.u1, v.u2] : [c.v1, c.v2];
    const xa = mid - w1 + a * s * k;
    const xb = mid + b * s * k;
    g.line(8, y, g.W - 8, y, 'mut thick')
      .rect(xa, y - w1 * 0.7, w1, w1 * 0.7, 'c1 wash', 4)
      .rect(xb, y - w2 * 0.7, w2, w2 * 0.7, 'c2 wash', 4);
    g.text(xa + w1 / 2, y - w1 * 0.35 + 5, 'A')
      .text(xb + w2 / 2, y - w2 * 0.35 + 5, 'B')
      .arrow(xa + w1 / 2, y - w1 * 0.7 - 12, a * 9, 0, 'c1')
      .arrow(xb + w2 / 2, y - w2 * 0.7 - 12, b * 9, 0, 'c2');
    const q = (g.W * 0.36) / Math.max(10, v.m1 * v.u1 - v.m2 * v.u2, Math.abs(v.m1 * c.v1) + Math.abs(v.m2 * c.v2));
    const row = (label, p1a, p2a, yy) => {
      const x = g.W / 2;
      g.text(10, yy + 4, label, 'mut', 'start')
        .line(x, yy - 14, x, yy + 14, 'mut thin')
        .arrow(x, yy - 5, p1a * q, 0, 'c1')
        .arrow(x + p1a * q, yy + 5, p2a * q, 0, 'c2');
      g.dot(x + (p1a + p2a) * q, yy + 5, 4, 'c3');
    };
    row('Before', v.m1 * v.u1, v.m2 * v.u2, g.H * 0.6);
    row('After', v.m1 * c.v1, v.m2 * c.v2, g.H * 0.78);
    const x = g.W / 2 + c.p * q;
    g.line(x, g.H * 0.52, x, g.H * 0.86, 'c3 dash').text(x, g.H - 8, `total momentum ${fx(c.p, 1)} kg m s⁻¹`, 'c3');
  },
  now(v) {
    const c = crash(v);
    return [
      ['A after', `${fx(c.v1)} m s⁻¹`],
      ['B after', `${fx(c.v2)} m s⁻¹`],
      ['Impulse on B', `${fx(c.J)} N s`],
      ['Impulse on A', `${fx(-c.J)} N s`],
    ];
  },
  bars(v, t) {
    const c = crash(v);
    return t < 1.6
      ? [
          ['Kinetic energy', c.k0, 'c2', `${fx(c.k0, 1)} J`],
          ['Lost in the collision', 0, 'mut', '0 J'],
        ]
      : [
          ['Kinetic energy', c.k1, 'c2', `${fx(c.k1, 1)} J`],
          ['Lost in the collision', Math.max(0, c.k0 - c.k1), 'mut', `${fx(Math.max(0, c.k0 - c.k1), 1)} J`],
        ];
  },
  work(v) {
    const c = crash(v);
    return [
      `Momentum before: $${v.m1}(${tx(v.u1)})+${v.m2}(${tx(v.u2)})=${tx(c.p)}$`,
      v.e === 0
        ? `After, joined: $(${v.m1}+${v.m2})v=${tx(c.p)}$, so $v=${tx(c.v1)}$ m s$^{-1}$`
        : `After: $${v.m1}(${tx(c.v1)})+${v.m2}(${tx(c.v2)})=${tx(v.m1 * c.v1 + v.m2 * c.v2)}$, the same (to rounding)`,
      `Impulse on B: $mv-mu=${v.m2}(${tx(c.v2)})-${v.m2}(${tx(v.u2)})=${tx(c.J)}$ N s, and A gets exactly the opposite`,
    ];
  },
  tries: [
    [
      'Can two moving trolleys stick together and stop dead?',
      { m1: 2, m2: 4, u1: 4, u2: -2, e: 0 },
      'Yes, when their momenta are equal and opposite: $2\\times4=4\\times2$. All the kinetic energy goes, but no momentum is lost.',
    ],
    [
      'A heavy trolley hits a light one that is standing still, and bounces. Which gets the bigger impulse?',
      { m1: 10, m2: 1, u1: 5, u2: 0, e: 1 },
      'Neither. They are equal and opposite (Newton 3). The light one just changes velocity more.',
    ],
  ],
});
function crash(v) {
  const e = Number(v.e);
  const p = v.m1 * v.u1 + v.m2 * v.u2;
  const M = v.m1 + v.m2;
  const rel = v.u1 - v.u2;
  const v1 = (p - v.m2 * e * rel) / M;
  const v2 = (p + v.m1 * e * rel) / M;
  const ke = (a, b) => 0.5 * (v.m1 * a * a + v.m2 * b * b);
  return { p, v1, v2, J: v.m2 * (v2 - v.u2), k0: ke(v.u1, v.u2), k1: ke(v1, v2) };
}

lab('power', {
  title: 'A car at constant power',
  about: 'The engine force is P ÷ v, so it fades as the car speeds up. Top speed is where it only just matches the resistance.',
  controls: [
    ['P', 'Engine power', 10, 100, 5, 40, 'kW'],
    ['R', 'Resistance', 400, 2000, 100, 1000, 'N'],
    ['m', 'Mass', 600, 2000, 100, 1000, 'kg'],
    ['v', 'Speed now', 2, 60, 1, 15, 'm s⁻¹'],
    [
      's',
      'Slope (sin θ = 1 in ...)',
      [
        ['0', 'Level road'],
        ['20', '1 in 20'],
        ['10', '1 in 10'],
      ],
      '0',
    ],
  ],
  draw(g, v) {
    const c = car(v);
    const top = Math.max(60, c.top * 1.1);
    const ax = g.axes([48, 20, g.W - 14, g.H - 34], [0, Math.min(top, 160)], [0, 6000], { x: 'speed (m s⁻¹)', y: 'force (N)' });
    g.plot(ax, (x) => c.P / x, 'c1 thick', 1)
      .line(ax.l, ax.Y(c.against), ax.r, ax.Y(c.against), 'c2 thick')
      .text(ax.r - 4, ax.Y(c.against) - 8, v.s === '0' ? 'resistance' : 'resistance + weight down the slope', 'c2', 'end')
      .text(ax.X(c.P / 5200) + 10, ax.Y(5100), 'engine force = P ÷ v', 'c1', 'start');
    if (c.top < ax.x1)
      g.line(ax.X(c.top), ax.Y(c.against), ax.X(c.top), ax.b, 'c3 dash')
        .dot(ax.X(c.top), ax.Y(c.against), 5, 'c3')
        .text(ax.X(c.top), ax.b - 8, `top speed ${fx(c.top, 1)}`, 'c3');
    const y = Math.min(c.F, 6000);
    g.line(ax.X(v.v), ax.Y(y), ax.X(v.v), ax.Y(Math.min(c.against, 6000)), 'c4 thick').dot(ax.X(v.v), ax.Y(y), 6, 'ink');
  },
  now(v) {
    const c = car(v);
    return [
      ['Engine force', `${fx(c.F, 0)} N`],
      ['Forces against it', `${fx(c.against, 0)} N`],
      ['Acceleration', `${fx(c.a)} m s⁻²`],
      ['Top speed', `${fx(c.top, 1)} m s⁻¹`],
    ];
  },
  work(v) {
    const c = car(v);
    return [
      `$P=Fv$, so $F=\\dfrac{${v.P * 1000}}{${v.v}}=${tx(c.F, 1)}$ N`,
      v.s === '0'
        ? `$F-R=ma$: $${tx(c.F, 1)}-${v.R}=${v.m}a$, so $a=${tx(c.a, 3)}$ m s$^{-2}$`
        : `$F-R-mg\\sin\\theta=ma$: $${tx(c.F, 1)}-${v.R}-${tx(c.against - v.R, 1)}=${v.m}a$, so $a=${tx(c.a, 3)}$ m s$^{-2}$`,
      `Top speed, $a=0$: $\\dfrac{${v.P * 1000}}{v}=${tx(c.against, 1)}$, so $v=${tx(c.top, 1)}$ m s$^{-1}$`,
    ];
  },
  tries: [
    [
      'Double the power. What happens to the top speed on a level road with this constant resistance?',
      { P: 80, R: 1000, s: '0' },
      'It doubles, because $v=\\dfrac PR$. (If resistance grew with speed it would less than double.)',
    ],
    ['Go up a 1 in 10 slope. What changes in the equation?', { P: 40, R: 1000, s: '10' }, 'One more force acts against the car, $mg\\sin\\theta$. The engine force is still $\\dfrac Pv$.'],
  ],
});
function car(v) {
  const P = v.P * 1000;
  const F = P / v.v;
  const against = v.R + (v.s === '0' ? 0 : (v.m * G) / Number(v.s));
  return { P, F, against, a: (F - against) / v.m, top: P / against };
}

lab('swing', {
  title: 'Swing energy',
  about: 'Nothing is added and nothing is lost. The bar only changes colour.',
  controls: [
    ['a', 'Starting angle to the vertical', 5, 90, 1, 45, '°'],
    ['L', 'Rope length', 2, 15, 1, 8, 'm'],
    ['m', 'Mass', 10, 100, 5, 60, 'kg'],
  ],
  toggles: [
    ['h', 'Height triangle', true],
    ['F', 'Forces', true],
  ],
  time: (v) => swingPath(v).period,
  loop: true,
  draw(g, v, t) {
    const k = (g.H - 74) / v.L;
    const x0 = g.W / 2;
    const y0 = 22;
    const { a, w } = swingAt(v, t);
    const P = (q) => [x0 + v.L * k * Math.sin(q), y0 + v.L * k * Math.cos(q)];
    const A = rad(v.a);
    const [sx, sy] = P(-A);
    const low = y0 + v.L * k;
    g.line(x0 - 30, y0, x0 + 30, y0, 'mut thick')
      .line(x0, y0, x0, low, 'mut dash thin')
      .line(x0, y0, sx, sy, 'mut')
      .dot(sx, sy, 6, 'mut')
      .line(8, low, g.W - 8, low, 'mut dash thin')
      .text(10, low + 16, 'lowest point, E = 0 here', 'mut', 'start');
    g.poly(
      Array.from({ length: 41 }, (_, i) => P(-A + (2 * A * i) / 40)),
      'mut thin',
    );
    if (v.h) {
      g.line(sx, sy, x0, sy, 'c1 dash')
        .line(x0 + 1, y0, x0 + 1, sy, 'c1 thick')
        .line(x0 + 1, sy, x0 + 1, low, 'c2 thick')
        .text(x0 + 10, (y0 + sy) / 2 + 4, `L cos θ = ${fx(v.L * Math.cos(A))} m`, 'c1', 'start')
        .text(x0 + 10, (sy + low) / 2 + 4, `h = ${fx(v.L * (1 - Math.cos(A)))} m`, 'c2', 'start');
    }
    const [x, y] = P(a);
    const sp = v.L * w;
    const T = v.m * (G * Math.cos(a) + (sp * sp) / v.L);
    g.line(x0, y0, x, y, 'ink');
    if (v.F) {
      const q = 60 / (v.m * G * 2);
      g.arrow(x, y, 0, v.m * G * q, 'c3', 'mg').arrow(x, y, -Math.sin(a) * T * q, -Math.cos(a) * T * q, 'c1', 'T');
    }
    g.arrow(x, y, Math.cos(a) * sp * 6, -Math.sin(a) * sp * 6, 'c2', 'v').dot(x, y, 9);
  },
  now(v, t) {
    const { a, w } = swingAt(v, t);
    const sp = Math.abs(v.L * w);
    return [
      ['Angle to vertical', `${fx(Math.abs(deg(a)), 1)}°`],
      ['Height above lowest point', `${fx(v.L * (1 - Math.cos(a)))} m`],
      ['Speed', `${fx(sp)} m s⁻¹`],
      ['Tension', `${fx(v.m * (G * Math.cos(a) + (sp * sp) / v.L), 0)} N`],
    ];
  },
  bars(v, t) {
    const { a } = swingAt(v, t);
    const all = v.m * G * v.L * (1 - Math.cos(rad(v.a)));
    const p = Math.min(all, v.m * G * v.L * (1 - Math.cos(a)));
    return [
      ['Potential energy', p, 'c1', `${fx(p, 0)} J`],
      ['Kinetic energy', all - p, 'c2', `${fx(all - p, 0)} J`],
    ];
  },
  work(v) {
    const h = v.L * (1 - Math.cos(rad(v.a)));
    const s = Math.sqrt(2 * G * h);
    return [
      `Drop: $h=L-L\\cos\\theta=${v.L}-${v.L}\\cos${v.a}\\degree=${tx(h)}$ m`,
      `Energy, start = bottom: $mgh=\\tfrac12mv^2$, so $v^2=2(9.8)(${tx(h)})=${tx(2 * G * h)}$ and $v=${tx(s)}$ m s$^{-1}$`,
      `At the bottom, towards the centre: $T-mg=\\dfrac{mv^2}{L}$, so $T=${tx(v.m * G)}+\\dfrac{${v.m}\\times${tx(s * s)}}{${v.L}}=${tx(v.m * G + (v.m * s * s) / v.L, 0)}$ N`,
    ];
  },
  tries: [
    ['Make the person much heavier. Do they reach the bottom faster?', { m: 100 }, 'No. $m$ is on both sides of $mgh=\\tfrac12mv^2$ and cancels.'],
    [
      'The rope pulls the whole time. Why does the tension do no work?',
      { a: 60 },
      'It always points along the rope, at right angles to the way the person moves. A force at 90° to the motion does no work.',
    ],
    ['Start with the rope horizontal. How many times the weight is the tension at the bottom?', { a: 90 }, 'Three times: $v^2=2gL$, so $T=mg+2mg$. It does not depend on $L$.'],
  ],
});
const swingCache = new Map(); // one full swing worked out once for each angle and length
function swingPath(v) {
  const key = `${v.a}/${v.L}`;
  if (swingCache.has(key)) return swingCache.get(key);
  const f = (_t, [a, w]) => [w, (-G / v.L) * Math.sin(a)];
  let y = [-rad(v.a), 0];
  const dt = 0.01;
  const pts = [y];
  while (pts.length < 3000) {
    y = follow(f, y, dt, 2);
    pts.push(y);
    if (pts.length > 20 && y[1] < 0 && pts[pts.length - 2][1] >= 0) break;
  }
  const half = (pts.length - 1) * dt;
  const out = { pts, dt, half, period: half * 2 };
  if (swingCache.size > 60) swingCache.clear();
  swingCache.set(key, out);
  return out;
}
function swingAt(v, t) {
  const s = swingPath(v);
  let q = t % s.period;
  const back = q > s.half;
  if (back) q -= s.half;
  const i = Math.min(s.pts.length - 1, Math.round(q / s.dt));
  const [a, w] = s.pts[i];
  return back ? { a: -a, w: -w } : { a, w };
}

lab('beam', {
  title: 'Balance a beam',
  about: 'The support near the load carries more. When a reaction reaches zero, the beam is about to tip.',
  controls: [
    ['p', 'Left support, from the left end', 0, 4, 0.5, 1, 'm'],
    ['q', 'Right support, from the left end', 5, 10, 0.5, 8, 'm'],
    ['x', 'Where the load sits', 0, 10, 0.25, 4, 'm'],
    ['M', 'Mass of the load', 0, 80, 5, 30, 'kg'],
    ['m', 'Mass of the 10 m beam', 5, 50, 5, 20, 'kg'],
  ],
  draw(g, v) {
    const s = beam(v);
    const k = (g.W - 60) / 10;
    const X = (x) => 30 + x * k;
    const y = g.H * 0.52;
    const tip = s.A < -1e-9 ? 1 : s.B < -1e-9 ? -1 : 0;
    const piv = tip > 0 ? v.q : v.p;
    const a = tip * 0.07;
    const at = (x) => [X(x), y + (x - piv) * k * Math.tan(a)];
    g.poly([at(0), at(10)], 'ink bar');
    for (const s1 of [v.p, v.q])
      g.poly(
        [
          [X(s1), y + 6],
          [X(s1) - 13, y + 32],
          [X(s1) + 13, y + 32],
        ],
        'mut wash',
        true,
      );
    const [lx, ly] = at(v.x);
    if (v.M) g.rect(lx - 14, ly - 34, 28, 28, 'c2 wash', 3);
    const q = 70 / ((v.M + v.m) * G);
    g.arrow(lx, ly, 0, v.M * G * q, 'c2', v.M ? 'Mg' : '').arrow(...at(5), 0, v.m * G * q, 'c3', 'mg');
    if (tip <= 0) g.arrow(X(v.p) - 4, y - 4, 0, -Math.max(0, tip ? s.total : s.A) * q, 'c1', 'A');
    if (tip >= 0) g.arrow(X(v.q) + 4, y - 4, 0, -Math.max(0, tip ? s.total : s.B) * q, 'c1', 'B');
    g.text(12, 20, tip ? `It tips about the ${tip > 0 ? 'right' : 'left'} support` : 'It balances', tip ? 'c2 big' : 'c3 big', 'start');
    for (let i = 0; i <= 10; i += 2) g.text(X(i), g.H - 10, `${i}`, 'tick');
    g.text(g.W - 6, g.H - 24, 'metres', 'tick', 'end');
  },
  now(v) {
    const s = beam(v);
    const ok = s.A >= -1e-9 && s.B >= -1e-9;
    return [
      ['Reaction at the left support', ok ? `${fx(s.A, 0)} N` : s.A < 0 ? '0 N, lifting off' : `${fx(s.total, 0)} N`],
      ['Reaction at the right support', ok ? `${fx(s.B, 0)} N` : s.B < 0 ? '0 N, lifting off' : `${fx(s.total, 0)} N`],
      ['Total weight', `${fx(s.total, 0)} N`],
    ];
  },
  work(v) {
    const s = beam(v);
    const d = v.q - v.p;
    const one = [
      `Moments about the left support (clockwise = anticlockwise): $${tx(v.M * G, 1)}\\times${tx(v.x - v.p)}+${tx(v.m * G, 1)}\\times${tx(5 - v.p)}=B\\times${tx(d)}$`,
      `So $B=${tx(s.B, 1)}$ N`,
    ];
    return s.A < -1e-9 || s.B < -1e-9
      ? [...one, `One reaction comes out negative. A support cannot pull down, so it **cannot** balance: it tips.`]
      : [...one, `Up = down: $A+B=${tx(s.total, 1)}$, so $A=${tx(s.A, 1)}$ N`];
  },
  tries: [
    [
      'Put the supports at 2 m and 8 m and walk the load towards the right-hand end. When does it tip?',
      { p: 2, q: 8, x: 10, M: 30, m: 20 },
      'At exactly 10 m, the reaction at the left is zero: $30\\times2=20\\times3$. Any heavier and it tips.',
    ],
    ['With no load at all, are the two reactions equal?', { p: 1, q: 7, M: 0 }, "Only if the supports are the same distance from the **middle** of the beam. The beam's weight acts there."],
  ],
});
function beam(v) {
  const B = ((v.M * (v.x - v.p) + v.m * (5 - v.p)) * G) / (v.q - v.p);
  const total = (v.M + v.m) * G;
  return { B, A: total - B, total };
}

lab('lamina', {
  title: 'Cut a hole, hang it up',
  about: 'The centre of mass moves away from the hole, and always hangs straight below the pin.',
  controls: [
    ['w', 'Width', 6, 12, 1, 10, 'cm'],
    ['h', 'Height', 4, 10, 1, 6, 'cm'],
    ['r', 'Radius of the hole', 0, 2, 0.25, 1.5, 'cm'],
    ['x', 'Hole, from the left edge', 2, 10, 0.5, 7, 'cm'],
    ['y', 'Hole, from the bottom edge', 2, 8, 0.5, 4, 'cm'],
  ],
  toggles: [['hang', 'Hang it from the bottom left corner', false]],
  draw(g, v) {
    const c = lamina(v);
    const k = Math.min((g.W - 40) / (v.hang ? 14 : v.w + 2), (g.H - 40) / (v.hang ? 14 : v.h + 2));
    const ang = v.hang ? Math.PI / 2 + Math.atan2(c.y, c.x) : 0;
    const ox = v.hang ? g.W / 2 : (g.W - v.w * k) / 2;
    const oy = v.hang ? 24 : (g.H + v.h * k) / 2;
    const P = (x, y) => [ox + k * (x * Math.cos(ang) + y * Math.sin(ang)), oy - k * (-x * Math.sin(ang) + y * Math.cos(ang))];
    g.poly([P(0, 0), P(v.w, 0), P(v.w, v.h), P(0, v.h)], 'c1 wash', true);
    if (v.r) g.circle(...P(c.hx, c.hy), v.r * k, 'hole');
    g.dot(...P(v.w / 2, v.h / 2), 4, 'mut').dot(...P(c.x, c.y), 6, 'c2');
    const [gx, gy] = P(c.x, c.y);
    g.text(gx + 10, gy + 4, 'G', 'c2 big', 'start');
    if (v.hang) {
      g.line(ox, oy, ox, g.H - 8, 'c2 dash').dot(ox, oy, 5, 'ink');
      const [bx, by] = P(v.w, 0);
      g.line(ox, oy, bx, by, 'c3 thick').angle(ox, oy, 46, deg(Math.atan2(oy - by, bx - ox)), -90, 'c3', `${fx(deg(Math.atan2(c.y, c.x)), 1)}°`);
    } else {
      const [zx, zy] = P(0, 0);
      g.line(zx, gy, gx, gy, 'c2 dash thin')
        .line(gx, gy, gx, zy, 'c2 dash thin')
        .text((zx + gx) / 2, gy - 6, `x̄ = ${fx(c.x)}`, 'c2')
        .text(gx + 8, (gy + zy) / 2 + 12, `ȳ = ${fx(c.y)}`, 'c2', 'start');
    }
  },
  now(v) {
    const c = lamina(v);
    return [
      ['x̄, from the left edge', `${fx(c.x)} cm`],
      ['ȳ, from the bottom', `${fx(c.y)} cm`],
      ['Bottom edge to the vertical, when hung', `${fx(deg(Math.atan2(c.y, c.x)), 1)}°`],
    ];
  },
  work(v) {
    const c = lamina(v);
    return [
      `Areas stand in for masses. Whole rectangle: $${v.w}\\times${v.h}=${v.w * v.h}$ at $(${tx(v.w / 2)},\\,${tx(v.h / 2)})$. Hole: $\\pi(${tx(v.r)})^2=${tx(c.a)}$ at $(${tx(c.hx)},\\,${tx(c.hy)})$`,
      `$(${v.w * v.h}-${tx(c.a)})\\,\\bar x=${v.w * v.h}\\times${tx(v.w / 2)}-${tx(c.a)}\\times${tx(c.hx)}$, so $\\bar x=${tx(c.x)}$`,
      `$(${v.w * v.h}-${tx(c.a)})\\,\\bar y=${v.w * v.h}\\times${tx(v.h / 2)}-${tx(c.a)}\\times${tx(c.hy)}$, so $\\bar y=${tx(c.y)}$`,
      `Hung from the bottom left corner, the line to $G$ is vertical, so the bottom edge is at $\\tan^{-1}\\dfrac{${tx(c.y)}}{${tx(c.x)}}=${tx(deg(Math.atan2(c.y, c.x)), 1)}\\degree$ to it`,
    ];
  },
  tries: [
    [
      'Move the hole to the right. Which way does G go?',
      { x: 8, y: 3, r: 2, hang: false },
      'Left. Taking mass away on the right leaves more on the left. That is why the hole is **subtracted**.',
    ],
    ['Hang it up. What must be directly below the pin?', { x: 8, y: 4, r: 2, hang: true }, 'The centre of mass, always. Draw that line first and the angle is easy to see.'],
  ],
});
function lamina(v) {
  const hx = clamp(v.x, v.r + 0.3, v.w - v.r - 0.3);
  const hy = clamp(v.y, v.r + 0.3, v.h - v.r - 0.3);
  const a = Math.PI * v.r * v.r;
  const A = v.w * v.h;
  return { hx, hy, a, x: ((A * v.w) / 2 - a * hx) / (A - a), y: ((A * v.h) / 2 - a * hy) / (A - a) };
}

lab('stringshm', {
  title: 'Mass on an elastic string',
  about: 'Pull it down further than the string is stretched and the string goes slack. While it is slack the motion is not SHM.',
  controls: [
    ['l', 'Natural length', 0.5, 2, 0.1, 1, 'm'],
    ['lam', 'Modulus of elasticity λ', 20, 200, 10, 80, 'N'],
    ['m', 'Mass', 0.5, 4, 0.5, 2, 'kg'],
    ['A', 'Pulled down below equilibrium', 0.02, 0.6, 0.02, 0.16, 'm'],
    [
      'kind',
      'What it hangs on',
      [
        ['string', 'Elastic string'],
        ['spring', 'Spring'],
      ],
      'string',
    ],
  ],
  time: (v) => elastic(v).T * 2,
  loop: true,
  speed: 0.6,
  draw(g, v, t) {
    const s = elastic(v);
    const x = s.at(t);
    const low = v.l + s.e + v.A;
    const k = (g.H - 60) / Math.max(low * 1.05, 1.2);
    const y0 = 22;
    const cx = g.W * 0.2;
    const Y = (d) => y0 + d * k;
    const d = v.l + s.e + x;
    g.line(cx - 40, y0, cx + 40, y0, 'mut thick');
    const slack = v.kind === 'string' && d < v.l;
    if (v.kind === 'spring') g.spring(cx, y0, cx, Y(d));
    else if (slack) g.add(`<path d="M${p1(cx)} ${y0}q26 ${p1(d * k * 0.5)} 0 ${p1(d * k)}" class="c4"/>`);
    else g.line(cx, y0, cx, Y(d), 'ink');
    for (const [q, name, cls] of [
      [v.l, 'natural length', 'c4'],
      [v.l + s.e, 'equilibrium', 'c3'],
    ])
      g.line(cx - 40, Y(q), g.W - 10, Y(q), `${cls} dash thin`).text(g.W - 10, Y(q) + (name[0] === 'n' ? -6 : 15), name, cls, 'end');
    g.dot(cx, Y(d) + 9, 10);
    const T = Math.max(0, (v.lam * (d - v.l)) / v.l);
    const real = v.kind === 'spring' ? (v.lam * (d - v.l)) / v.l : T;
    const q = 34 / (v.m * G);
    g.arrow(cx, Y(d) + 9, 0, v.m * G * q, 'c2', 'mg').arrow(cx + 1, Y(d), 0, -clamp(real * q, -80, 80), 'c1', Math.abs(real) > 0.5 ? 'T' : '');
    const x0 = cx + 60;
    const w = g.W - x0 - 12;
    g.poly(
      Array.from({ length: 121 }, (_, i) => {
        const tt = (s.T * 2 * i) / 120;
        return [x0 + (w * i) / 120, Y(v.l + s.e + s.at(tt))];
      }),
      'c1',
    );
    g.dot(x0 + (w * Math.min(t, 2 * s.T)) / (2 * s.T), Y(d), 5, 'c1');
    if (s.slack) g.text(x0, g.H - 8, 'the string goes slack, so this is not SHM', 'c4', 'start');
  },
  now(v, t) {
    const s = elastic(v);
    const x = s.at(t);
    return [
      ['Extension at equilibrium, e', `${fx(s.e, 3)} m`],
      ['Below equilibrium now', `${fx(x, 3)} m`],
      ['ω', `${fx(s.w)} rad s⁻¹`],
      [s.slack ? 'Time for one full bounce' : 'Period', `${fx(s.T)} s`],
    ];
  },
  work(v) {
    const s = elastic(v);
    return [
      `Equilibrium: $\\dfrac{\\lambda e}{l}=mg$, so $e=\\dfrac{${v.m}\\times9.8\\times${tx(v.l)}}{${v.lam}}=${tx(s.e, 3)}$ m`,
      `At $x$ below equilibrium: $m\\ddot x=mg-\\dfrac{\\lambda(e+x)}{l}=-\\dfrac{\\lambda x}{l}$, because $mg$ cancels $\\dfrac{\\lambda e}{l}$`,
      `So $\\ddot x=-\\omega^2x$ with $\\omega^2=\\dfrac{\\lambda}{ml}=\\dfrac{${v.lam}}{${v.m}\\times${tx(v.l)}}=${tx(s.w * s.w)}$. **That is SHM.**`,
      s.slack
        ? `But the pull, ${tx(v.A)} m, is more than $e=${tx(s.e, 3)}$ m. The string goes slack near the top and only gravity acts there`
        : `$${v.kind === 'string' ? `${tx(v.A)}\\le e` : 'T'}$${v.kind === 'string' ? ' so the string stays tight and' : ' can also push, so'} the motion is SHM all the way: $T=\\dfrac{2\\pi}{\\omega}=${tx(s.T)}$ s`,
    ];
  },
  tries: [
    [
      'Pull it down 0.4 m. What does the curve do at the top?',
      { A: 0.4, kind: 'string', l: 1, lam: 80, m: 2 },
      'The top becomes a parabola: free fall under gravity. The string cannot push, so $\\ddot x=-\\omega^2x$ stops being true.',
    ],
    ['Same pull, but a spring instead of a string.', { A: 0.4, kind: 'spring', l: 1, lam: 80, m: 2 }, 'A spring pushes when it is squashed, so it is SHM the whole way.'],
    ['Pull it further, but keep the string tight. Does the period change?', { A: 0.24, kind: 'string', l: 1, lam: 80, m: 2 }, 'No. $T=\\dfrac{2\\pi}{\\omega}$ has no amplitude in it.'],
  ],
});
function elastic(v) {
  const e = (v.m * G * v.l) / v.lam;
  const w = Math.sqrt(v.lam / (v.m * v.l));
  const slack = v.kind === 'string' && v.A > e + 1e-9;
  if (!slack) return { e, w, slack, T: (2 * Math.PI) / w, at: (t) => v.A * Math.cos(w * t) };
  const t1 = Math.acos(-e / v.A) / w;
  const up = w * Math.sqrt(v.A * v.A - e * e);
  const t2 = (2 * up) / G;
  const T = 2 * t1 + t2;
  return {
    e,
    w,
    slack,
    T,
    at(t) {
      const q = t % T;
      if (q < t1) return v.A * Math.cos(w * q);
      if (q < t1 + t2) {
        const s = q - t1;
        return -e - up * s + (G / 2) * s * s;
      }
      return v.A * Math.cos(w * (T - q));
    },
  };
}

lab('motion', {
  title: 'Three graphs of one journey',
  about: 'The slope of the top graph is the height of the middle one. The slope of the middle one is the height of the bottom one.',
  controls: [
    [
      'k',
      'Velocity',
      [
        ['0', 'v = t² − 6t + 5  (turns round twice)'],
        ['1', 'v = 2 + 1.5t  (constant acceleration)'],
        ['2', 'v = 8e^(−0.5t)  (slowing down)'],
      ],
      '0',
    ],
    ['t', 'Time', 0, 6, 0.05, 2, 's'],
  ],
  toggles: [
    ['area', 'Shade the area under v', true],
    ['tan', 'Show the slopes', true],
  ],
  draw(g, v) {
    const f = JOURNEYS[v.k];
    const h3 = (g.H - 20) / 3;
    const box = (i) => [52, 10 + i * h3, g.W - 12, (i + 1) * h3 - 8];
    const T = v.t;
    const rows = [
      [f.s, f.S, 's (m)', 'c1'],
      [f.v, f.V, 'v (m s⁻¹)', 'c2'],
      [f.a, f.A, 'a (m s⁻²)', 'c3'],
    ];
    rows.forEach(([fn, r, name, cls], i) => {
      const ax = g.axes(box(i), [0, 6], r, { y: name, ticks: true });
      if (i === 1 && v.area) g.area(ax, (x) => Math.max(0, fn(x)), 0, T, 'c3 wash').area(ax, (x) => Math.min(0, fn(x)), 0, T, 'c4 wash');
      g.plot(ax, fn, `${cls} thick`);
      if (v.tan && i < 2) {
        const m = rows[i + 1][0](T);
        const d = Math.min(0.9, (0.25 * (r[1] - r[0])) / Math.max(0.01, Math.abs(m)));
        g.line(ax.X(T - d), ax.Y(fn(T) - m * d), ax.X(T + d), ax.Y(fn(T) + m * d), 'ink');
      }
      g.dot(ax.X(T), ax.Y(fn(T)), 5, cls).line(ax.X(T), ax.top, ax.X(T), ax.b, 'mut dash thin');
    });
  },
  now(v) {
    const f = JOURNEYS[v.k];
    const n = 400;
    let dist = 0;
    for (let i = 0; i < n; i++) dist += (Math.abs(f.v(((i + 0.5) * v.t) / n)) * v.t) / n;
    return [
      ['Displacement s', `${fx(f.s(v.t))} m`],
      ['Distance travelled', `${fx(dist)} m`],
      ['Velocity v', `${fx(f.v(v.t))} m s⁻¹`],
      ['Acceleration a', `${fx(f.a(v.t))} m s⁻²`],
    ];
  },
  work(v) {
    const f = JOURNEYS[v.k];
    return [
      `$v=${f.tex[1]}$`,
      `Differentiate for the slope: $a=\\dfrac{dv}{dt}=${f.tex[2]}$, so at $t=${tx(v.t)}$, $a=${tx(f.a(v.t))}$`,
      `Integrate for the area: $s=\\displaystyle\\int v\\,dt=${f.tex[0]}$ (starting from $s=0$), so $s=${tx(f.s(v.t))}$`,
    ];
  },
  tries: [
    [
      'With the first one, slide to t = 5. Why is the distance bigger than the displacement?',
      { k: '0', t: 5 },
      'Between 1 s and 5 s the velocity is negative, so it comes back. Displacement takes that part away. Distance adds it.',
    ],
    ['Where is s at its highest between 0 and 5?', { k: '0', t: 1 }, 'Where $v=0$, at $t=1$. A flat top on the first graph means a zero on the second.'],
    ['Can you use $v=u+at$ for the third one?', { k: '2', t: 2 }, 'No. Its acceleration graph is not a flat line. The equations of motion only work when $a$ is constant.'],
  ],
});
const JOURNEYS = [
  { s: (t) => t ** 3 / 3 - 3 * t * t + 5 * t, v: (t) => t * t - 6 * t + 5, a: (t) => 2 * t - 6, S: [-10, 4], V: [-5, 6], A: [-7, 7], tex: ['\\tfrac13t^3-3t^2+5t', 't^2-6t+5', '2t-6'] },
  { s: (t) => 2 * t + 0.75 * t * t, v: (t) => 2 + 1.5 * t, a: () => 1.5, S: [0, 40], V: [0, 12], A: [0, 3], tex: ['2t+\\tfrac12(1.5)t^2', '2+1.5t', '1.5'] },
  {
    s: (t) => 16 * (1 - Math.exp(-t / 2)),
    v: (t) => 8 * Math.exp(-t / 2),
    a: (t) => -4 * Math.exp(-t / 2),
    S: [0, 17],
    V: [0, 9],
    A: [-5, 1],
    tex: ['16\\left(1-e^{-0.5t}\\right)', '8e^{-0.5t}', '-4e^{-0.5t}'],
  },
];

lab('river', {
  title: 'Cross the river',
  about: 'The boat points one way and moves another. The current is added to what the boat does.',
  controls: [
    ['b', 'Speed of the boat in still water', 1, 8, 0.5, 5, 'm s⁻¹'],
    ['c', 'Speed of the current', 0, 6, 0.5, 3, 'm s⁻¹'],
    ['a', 'Aim upstream by', -30, 80, 1, 0, '°'],
    ['w', 'Width of the river', 40, 200, 10, 100, 'm'],
  ],
  time: (v) => riverRun(v).T,
  speed: 6,
  draw(g, v, t) {
    const s = riverRun(v);
    const top = 34;
    const bot = g.H - 34;
    const k = Math.min((bot - top) / v.w, (g.W * 0.8) / Math.max(1, Math.abs(s.drift)));
    const y0 = bot;
    const yT = bot - v.w * k;
    const x0 = s.drift >= 0 ? g.W * 0.18 : g.W * 0.8;
    g.rect(0, yT, g.W, y0 - yT, 'c1 pale')
      .line(0, y0, g.W, y0, 'c3 thick')
      .line(0, yT, g.W, yT, 'c3 thick');
    for (let i = 1; i < 4; i++) g.arrow(g.W * 0.72, yT + ((y0 - yT) * i) / 4, v.c * 7, 0, 'c1 faint');
    g.line(x0, y0, x0, yT, 'mut dash').line(x0, y0, x0 + s.drift * k, yT, 'c2 dash');
    const q = Math.min(t, s.T);
    const x = x0 + s.vx * q * k;
    const y = y0 - s.vy * q * k;
    const z = 12;
    const a = rad(v.a);
    g.arrow(x, y, -v.b * Math.sin(a) * z, -v.b * Math.cos(a) * z, 'ink', 'boat')
      .arrow(x - v.b * Math.sin(a) * z, y - v.b * Math.cos(a) * z, v.c * z, 0, 'c1', '')
      .arrow(x, y, s.vx * z, -s.vy * z, 'c2', 'really goes')
      .dot(x, y, 7, 'ink');
    g.text(x0 + (s.drift * k) / 2, yT - 9, Math.abs(s.drift) < 0.6 ? 'straight across' : `${fx(Math.abs(s.drift), 0)} m ${s.drift > 0 ? 'downstream' : 'upstream'}`, 'c2');
  },
  now(v) {
    const s = riverRun(v);
    return [
      ['Time to cross', `${fx(s.T, 1)} s`],
      ['Speed over the ground', `${fx(Math.hypot(s.vx, s.vy))} m s⁻¹`],
      ['Speed straight across', `${fx(s.vy)} m s⁻¹`],
      ['Lands downstream by', `${fx(s.drift, 1)} m`],
    ];
  },
  work(v) {
    const s = riverRun(v);
    return [
      `Across: $${tx(v.b)}\\cos${v.a}\\degree=${tx(s.vy)}$ m s$^{-1}$, so time $=\\dfrac{${v.w}}{${tx(s.vy)}}=${tx(s.T, 1)}$ s`,
      `Along: $${tx(v.c)}-${tx(v.b)}\\sin${v.a}\\degree=${tx(s.vx)}$ m s$^{-1}$, so drift $=${tx(s.vx)}\\times${tx(s.T, 1)}=${tx(s.drift, 1)}$ m`,
      v.c <= v.b
        ? `To land straight opposite: $${tx(v.b)}\\sin\\theta=${tx(v.c)}$, so $\\theta=${tx(deg(Math.asin(v.c / v.b)), 1)}\\degree$ upstream`
        : 'The current is faster than the boat, so it can never land straight opposite',
    ];
  },
  tries: [
    [
      'Which way should you point to cross in the shortest time?',
      { b: 5, c: 3, a: 0 },
      'Straight across. Only the across part of your speed gets you over, and that is biggest at 0°. You will drift, but time does not care.',
    ],
    ['Which angle takes you to the point straight opposite?', { b: 5, c: 3, a: 37 }, 'About 37° upstream, where $5\\sin\\theta=3$. It takes longer than pointing straight across.'],
    ['Make the current faster than the boat.', { b: 3, c: 5, a: 60 }, 'It cannot be beaten: even with all your speed upstream you still go downstream.'],
  ],
});
function riverRun(v) {
  const vy = v.b * Math.cos(rad(v.a));
  const vx = v.c - v.b * Math.sin(rad(v.a));
  const T = v.w / vy;
  return { vx, vy, T, drift: vx * T };
}

lab('approach', {
  title: 'How close do they get?',
  about: 'The left picture is the map. The right one is what you would see standing on A: B moves in a straight line past you.',
  controls: [
    ['x', 'B starts this far east of A', -10, 10, 1, 8, 'km'],
    ['y', 'B starts this far north of A', -10, 10, 1, 2, 'km'],
    ['va', 'A goes north at', 0, 20, 1, 12, 'km h⁻¹'],
    ['vb', 'B goes west at', 0, 20, 1, 10, 'km h⁻¹'],
  ],
  time: (v) => Math.max(0.5, Math.min(3, near(v).t * 2)),
  speed: 0.2,
  draw(g, v, t) {
    const n = near(v);
    const wide = g.W > 480;
    const w = wide ? g.W / 2 : g.W;
    const k = Math.min(w, g.H) / 24;
    const cx = w / 2;
    const cy = g.H / 2 + (wide ? 0 : 0);
    const A = [0, v.va * t];
    const B = [v.x - v.vb * t, v.y];
    const M = (p, ox = cx) => [ox + p[0] * k, cy - (p[1] - (ox === cx ? 5 : 0)) * k];
    g.text(cx, 18, 'On the map', 'mut')
      .poly([M([0, 0]), M(A)], 'c1 dash')
      .poly([M([v.x, v.y]), M(B)], 'c2 dash')
      .line(...M(A), ...M(B), 'c3')
      .dot(...M(A), 7, 'c1')
      .dot(...M(B), 7, 'c2')
      .text(M(A)[0] - 12, M(A)[1] + 4, 'A', 'c1', 'end')
      .text(M(B)[0] + 12, M(B)[1] + 4, 'B', 'c2', 'start');
    if (wide) {
      const ox = w * 1.5;
      g.line(w, 10, w, g.H - 10, 'grid').text(ox, 18, 'Seen from A', 'mut');
      const R = (s) => [v.x - v.vb * s, v.y - v.va * s];
      g.poly(
        [M(R(-0.2), ox), M(R(3), ox)].map(([x, y]) => [x, y]),
        'c2 dash thin',
      );
      g.line(...M([0, 0], ox), ...M(R(n.t), ox), 'c4 thick')
        .line(...M([0, 0], ox), ...M(R(t), ox), 'c3')
        .dot(...M([0, 0], ox), 7, 'c1')
        .dot(...M(R(t), ox), 7, 'c2');
    }
  },
  now(v, t) {
    const n = near(v);
    return [
      ['Time gone', `${fx(t * 60, 0)} min`],
      ['Distance apart', `${fx(Math.hypot(v.x - v.vb * t, v.y - v.va * t))} km`],
      ['Closest they get', `${fx(n.d)} km`],
      ['When', n.t > 0 ? `${fx(n.t * 60, 1)} min` : 'at the start'],
    ];
  },
  work(v) {
    const n = near(v);
    const V = v.va ** 2 + v.vb ** 2;
    return [
      `Position of B seen from A: $\\mathbf r=(${v.x}-${v.vb}t)\\,\\mathbf i+(${v.y}-${v.va}t)\\,\\mathbf j$`,
      `Velocity of B seen from A: $\\mathbf v=-${v.vb}\\,\\mathbf i-${v.va}\\,\\mathbf j$`,
      V
        ? `Closest when $\\mathbf r\\cdot\\mathbf v=0$: $-${v.vb}(${v.x}-${v.vb}t)-${v.va}(${v.y}-${v.va}t)=0$, so $t=${tx((v.x * v.vb + v.y * v.va) / V, 3)}$ h`
        : 'Neither moves, so the distance never changes',
      n.t > 0 || !V ? `Then $|\\mathbf r|=${tx(n.d)}$ km` : 'That time is not after the start, so they are closest at the start and then move apart',
    ];
  },
  tries: [
    [
      'Make them collide.',
      { x: 10, y: 10, va: 10, vb: 10 },
      'They collide when the path seen from A goes straight through A. Then the relative velocity points along the line joining them.',
    ],
    [
      'When they are closest, what is the angle between the line joining them and the path seen from A?',
      { x: 8, y: 2, va: 12, vb: 10 },
      '90°. That is what $\\mathbf r\\cdot\\mathbf v=0$ says.',
    ],
  ],
});
function near(v) {
  const V = v.va ** 2 + v.vb ** 2;
  const t = V ? Math.max(0, (v.x * v.vb + v.y * v.va) / V) : 0;
  return { t, d: Math.hypot(v.x - v.vb * t, v.y - v.va * t) };
}

lab('loop', {
  title: 'Round a vertical circle',
  about: 'Lower the speed until the string goes slack. It happens while the ball is still moving.',
  controls: [
    ['u', 'Speed at the bottom', 1, 14, 0.1, 8, 'm s⁻¹'],
    ['r', 'Length of the string', 0.5, 2, 0.1, 1, 'm'],
    ['m', 'Mass', 0.1, 2, 0.1, 0.5, 'kg'],
    [
      'kind',
      'Held by',
      [
        ['string', 'A string'],
        ['rod', 'A light rod'],
      ],
      'string',
    ],
  ],
  toggles: [['F', 'Forces', true]],
  time: (v) => loopRun(v).T,
  speed: 0.5,
  loop: true,
  draw(g, v, t) {
    const s = loopRun(v);
    const R = Math.min(g.W, g.H) * 0.31;
    const cx = g.W / 2;
    const cy = g.H * 0.5;
    const k = R / v.r;
    const P = s.at(t);
    const [x, y] = [cx + P.x * k, cy - P.y * k];
    g.circle(cx, cy, R, 'mut thin dash').dot(cx, cy, 4, 'mut');
    g.poly(
      s.pts.map((p) => [cx + p.x * k, cy - p.y * k]),
      'c1 dash',
    );
    if (P.tight) g.line(cx, cy, x, y, v.kind === 'rod' ? 'ink thick' : 'ink');
    else g.add(`<path d="M${p1(cx)} ${p1(cy)}Q${p1((cx + x) / 2)} ${p1((cy + y) / 2 + 26)} ${p1(x)} ${p1(y)}" class="c4"/>`);
    if (v.F) {
      const q = 34 / (v.m * G);
      g.arrow(x, y, 0, v.m * G * q, 'c3', 'mg');
      if (P.tight) {
        const d = clamp(P.N * q, -90, 90);
        g.arrow(x, y, ((cx - x) / R) * d, ((cy - y) / R) * d, 'c1', Math.abs(d) > 12 ? (P.N < 0 ? 'push' : 'T') : '');
      }
    }
    g.dot(x, y, 8);
    if (s.slack) {
      const z = [cx + s.slack.x * k, cy - s.slack.y * k];
      g.dot(...z, 4, 'c4').text(z[0] + (s.slack.x < 0 ? -10 : 10), z[1] - 8, 'T = 0', 'c4', s.slack.x < 0 ? 'end' : 'start');
    }
    g.text(12, 20, s.words, s.full ? 'c3 big' : 'c2 big', 'start');
  },
  now(v, t) {
    const P = loopRun(v).at(t);
    return [
      ['Angle from the bottom', P.tight ? `${fx(deg(P.a), 0)}°` : 'off the circle'],
      ['Speed', `${fx(P.v)} m s⁻¹`],
      [v.kind === 'rod' ? 'Force in the rod' : 'Tension', P.tight ? `${fx(P.N, 1)} N` : '0 N, slack'],
      ['Needed to get round', `u ≥ ${fx(Math.sqrt((v.kind === 'rod' ? 4 : 5) * G * v.r))} m s⁻¹`],
    ];
  },
  work(v) {
    const s = loopRun(v);
    const c = (2 * G * v.r - v.u ** 2) / (3 * G * v.r);
    return [
      `Energy, bottom to angle $\\theta$: $\\tfrac12mu^2=\\tfrac12mv^2+mgr(1-\\cos\\theta)$, so $v^2=${tx(v.u ** 2)}-${tx(2 * G * v.r)}(1-\\cos\\theta)$`,
      `Towards the centre: $T-mg\\cos\\theta=\\dfrac{mv^2}{r}$`,
      `At the top: $v^2=${tx(v.u ** 2 - 4 * G * v.r)}$ and it needs ${v.kind === 'rod' ? '$v^2\\ge0$' : `$v^2\\ge gr=${tx(G * v.r)}$`}. ${s.full ? '**It gets round.**' : '**It does not get round.**'}`,
      s.slack
        ? `Slack when $T=0$: $\\cos\\theta=\\dfrac{2gr-u^2}{3gr}=${tx(c, 3)}$, so $\\theta=${tx(deg(Math.acos(c)), 1)}\\degree$ from the bottom, with $v=${tx(Math.sqrt(Math.max(0, s.slack.v2)))}$ m s$^{-1}$, not 0`
        : s.full
          ? `Least possible speed at the bottom: $u=\\sqrt{${v.kind === 'rod' ? 4 : 5}gr}=${tx(Math.sqrt((v.kind === 'rod' ? 4 : 5) * G * v.r))}$ m s$^{-1}$`
          : 'It stops and swings back before anything goes slack',
    ];
  },
  tries: [
    [
      'With a 1 m string, 7 m s⁻¹ just makes it. Try 6.5. Does it fall straight down?',
      { u: 6.5, r: 1, kind: 'string' },
      'No. When the string goes slack it is still moving, so it flies off as a **projectile**, along the tangent.',
    ],
    [
      'Swap the string for a rod at 6.5 m s⁻¹.',
      { u: 6.5, r: 1, kind: 'rod' },
      'It gets round. A rod can push outwards, so the ball may crawl over the top. It only needs $u=\\sqrt{4gr}=6.26$.',
    ],
    ['Try 4 m s⁻¹ with the string.', { u: 4, r: 1, kind: 'string' }, 'It never gets past the level of the centre, so it just swings. The string is tight all the time.'],
  ],
});
const loopCache = new Map();
function loopRun(v) {
  const key = `${v.u}/${v.r}/${v.m}/${v.kind}`;
  if (loopCache.has(key)) return loopCache.get(key);
  const { r, u, m } = v;
  const rod = v.kind === 'rod';
  const pts = [];
  let slack = null;
  const dt = 0.004;
  let a = 0;
  let w = u / r;
  let free = null;
  let turned = false;
  const full = u * u >= (rod ? 4 : 5) * G * r - 1e-9;
  const v2 = (q) => u * u - 2 * G * r * (1 - Math.cos(q));
  for (let i = 0; i < 2600; i++) {
    if (!free) {
      const s = Math.max(0, v2(a));
      const N = m * (G * Math.cos(a) + s / r);
      if (!rod && N < -1e-6) {
        slack = { x: r * Math.sin(a), y: -r * Math.cos(a), v2: s };
        const sp = Math.sqrt(s) * Math.sign(w);
        free = { x: slack.x, y: slack.y, vx: sp * Math.cos(a), vy: sp * Math.sin(a) };
      } else pts.push({ x: r * Math.sin(a), y: -r * Math.cos(a), a: Math.abs(a), v: Math.sqrt(s), N, tight: true });
      [a, w] = follow((_t, [q, z]) => [z, (-G / r) * Math.sin(q)], [a, w], dt, 1);
      if (full && a >= 2 * Math.PI) break;
      if (w < 0) turned = true;
      if (!full && turned && a <= 0) break;
    } else {
      free.x += free.vx * dt;
      free.y += free.vy * dt - (G / 2) * dt * dt;
      free.vy -= G * dt;
      if (free.x ** 2 + free.y ** 2 >= r * r && pts[pts.length - 1].tight === false) break;
      pts.push({ x: free.x, y: free.y, v: Math.hypot(free.vx, free.vy), tight: false, a: 0, N: 0 });
    }
  }
  const T = Math.max(0.2, (pts.length - 1) * dt);
  const out = {
    pts,
    full,
    slack,
    T,
    words: full ? 'Complete circles' : slack ? 'The string goes slack' : 'It swings back',
    at: (t) => pts[clamp(Math.round((t % (T + 1e-9)) / dt), 0, pts.length - 1)],
  };
  if (loopCache.size > 40) loopCache.clear();
  loopCache.set(key, out);
  return out;
}

lab('conical', {
  title: 'Conical pendulum',
  about: 'The upright part of the tension carries the weight. The sideways part is the centripetal force. There is no extra force.',
  controls: [
    ['w', 'Angular velocity ω', 0.5, 9, 0.1, 4, 'rad s⁻¹'],
    ['L', 'Length of the string', 0.5, 2.5, 0.1, 1.2, 'm'],
    ['m', 'Mass', 0.1, 3, 0.1, 0.5, 'kg'],
  ],
  toggles: [['parts', 'Split the tension', true]],
  time: (v) => (2 * Math.PI) / v.w,
  loop: true,
  speed: 0.6,
  draw(g, v, t) {
    const s = cone(v);
    const k = (g.H - 80) / Math.max(v.L, 1);
    const cx = g.W / 2;
    const y0 = 24;
    const q = v.w * t;
    const rr = v.L * Math.sin(s.a) * k;
    const y1 = y0 + v.L * Math.cos(s.a) * k;
    const x = cx + rr * Math.cos(q);
    const y = y1 + rr * 0.22 * Math.sin(q);
    g.line(cx - 26, y0, cx + 26, y0, 'mut thick')
      .line(cx, y0, cx, y1, 'mut dash')
      .ellipse(cx, y1, rr, rr * 0.22, 'mut dash')
      .line(cx, y0, x, y, 'ink')
      .line(cx, y1, x, y, 'c4 dash thin');
    if (s.a > 0) g.text(cx - 34, y0 + 18, `θ = ${fx(deg(s.a), 0)}°`, 'mut word', 'end');
    const z = 46 / (v.m * G);
    const lim = Math.min(1, 150 / (s.T * z));
    const [ux, uy] = [cx - x, y0 - y];
    const n = Math.hypot(ux, uy) || 1;
    if (v.parts) g.arrow(x, y, 0, -v.m * G * z, 'c1 faint', 'T cos θ').arrow(x, y, (ux / n) * s.T * z * lim, 0, 'c4', 'T sin θ');
    g.arrow(x, y, (ux / n) * s.T * z * lim, (uy / n) * s.T * z * lim, 'c1', '')
      .arrow(x, y, 0, v.m * G * z, 'c3', 'mg')
      .dot(x, y, 9);
  },
  now(v) {
    const s = cone(v);
    return [
      ['Angle to the vertical', `${fx(deg(s.a), 1)}°`],
      ['Radius', `${fx(v.L * Math.sin(s.a))} m`],
      ['Tension', `${fx(s.T, 1)} N`],
      ['Time for one turn', `${fx((2 * Math.PI) / v.w)} s`],
    ];
  },
  work(v) {
    const s = cone(v);
    return s.a
      ? [
          `Up and down (no acceleration): $T\\cos\\theta=mg$`,
          `Towards the centre: $T\\sin\\theta=mr\\omega^2$ and $r=L\\sin\\theta$, so $T=mL\\omega^2=${tx(s.T)}$ N`,
          `Put it in the first line: $\\cos\\theta=\\dfrac{g}{L\\omega^2}=\\dfrac{9.8}{${tx(v.L)}\\times${tx(v.w ** 2)}}=${tx(Math.cos(s.a), 3)}$, so $\\theta=${tx(deg(s.a), 1)}\\degree$`,
        ]
      : [`$\\cos\\theta=\\dfrac{g}{L\\omega^2}=${tx(G / (v.L * v.w ** 2))}$, which is more than 1. That is impossible, so at this speed it just hangs straight down`];
  },
  tries: [
    ['Make the mass six times bigger. What happens to the angle?', { m: 3, w: 4, L: 1.2 }, 'Nothing. $\\cos\\theta=\\dfrac{g}{L\\omega^2}$ has no $m$ in it. Only the tension changes.'],
    [
      'Slow it down. What happens to the angle, and why?',
      { w: 3, L: 1.2 },
      'It falls. A smaller centripetal force is needed, so the sideways part of $T$ is smaller, while the upright part must still equal $mg$. SQA asked exactly this in Physics in 2024.',
    ],
    ['Can the string ever be horizontal?', { w: 9, L: 2.5 }, 'Never. Then nothing would hold up the weight.'],
  ],
});
function cone(v) {
  const c = G / (v.L * v.w ** 2);
  return c >= 1 ? { a: 0, T: v.m * G } : { a: Math.acos(c), T: v.m * v.L * v.w ** 2 };
}

lab('bank', {
  title: 'Car on a banked bend',
  about: 'Friction swaps direction. Slow: it stops the car sliding down. Fast: it stops the car sliding up.',
  controls: [
    ['v', 'Speed', 1, 50, 1, 20, 'm s⁻¹'],
    ['a', 'Angle of the bank', 0, 45, 1, 20, '°'],
    ['r', 'Radius of the bend', 20, 200, 5, 80, 'm'],
    ['mu', 'Coefficient of friction μ', 0, 1, 0.05, 0.3, ''],
  ],
  draw(g, v) {
    const s = bank(v);
    const a = rad(v.a);
    const [cs, sn] = [Math.cos(a), Math.sin(a)];
    const L = Math.min(g.W * 0.72, 380);
    const x0 = (g.W - L * cs) / 2;
    const y0 = g.H - 40;
    g.poly(
      [
        [x0, y0],
        [x0 + L * cs, y0 - L * sn],
        [x0 + L * cs, y0],
      ],
      'mut wash',
      true,
    )
      .angle(x0, y0, 44, 0, v.a, 'mut', `${v.a}°`)
      .text(x0, y0 + 22, '← centre of the bend', 'mut', 'start');
    const m = L * 0.55;
    const cx = x0 + m * cs - 14 * sn;
    const cy = y0 - m * sn - 14 * cs;
    g.poly(
      [
        [-26, 12],
        [26, 12],
        [26, -4],
        [12, -14],
        [-12, -14],
        [-26, -4],
      ].map(([p, q]) => [cx + p * cs + q * sn, cy - p * sn + q * cs]),
      'ink wash',
      true,
    );
    const k = 74;
    g.arrow(cx, cy, 0, k, 'c3', 'mg')
      .arrow(cx, cy, -s.N * sn * k, -s.N * cs * k, 'c1', 'R')
      .arrow(cx, cy, s.F * cs * k, -s.F * sn * k, 'c2', Math.abs(s.F) > 0.08 ? 'F' : '');
    g.text(12, 20, s.words, s.slip ? 'c2 big' : 'c3 big', 'start');
  },
  now(v) {
    const s = bank(v);
    return [
      ['No friction needed at', `${fx(s.ideal, 1)} m s⁻¹`],
      ['Slides down below', s.min ? `${fx(s.min, 1)} m s⁻¹` : 'never'],
      ['Slides up above', Number.isFinite(s.max) ? `${fx(s.max, 1)} m s⁻¹` : 'never'],
      ['Friction ÷ limit', s.lim ? `${fx(Math.min(100, (100 * Math.abs(s.need)) / s.lim), 0)}%` : 'no friction'],
    ];
  },
  work(v) {
    const s = bank(v);
    return [
      `Along the slope, friction (per kg, up is $+$): $F=g\\sin\\theta-\\dfrac{v^2}{r}\\cos\\theta=${tx(s.need * G)}$ N`,
      `At right angles: $R=g\\cos\\theta+\\dfrac{v^2}{r}\\sin\\theta=${tx(s.N0 * G)}$ N, so the limit is $\\mu R=${tx(s.lim * G)}$ N`,
      `No friction at all when $\\tan\\theta=\\dfrac{v^2}{rg}$, which is $v=${tx(s.ideal, 1)}$ m s$^{-1}$`,
      s.slip ? `**The friction needed is more than the limit, so the car slides ${s.need > 0 ? 'down' : 'up'}**` : 'The friction needed is inside the limit, so the car holds',
    ];
  },
  tries: [
    ['Go at exactly the speed that needs no friction.', { v: 17, a: 20, r: 80, mu: 0.3 }, 'About 17 m s⁻¹. The sideways part of $R$ alone turns the car. It would work on ice.'],
    ['Same bend, 10 m s⁻¹, on ice.', { v: 10, a: 20, r: 80, mu: 0 }, 'It slides **down**. Now it needs friction up the slope, and there is none.'],
    ['Make the road flat. What turns the car now?', { v: 14, a: 0, r: 80, mu: 0.3 }, 'Only friction: $\\mu mg=\\dfrac{mv^2}{r}$. It slips above $\\sqrt{\\mu gr}=15.3$ m s⁻¹.'],
  ],
});
function bank(v) {
  const a = rad(v.a);
  const t = Math.tan(a);
  const q = (v.v * v.v) / (v.r * G);
  const need = Math.sin(a) - q * Math.cos(a);
  const N0 = Math.cos(a) + q * Math.sin(a);
  const lim = v.mu * N0;
  const slip = Math.abs(need) > lim + 1e-9;
  const F = slip ? Math.sign(need) * lim : need;
  const lo = (t - v.mu) / (1 + v.mu * t);
  const hi = v.mu * t >= 1 ? Infinity : (t + v.mu) / (1 - v.mu * t);
  return {
    need,
    N: N0,
    N0,
    lim,
    F,
    slip,
    ideal: Math.sqrt(v.r * G * t),
    min: lo > 0 ? Math.sqrt(v.r * G * lo) : 0,
    max: Math.sqrt(v.r * G * hi),
    words: slip
      ? need > 0
        ? 'It slides down the bank'
        : 'It slides up the bank'
      : Math.abs(need) < 0.02
        ? 'It holds, with almost no friction'
        : `It holds, with friction ${need > 0 ? 'up' : 'down'} the slope`,
  };
}

lab('fall', {
  title: 'Falling with air resistance',
  about: 'The resistance grows until it matches the weight. Then the speed stops changing.',
  controls: [
    ['m', 'Mass', 20, 120, 5, 80, 'kg'],
    ['k', 'Drag constant k', 0.1, 1, 0.05, 0.25, ''],
    [
      'n',
      'Resistance is',
      [
        ['2', 'kv²'],
        ['1', '50kv'],
      ],
      '2',
    ],
  ],
  time: () => 20,
  speed: 2,
  draw(g, v, t) {
    const s = drop(v);
    const wide = g.W > 480;
    const l = wide ? 130 : 46;
    const top = Math.max(20, s.vt * 1.15);
    const ax = g.axes([l + 6, 18, g.W - 14, g.H - 34], [0, 20], [0, top], { x: 'time (s)', y: 'speed (m s⁻¹)' });
    g.line(ax.l, ax.Y(s.vt), ax.r, ax.Y(s.vt), 'c3 dash')
      .text(ax.r, ax.Y(s.vt) - 7, `terminal ${fx(s.vt, 1)}`, 'c3', 'end')
      .plot(ax, (x) => G * x, 'mut dash', 0, Math.min(20, top / G))
      .plot(ax, s.v, 'c1 thick')
      .dot(ax.X(Math.min(t, 20)), ax.Y(s.v(Math.min(t, 20))), 6, 'c1');
    if (wide) {
      const cx = 60;
      const cy = g.H * 0.46;
      const z = 80 / (v.m * G);
      g.dot(cx, cy, 12)
        .arrow(cx, cy, 0, v.m * G * z, 'c2', 'mg')
        .arrow(cx, cy, 0, -s.drag(s.v(Math.min(t, 20))) * z, 'c1', 'drag');
    }
  },
  now(v, t) {
    const s = drop(v);
    const u = s.v(t);
    return [
      ['Speed', `${fx(u, 1)} m s⁻¹`],
      ['Resistance', `${fx(s.drag(u), 0)} N`],
      ['Weight', `${fx(v.m * G, 0)} N`],
      ['Acceleration', `${fx(G - s.drag(u) / v.m)} m s⁻²`],
    ];
  },
  work(v) {
    const s = drop(v);
    const two = v.n === '2';
    const k = two ? v.k : 50 * v.k;
    return [
      `Newton 2, down is positive: $${v.m}\\dfrac{dv}{dt}=${v.m}(9.8)-${tx(k)}v${two ? '^2' : ''}$`,
      `Terminal speed, $\\dfrac{dv}{dt}=0$: $${tx(k)}v${two ? '^2' : ''}=${tx(v.m * G)}$, so $v=${tx(s.vt, 1)}$ m s$^{-1}$`,
      `The acceleration changes, so **no** $v=u+at$. Separate: $\\displaystyle\\int\\frac{${v.m}}{${tx(v.m * G)}-${tx(k)}v${two ? '^2' : ''}}\\,dv=\\int dt$`,
      `If you want distance instead of time, use $a=v\\dfrac{dv}{dx}$`,
    ];
  },
  tries: [
    ['A heavier skydiver, same shape. Faster or slower at the end?', { m: 120, k: 0.25, n: '2' }, 'Faster. The drag has to grow bigger to match a bigger weight.'],
    ['Open the parachute: a much bigger k.', { m: 80, k: 1, n: '2' }, 'Terminal speed halves when $k$ is four times bigger, because $v=\\sqrt{\\dfrac{mg}{k}}$.'],
  ],
});
function drop(v) {
  if (v.n === '2') {
    const vt = Math.sqrt((v.m * G) / v.k);
    return { vt, v: (t) => vt * Math.tanh((G * t) / vt), drag: (u) => v.k * u * u };
  }
  const k = 50 * v.k;
  const vt = (v.m * G) / k;
  return { vt, v: (t) => vt * (1 - Math.exp((-k * t) / v.m)), drag: (u) => k * u };
}

lab('workarea', {
  title: 'Work is the area under the force',
  about: 'With a constant force it is a rectangle, Fd. With a changing force you have to integrate.',
  controls: [
    [
      'k',
      'Force',
      [
        ['0', 'F = 12  (constant)'],
        ['1', 'F = 3x'],
        ['2', 'F = 12 − 2x'],
      ],
      '1',
    ],
    ['x', 'Distance moved', 0, 8, 0.1, 4, 'm'],
    ['m', 'Mass', 1, 10, 1, 3, 'kg'],
  ],
  draw(g, v) {
    const [f] = PUSHES[v.k];
    const ax = g.axes([48, 18, g.W - 14, g.H - 80], [0, 8], [-6, 26], { x: 'x (m)', y: 'F (N)' });
    g.area(ax, (x) => Math.max(0, f(x)), 0, v.x, 'c1 wash')
      .area(ax, (x) => Math.min(0, f(x)), 0, v.x, 'c4 wash')
      .plot(ax, f, 'c1 thick')
      .dot(ax.X(v.x), ax.Y(f(v.x)), 5, 'c1');
    const y = g.H - 22;
    const X = (x) => ax.X(x);
    g.line(ax.l, y, ax.r, y, 'mut thick')
      .rect(X(v.x) - 14, y - 24, 28, 22, 'ink wash', 3)
      .arrow(X(v.x) + (f(v.x) < 0 ? -14 : 14), y - 13, f(v.x) * 2.5, 0, 'c2');
  },
  now(v) {
    const [f, W] = PUSHES[v.k];
    const w = W(v.x);
    return [
      ['Force now', `${fx(f(v.x), 1)} N`],
      ['Work done', `${fx(w, 1)} J`],
      ['Force now × distance', `${fx(f(v.x) * v.x, 1)} J`],
      ['Speed, from rest', `${fx(Math.sqrt(Math.max(0, (2 * w) / v.m)))} m s⁻¹`],
    ];
  },
  work(v) {
    const [, W, a, b] = PUSHES[v.k];
    const w = W(v.x);
    return [
      `$W=\\displaystyle\\int_0^{${tx(v.x)}}${a}\\,dx=\\Big[${b}\\Big]_0^{${tx(v.x)}}=${tx(w)}$ J`,
      `Work done = gain in kinetic energy: $\\tfrac12(${v.m})v^2=${tx(w)}$, so $v=${tx(Math.sqrt(Math.max(0, (2 * w) / v.m)))}$ m s$^{-1}$`,
    ];
  },
  tries: [
    [
      'With F = 3x, push it 8 m. Is the work $F\\times d=24\\times8$?',
      { k: '1', x: 8 },
      'No, that is twice too much. The force was only 24 N at the very end. The area is a triangle: 96 J.',
    ],
    ['With F = 12 − 2x, go past 6 m. What does the pink part mean?', { k: '2', x: 8 }, 'The force now points backwards, so it does negative work and slows the block down.'],
  ],
});
const PUSHES = [
  [() => 12, (x) => 12 * x, '12', '12x'],
  [(x) => 3 * x, (x) => 1.5 * x * x, '3x', '\\tfrac32x^2'],
  [(x) => 12 - 2 * x, (x) => 12 * x - x * x, '(12-2x)', '12x-x^2'],
];
