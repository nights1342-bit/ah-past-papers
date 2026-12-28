/* The Physics experiments. How one is written is explained in labs.js. */
const GN = 6.67e-11;
const C0 = 3e8;
const HP = 6.63e-34;
const QE = 1.6e-19;
const ME = 9.11e-31;
const MP = 1.673e-27;
const MU0 = 4e-7 * Math.PI;
const EPS0 = 8.85e-12;
const SB = 5.67e-8;
const SUN = 1.99e30;
const RSUN = 6.955e8;
// The colour of light of a wavelength in nm, near enough for a picture.
function hue(nm) {
  const p = [
    [380, 90, 0, 140],
    [440, 60, 60, 255],
    [490, 0, 200, 255],
    [510, 0, 230, 120],
    [560, 160, 240, 0],
    [590, 255, 210, 0],
    [630, 255, 90, 0],
    [700, 220, 20, 20],
  ];
  if (nm <= 380) return 'rgb(90,0,140)';
  for (let i = 1; i < p.length; i++)
    if (nm <= p[i][0]) {
      const [a, b] = [p[i - 1], p[i]];
      const q = (nm - a[0]) / (b[0] - a[0]);
      return `rgb(${[1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * q)).join(',')})`;
    }
  return 'rgb(220,20,20)';
}

lab('disc', {
  title: 'Two people on a spinning disc',
  about: 'Both turn through the same angle. The one further out goes a longer way, so moves faster.',
  controls: [
    ['w0', 'Starting ω', 0, 8, 0.5, 2, 'rad s⁻¹'],
    ['al', 'Angular acceleration α', -2, 2, 0.1, 0.5, 'rad s⁻²'],
    ['r', 'Orange dot, from the centre', 0.2, 1, 0.05, 0.6, 'm'],
  ],
  toggles: [['a', 'Acceleration arrows', true]],
  time: () => 6,
  draw(g, v, t) {
    const R = Math.min(g.W, g.H) / 2 - 26;
    const [cx, cy] = [g.W / 2, g.H / 2];
    const w = v.w0 + v.al * t;
    const q = v.w0 * t + (v.al * t * t) / 2;
    g.circle(cx, cy, R, 'mut').dot(cx, cy, 4, 'mut');
    const [c, s] = [Math.cos(q), Math.sin(q)];
    g.line(cx, cy, cx + R * c, cy - R * s, 'mut thin');
    [
      [1, 'c1'],
      [v.r, 'c2'],
    ].forEach(([r, cls]) => {
      const [x, y] = [cx + R * r * c, cy - R * r * s];
      const z = clamp(14 * w * r, -90, 90);
      g.arrow(x, y, -s * z, -c * z, cls, 'v');
      if (v.a) {
        const ar = Math.min(60, w * w * r * 1.2);
        g.arrow(x, y, -c * ar, s * ar, 'c4', ar > 16 ? 'aᵣ' : '');
      }
      g.dot(x, y, 7, cls);
    });
  },
  now(v, t) {
    const w = v.w0 + v.al * t;
    return [
      ['ω now', `${fx(w)} rad s⁻¹`],
      ['Angle turned', `${fx(v.w0 * t + (v.al * t * t) / 2)} rad`],
      ['Speed at the rim (1 m)', `${fx(Math.abs(w))} m s⁻¹`],
      ['Speed of the orange dot', `${fx(Math.abs(w * v.r))} m s⁻¹`],
      ['Its central acceleration', `${fx(w * w * v.r)} m s⁻²`],
    ];
  },
  work(v) {
    const w = v.w0 + v.al * 6;
    return [
      `After 6 s: $\\omega=\\omega_0+\\alpha t=${tx(v.w0)}+${tx(v.al)}\\times6=${tx(w)}$ rad s$^{-1}$`,
      `$\\theta=\\omega_0t+\\tfrac12\\alpha t^2=${tx(v.w0 * 6 + 18 * v.al)}$ rad, which is ${tx((v.w0 * 6 + 18 * v.al) / (2 * Math.PI))} turns`,
      `Orange dot: $v=r\\omega=${tx(v.r)}\\times${tx(Math.abs(w))}=${tx(Math.abs(w * v.r))}$ m s$^{-1}$, $a_t=r\\alpha=${tx(v.r * v.al, 3)}$ and $a_r=r\\omega^2=${tx(v.r * w * w)}$ m s$^{-2}$`,
    ];
  },
  tries: [
    [
      'Halve the distance from the centre. Does ω change?',
      { r: 0.5, w0: 2, al: 0.5 },
      'No. $\\omega$ and $\\theta$ are the same for the whole disc. Only $v=r\\omega$ and $a=r\\omega^2$ halve.',
    ],
    ['Set α to 0. Is there still an acceleration?', { al: 0, w0: 5 }, 'Yes, towards the centre. The speed is steady but the direction keeps changing.'],
  ],
});

lab('skater', {
  title: 'Pull your arms in',
  about: 'Nothing outside twists the skater, so Iω cannot change. Smaller I, bigger ω.',
  controls: [
    ['r', 'Arms out by', 0.2, 1, 0.05, 0.9, 'm'],
    ['m', 'Mass in each hand', 0, 5, 0.5, 2, 'kg'],
    ['w', 'ω with arms right out (1 m)', 0.5, 4, 0.5, 2, 'rad s⁻¹'],
  ],
  time: () => 12,
  loop: true,
  draw(g, v, t) {
    const s = skate(v);
    const cx = g.W / 2;
    const cy = g.H * 0.5;
    const k = Math.min(g.W * 0.36, 170);
    const q = s.w * t;
    const z = Math.cos(q);
    g.ellipse(cx, cy, k, k * 0.28, 'mut dash thin')
      .rect(cx - 13, cy - 62, 26, 92, 'c3 wash', 12)
      .circle(cx, cy - 78, 14, 'c3');
    for (const d of [1, -1]) {
      const x = cx + d * v.r * k * z;
      const y = cy + d * v.r * k * 0.28 * Math.sin(q);
      g.line(cx, cy - 20, x, y - 10, 'ink').dot(x, y - 10, 5 + v.m * 1.6, 'c2');
    }
    g.rect(cx - 13, cy - 62, 26, 92, 'c3', 12);
  },
  now(v) {
    const s = skate(v);
    return [
      ['Moment of inertia I', `${fx(s.I)} kg m²`],
      ['ω now', `${fx(s.w)} rad s⁻¹`],
      ['L = Iω', `${fx(s.L)} kg m² s⁻¹`],
      ['Rotational energy', `${fx(0.5 * s.I * s.w ** 2, 1)} J`],
    ];
  },
  work(v) {
    const s = skate(v);
    return [
      `Body 2 kg m² plus two hands: $I=2+2mr^2=2+2(${tx(v.m)})(${tx(v.r)})^2=${tx(s.I)}$ kg m$^2$`,
      `No external torque, so $I_1\\omega_1=I_2\\omega_2$: $${tx(s.I0)}\\times${tx(v.w)}=${tx(s.I)}\\,\\omega_2$, and $\\omega_2=${tx(s.w)}$ rad s$^{-1}$`,
      `$E_k=\\tfrac12I\\omega^2$ went from ${tx(0.5 * s.I0 * v.w ** 2, 1)} J to ${tx(0.5 * s.I * s.w ** 2, 1)} J`,
    ];
  },
  tries: [
    ['Pull the arms right in. Which stays the same: L, or the energy?', { r: 0.2, m: 5, w: 2 }, 'L. The energy goes **up**, because the skater does work pulling the arms in.'],
    ['Take the masses away.', { m: 0, r: 0.2, w: 2 }, 'Now moving the arms does nothing in this model. What matters is **mass a long way from the axis**.'],
  ],
});
function skate(v) {
  const I0 = 2 + 2 * v.m;
  const I = 2 + 2 * v.m * v.r ** 2;
  const L = I0 * v.w;
  return { I0, I, L, w: L / I };
}

const ROLL = { sphere: ['Solid sphere', 2 / 5, '\\tfrac25mr^2'], disc: ['Solid cylinder or disc', 1 / 2, '\\tfrac12mr^2'], hoop: ['Thin hoop', 1, 'mr^2'] };
lab('roll', {
  title: 'Race down a ramp',
  about: 'Each one shares its energy between moving along and turning. The more it spends on turning, the slower it goes.',
  controls: [
    ['h', 'Height of the ramp', 0.2, 2, 0.1, 1, 'm'],
    ['a', 'Angle of the ramp', 5, 40, 1, 15, '°'],
    ['m', 'Mass of each', 0.5, 5, 0.5, 1, 'kg'],
    ['k', 'Numbers for', Object.entries(ROLL).map(([k, r]) => [k, r[0]]), 'sphere'],
  ],
  time: (v) => rollRun(v, 1).T,
  speed: 0.6,
  draw(g, v, t) {
    const L = v.h / Math.sin(rad(v.a));
    const base = L * Math.cos(rad(v.a));
    const k = Math.min((g.W - 60) / base, (g.H - 90) / v.h);
    const x0 = (g.W - base * k) / 2;
    const y0 = g.H - 34;
    const top = y0 - v.h * k;
    g.poly(
      [
        [x0, top],
        [x0 + base * k, y0],
        [x0, y0],
      ],
      'mut wash',
      true,
    );
    const [c, s] = [Math.cos(rad(v.a)), Math.sin(rad(v.a))];
    [
      ['sphere', 'c1'],
      ['disc', 'c2'],
      ['hoop', 'c3'],
    ].forEach(([id, cls], i) => {
      const f = rollRun(v, ROLL[id][1]);
      const d = Math.min(L, (f.a * t * t) / 2) * k;
      const r = 13;
      const x = x0 + d * c + s * r;
      const y = top + d * s - c * r;
      const q = d / r;
      g.circle(x, y, r, `${cls} ${id === 'hoop' ? 'thick' : 'wash'}`).line(x, y, x + r * Math.cos(q), y + r * Math.sin(q), cls);
      g.text(g.W - 12, 20 + i * 18, ROLL[id][0], cls, 'end');
    });
  },
  now(v, t) {
    const b = ROLL[v.k][1];
    const f = rollRun(v, b);
    return [
      ['Acceleration', `${fx(f.a)} m s⁻²`],
      ['Speed at the bottom', `${fx(f.v)} m s⁻¹`],
      ['Time to the bottom', `${fx(f.T)} s`],
      ['Share spent on turning', `${fx((100 * b) / (1 + b), 0)}%`],
    ];
  },
  bars(v) {
    const b = ROLL[v.k][1];
    const E = v.m * G * v.h;
    return [
      ['Moving along', E / (1 + b), 'c1', `${fx(E / (1 + b), 1)} J`],
      ['Turning', (E * b) / (1 + b), 'c2', `${fx((E * b) / (1 + b), 1)} J`],
    ];
  },
  work(v) {
    const [, b, I] = ROLL[v.k];
    const f = rollRun(v, b);
    return [
      `$mgh=\\tfrac12mv^2+\\tfrac12I\\omega^2$, with $I=${I}$ and $\\omega=\\dfrac vr$`,
      `$r$ cancels: $mgh=\\tfrac12mv^2\\left(1+${tx(b)}\\right)$, and then so does $m$`,
      `$v=\\sqrt{\\dfrac{2(9.8)(${tx(v.h)})}{${tx(1 + b)}}}=${tx(f.v)}$ m s$^{-1}$`,
    ];
  },
  tries: [
    ['Make every one five times heavier. Does the order change?', { m: 5 }, 'No. Mass and radius both cancel. Only the **shape** (the number in front of $mr^2$) matters.'],
    ['Which one wins and why?', { h: 1, a: 15, k: 'sphere' }, 'The solid sphere. It has the least $I$ for its mass, so it spends least on turning and most on going along.'],
  ],
});
function rollRun(v, b) {
  const a = (G * Math.sin(rad(v.a))) / (1 + b);
  const L = v.h / Math.sin(rad(v.a));
  return { a, T: Math.sqrt((2 * L) / a), v: Math.sqrt(2 * a * L) };
}

lab('orbit', {
  title: 'Fire a satellite sideways',
  about: 'At the right speed it falls round the Earth and never lands. At √2 times that speed it never comes back.',
  controls: [
    ['h', 'Height above the surface', 200, 36000, 100, 2000, 'km'],
    ['s', 'Speed, compared with a circular orbit', 50, 160, 1, 100, '%'],
  ],
  time: (v) => orbitPath(v).T,
  speed: (v) => orbitPath(v).T / 9,
  loop: true,
  draw(g, v, t) {
    const s = orbitPath(v);
    const far = Math.max(...s.pts.slice(0, s.escape ? 160 : undefined).map((p) => Math.hypot(...p)));
    const k = (Math.min(g.W, g.H) / 2 - 16) / Math.min(far, s.r * 4);
    const [cx, cy] = [g.W / 2, g.H / 2];
    const P = (p) => [cx + p[0] * k, cy - p[1] * k];
    g.circle(cx, cy, 6.4e6 * k, 'c1 wash').text(cx, cy + 4, 'Earth', 'mut');
    g.poly(s.pts.map(P), 'c2 dash');
    const p = s.pts[clamp(Math.round((t / s.T) * (s.pts.length - 1)), 0, s.pts.length - 1)];
    const [x, y] = P(p);
    g.dot(x, y, 6, 'c2').arrow(x, y, (cx - x) * 0.25, (cy - y) * 0.25, 'c3', '');
    g.text(12, 20, s.words, 'big', 'start');
  },
  now(v) {
    const s = orbitPath(v);
    return [
      ['Its speed', `${fx(s.v / 1000)} km s⁻¹`],
      ['Circular orbit speed', `${fx(s.vc / 1000)} km s⁻¹`],
      ['Escape speed from here', `${fx((s.vc * Math.SQRT2) / 1000)} km s⁻¹`],
      ['Potential V here', `${sf(s.V)} J kg⁻¹`],
      ['Period of a circular orbit', `${fx((2 * Math.PI * s.r) / s.vc / 3600)} h`],
    ];
  },
  work(v) {
    const s = orbitPath(v);
    return [
      `$r=6.4\\times10^6+${sci(v.h * 1000)}=${sci(s.r)}$ m. Always from the **centre**`,
      `Circular orbit, gravity is the central force: $\\dfrac{GMm}{r^2}=\\dfrac{mv^2}{r}$, so $v=\\sqrt{\\dfrac{GM}{r}}=${sci(s.vc)}$ m s$^{-1}$`,
      `Escape, total energy just reaches 0: $\\tfrac12mv^2-\\dfrac{GMm}{r}=0$, so $v=\\sqrt{\\dfrac{2GM}{r}}=${sci(s.vc * Math.SQRT2)}$ m s$^{-1}$`,
    ];
  },
  tries: [
    ['Move to a higher orbit. Faster or slower?', { h: 36000, s: 100 }, 'Slower, and it takes longer to go round. At about 36 000 km it takes 24 hours: a geostationary orbit.'],
    ['Set the speed to 142%.', { h: 2000, s: 142 }, 'It escapes. $\\sqrt2=1.41$, because escaping needs exactly twice the kinetic energy of a circular orbit.'],
    ['Why is V negative?', { h: 200, s: 100 }, 'Zero is defined as infinitely far away. You have to do work to get there, so everywhere nearer is below zero.'],
  ],
});
const orbitCache = new Map();
function orbitPath(v) {
  const key = `${v.h}/${v.s}`;
  if (orbitCache.has(key)) return orbitCache.get(key);
  const mu = GN * 6e24;
  const r = 6.4e6 + v.h * 1000;
  const vc = Math.sqrt(mu / r);
  const u = (vc * v.s) / 100;
  const E = (u * u) / 2 - mu / r;
  const escape = v.s >= 142;
  const f = (_t, [x, y, a, b]) => {
    const d = Math.hypot(x, y) ** 3;
    return [a, b, (-mu * x) / d, (-mu * y) / d];
  };
  const period = escape || E >= 0 ? ((2 * Math.PI * r) / vc) * 2 : 2 * Math.PI * Math.sqrt((-mu / (2 * E)) ** 3 / mu);
  let y = [r, 0, 0, u];
  const pts = [[r, 0]];
  const n = 400;
  let hit = false;
  for (let i = 0; i < n; i++) {
    y = follow(f, y, period / n, 6);
    if (Math.hypot(y[0], y[1]) < 6.4e6) {
      hit = true;
      break;
    }
    pts.push([y[0], y[1]]);
  }
  const out = {
    r,
    vc,
    v: u,
    V: -mu / r,
    pts,
    escape: E >= 0,
    T: (period * (pts.length - 1)) / n || 1,
    words: hit ? 'Too slow: it hits the Earth' : E >= 0 ? 'It escapes' : v.s === 100 ? 'A circular orbit' : 'An oval orbit (not in this course)',
  };
  if (orbitCache.size > 40) orbitCache.clear();
  orbitCache.set(key, out);
  return out;
}

lab('clocks', {
  title: 'Clocks near something heavy',
  about: 'The nearer the clock is to the mass, the slower time passes. Inside the Schwarzschild radius, nothing gets out.',
  controls: [
    ['M', 'Mass, in Suns', 1, 20, 1, 5, ''],
    ['r', 'Clock at this many Schwarzschild radii', 1.02, 10, 0.02, 2, ''],
  ],
  time: () => 12,
  loop: true,
  draw(g, v, t) {
    const s = horizon(v);
    const wide = Math.min(g.H * 0.3, g.W * 0.14);
    const x0 = Math.max(56, wide);
    const y = g.H * 0.42;
    const X = (r) => x0 + ((g.W - 60 - x0) * Math.log(r)) / Math.log(12);
    const rh = Math.min(40, wide);
    g.circle(x0 - rh, y, rh, 'ink hole').text(x0 - rh, y + rh + 18, 'event horizon', 'mut');
    for (let r = 1.3; r < 12; r *= 1.35) g.add(`<path d="M${p1(X(r))} ${p1(y - 60)}Q${p1(X(r) - 16)} ${p1(y)} ${p1(X(r))} ${p1(y + 60)}" class="grid"/>`);
    const face = (x, q, cls, name) => {
      g.circle(x, y, 26, cls)
        .arrow(x, y, 20 * Math.sin(q), -20 * Math.cos(q), cls, '')
        .text(x, y - 36, name, cls);
    };
    face(X(v.r), t * s.f, 'c2', 'this clock');
    face(g.W - 34, t, 'c1', 'far away');
    const w = g.W - 40;
    g.rect(20, g.H * 0.78, w, 8, 'c1 wash', 4)
      .rect(20, g.H * 0.78 + 16, w * s.f, 8, 'c2 fill', 4)
      .text(20, g.H * 0.78 - 8, 'One second far away is this much here:', 'mut', 'start');
  },
  now(v) {
    const s = horizon(v);
    return [
      ['Schwarzschild radius', `${fx(s.R / 1000, 1)} km`],
      ['The clock is at', `${fx((s.R * v.r) / 1000, 1)} km`],
      ['Rate of the clock', `${fx(s.f, 3)} of the far one`],
    ];
  },
  work(v) {
    const s = horizon(v);
    return [
      `$r_{Schwarzschild}=\\dfrac{2GM}{c^2}=\\dfrac{2(6.67\\times10^{-11})(${sci(v.M * SUN)})}{(3.00\\times10^8)^2}=${sci(s.R)}$ m`,
      'In words: **the bigger the gravitational field strength, the slower time passes.** You do not need the formula for the rate, only this',
    ];
  },
  tries: [
    ['Move the clock almost to the event horizon.', { r: 1.02, M: 5 }, 'Seen from far away, it nearly stops.'],
    [
      'A satellite clock: does it run fast or slow because of gravity?',
      { r: 10, M: 5 },
      'Fast. Gravity is **weaker** higher up, so time passes faster there. GPS clocks have to be corrected for this.',
    ],
    ['Double the mass.', { M: 10, r: 2 }, 'The Schwarzschild radius doubles as well: $r\\propto M$.'],
  ],
});
function horizon(v) {
  return { R: (2 * GN * v.M * SUN) / C0 ** 2, f: Math.sqrt(1 - 1 / v.r) };
}

lab('lift', {
  title: 'In a rocket, or on a planet?',
  about: 'From inside a sealed room you cannot tell the difference. That is the equivalence principle.',
  controls: [
    ['a', 'Acceleration of the rocket (or g)', 0, 20, 0.2, 9.8, 'm s⁻²'],
    [
      'k',
      'What to watch',
      [
        ['ball', 'A dropped ball'],
        ['light', 'A beam of light'],
      ],
      'ball',
    ],
  ],
  time: (v) => (v.k === 'light' ? 1 : v.a ? Math.min(3, Math.sqrt(3 / v.a)) : 3),
  speed: 0.5,
  draw(g, v, t) {
    const w = Math.min(g.W * 0.38, 190);
    const h = g.H - 80;
    const T = this.time(v);
    const q = clamp(t / T, 0, 1);
    [
      [g.W * 0.26, 'Rocket, far from any mass'],
      [g.W * 0.74, 'At rest on a planet'],
    ].forEach(([cx, name], i) => {
      const y = 38;
      g.rect(cx - w / 2, y, w, h, 'mut', 8).text(cx, 22, name, 'mut');
      if (i === 0) {
        if (v.a) g.arrow(cx + w / 2 + 12, y + h * 0.6, 0, -v.a * 3.5, 'c3', 'a');
      } else {
        g.line(cx - w / 2 - 20, y + h + 2, cx + w / 2 + 20, y + h + 2, 'c3 thick').arrow(cx + w / 2 + 12, y + h * 0.4, 0, v.a * 3.5, 'c3', 'g');
      }
      if (v.k === 'ball') {
        const fall = v.a ? (h - 50) * q * q : 0;
        g.dot(cx, y + 24 + fall, 9, 'c2');
      } else {
        const bend = Math.min(h * 0.6, v.a * 5.5);
        g.poly(
          Array.from({ length: 31 }, (_, j) => {
            const s = (j / 30) * q;
            return [cx - w / 2 + w * s, y + h * 0.25 + bend * s * s];
          }),
          'c2 thick',
        );
      }
    });
  },
  now(v) {
    return [
      ['In the rocket', v.a ? `the floor rushes up at ${fx(v.a, 1)} m s⁻²` : 'everything floats'],
      ['On the planet', v.a ? `things fall at ${fx(v.a, 1)} m s⁻²` : 'no gravity: everything floats'],
      ['Can you tell which?', 'no'],
    ];
  },
  work() {
    return [
      '**Equivalence principle:** you cannot tell the effects of gravity from the effects of being accelerated',
      'Light crosses the rocket while the rocket speeds up, so its path looks curved from inside. The two rooms must agree, so **gravity bends light too** (the bend is drawn much too big here)',
    ];
  },
  tries: [
    ['Set it to 0.', { a: 0, k: 'ball' }, 'Both float. Falling freely feels the same as having no gravity at all.'],
    ['Watch the light.', { a: 16, k: 'light' }, 'It bends the same way in both. That is why light passing the Sun is seen to curve.'],
  ],
});

lab('star', {
  title: 'Build a star',
  about: 'Move it round the H-R diagram. Hotter goes left. Brighter goes up. Size follows from both.',
  controls: [
    ['T', 'Surface temperature', 2500, 30000, 100, 5800, 'K'],
    ['R', 'Radius, in Suns', -2, 2.6, 0.1, 0, '(power of 10)'],
    ['d', 'Distance', 1, 100, 1, 10, 'ly'],
  ],
  draw(g, v) {
    const s = starOf(v);
    const ax = [54, 14, g.W - 14, g.H - 34];
    const X = (T) => ax[2] - ((Math.log10(T) - 3.35) / (4.55 - 3.35)) * (ax[2] - ax[0]);
    const Y = (l) => ax[3] - ((l + 5) / 11) * (ax[3] - ax[1]);
    g.line(ax[0], ax[3], ax[2], ax[3], 'axis').line(ax[0], ax[1], ax[0], ax[3], 'axis');
    for (const T of [30000, 10000, 6000, 3000]) g.text(X(T), ax[3] + 15, `${T}`, 'tick');
    for (const l of [-4, -2, 0, 2, 4, 6]) g.line(ax[0], Y(l), ax[2], Y(l), 'grid').text(ax[0] - 5, Y(l) + 4, l ? `10${sup(l)}` : '1', 'tick', 'end');
    g.text(ax[2], ax[3] + 29, 'hotter ←  temperature (K)', 'mut', 'end').text(ax[0] + 6, ax[1] + 10, 'luminosity ÷ Sun', 'mut', 'start');
    const wash = (pts, cls) =>
      g.poly(
        pts.map(([T, l]) => [X(T), Y(l)]),
        cls,
        true,
      );
    wash(
      [
        [30000, 4.6],
        [15000, 2.9],
        [8000, 1.2],
        [5000, -0.3],
        [3000, -2.6],
        [2600, -3.6],
        [3300, -2.9],
        [5500, -0.9],
        [9000, 0.8],
        [16000, 2.2],
        [30000, 3.8],
      ],
      'c1 wash',
    );
    g.text(X(12500), Y(1.1) + 6, 'main sequence', 'c1', 'end');
    g.ellipse(X(4100), Y(2.4), 44, 24, 'c2 wash', -20)
      .text(X(4100), Y(2.4) + 4, 'giants', 'c2')
      .ellipse(X(6500), Y(5.1), Math.min(130, g.W * 0.25), 15, 'c4 wash')
      .text(X(6500), Y(5.1) + 4, 'supergiants', 'c4')
      .ellipse(X(11500), Y(-2.6), 52, 15, 'c3 wash', 18)
      .text(X(11500), Y(-2.6) + 4, 'white dwarfs', 'c3');
    const [r, gg, b] = starColour(v.T);
    g.add(`<circle cx="${p1(X(v.T))}" cy="${p1(clamp(Y(s.l), ax[1], ax[3]))}" r="${p1(clamp(9 + 5 * v.R, 4, 24))}" fill="rgb(${r},${gg},${b})" stroke="#fff"/>`);
  },
  now(v) {
    const s = starOf(v);
    return [
      ['Luminosity', `${sf(s.L)} W`],
      ['Compared with the Sun', `${sf(10 ** s.l)} ×`],
      ['Apparent brightness here', `${sf(s.b)} W m⁻²`],
      ['Radius', `${sf(10 ** v.R)} Suns`],
    ];
  },
  work(v) {
    const s = starOf(v);
    return [
      `$L=4\\pi r^2\\sigma T^4=4\\pi(${sci(s.r)})^2(5.67\\times10^{-8})(${v.T})^4=${sci(s.L)}$ W`,
      `$b=\\dfrac{L}{4\\pi d^2}$, with $d=${v.d}\\times9.46\\times10^{15}$ m, gives $b=${sci(s.b)}$ W m$^{-2}$`,
    ];
  },
  tries: [
    ['Double the temperature at the same size.', { T: 11600, R: 0 }, '16 times more luminous, because of $T^4$.'],
    ['How can a cool star be very bright?', { T: 3500, R: 2 }, 'By being huge. That is a red giant: top right. The $r^2$ beats the small $T^4$.'],
    ['How can a hot star be dim?', { T: 12000, R: -2 }, 'By being tiny. That is a white dwarf: bottom left.'],
    ['Move twice as far away. What changes?', { T: 5800, R: 0, d: 20 }, 'Only $b$, which drops to a quarter. $L$ belongs to the star.'],
  ],
});
function starOf(v) {
  const r = RSUN * 10 ** v.R;
  const L = 4 * Math.PI * r * r * SB * v.T ** 4;
  return { r, L, l: Math.log10(L / (4 * Math.PI * RSUN ** 2 * SB * 5800 ** 4)), b: L / (4 * Math.PI * (v.d * 9.46e15) ** 2) };
}
function starColour(T) {
  const q = clamp((Math.log10(T) - 3.4) / 0.9, 0, 1);
  return q < 0.5 ? [255, Math.round(110 + 270 * q), Math.round(40 + 400 * q)] : [Math.round(255 - 220 * (q - 0.5)), Math.round(245 - 90 * (q - 0.5)), 255];
}

lab('blackbody', {
  title: 'Light from something hot',
  about: 'Hotter means more of every wavelength, and a peak that moves to shorter ones. Classical physics got the left side badly wrong.',
  controls: [['T', 'Temperature', 2500, 8000, 100, 5000, 'K']],
  toggles: [
    ['c', 'What classical physics predicted', true],
    ['k', 'Keep a 4000 K curve to compare', true],
  ],
  draw(g, v) {
    const f = (T) => (x) => (x < 30 ? 0 : 3.7418e-16 / (x * 1e-9) ** 5 / (Math.exp(0.014388 / (x * 1e-9 * T)) - 1) / 1e13);
    const top = Math.max(1, f(v.T)(2.898e6 / v.T) * 1.2);
    const ax = g.axes([40, 14, g.W - 12, g.H - 34], [0, 2000], [0, top], { x: 'wavelength (nm)', y: 'intensity' });
    for (let nm = 400; nm < 700; nm += 10)
      g.add(`<rect x="${p1(ax.X(nm))}" y="${p1(ax.top)}" width="${p1(ax.X(10) - ax.X(0) + 0.5)}" height="${p1(ax.b - ax.top)}" fill="${hue(nm)}" opacity=".16"/>`);
    if (v.c)
      g.plot(ax, (x) => (x < 60 ? NaN : (2 * Math.PI * C0 * 1.38e-23 * v.T) / (x * 1e-9) ** 4 / 1e13), 'c4 dash', 0, 2000, 600).text(
        ax.X(1150),
        ax.top + 26,
        'classical: heads for infinity',
        'c4',
        'start',
      );
    if (v.k) g.plot(ax, f(4000), 'mut dash');
    g.plot(ax, f(v.T), 'c2 thick', 0, 2000, 400);
    const p = 2.898e6 / v.T;
    g.line(ax.X(p), ax.Y(f(v.T)(p)), ax.X(p), ax.b, 'c3 dash').text(ax.X(p) + 6, ax.b - 8, `peak ${fx(p, 0)} nm`, 'c3', 'start');
  },
  now(v) {
    return [
      ['Peak wavelength', `${fx(2.898e6 / v.T, 0)} nm`],
      ['Power from each m²', `${sf(SB * v.T ** 4)} W`],
      ['Compared with 4000 K', `${fx((v.T / 4000) ** 4)} ×`],
    ];
  },
  work(v) {
    return [
      `Power for each square metre: $\\sigma T^4=(5.67\\times10^{-8})(${v.T})^4=${sci(SB * v.T ** 4)}$ W m$^{-2}$`,
      'Classical physics said the intensity should keep growing at short wavelengths. That is the **ultraviolet catastrophe**',
      'Planck fixed it by saying energy comes only in lumps, $E=hf$. High-frequency lumps are too expensive, so there are few of them',
    ];
  },
  tries: [
    ['Which side does the classical curve fail on?', { T: 5000, c: true }, 'Short wavelengths, the ultraviolet end. At long wavelengths the two agree.'],
    ['Why does heated metal glow red before it glows white?', { T: 2600 }, 'At low temperatures the peak is in the infrared and only the red end reaches into visible light.'],
  ],
});

lab('bohr', {
  title: 'Fit a wave round the atom',
  about: 'Only orbits where a whole number of waves fits are allowed. In between, the wave does not join up and cancels itself.',
  controls: [['n', 'Number of waves round the orbit', 1, 6, 0.1, 3, '']],
  time: () => 8,
  loop: true,
  draw(g, v, t) {
    const R = Math.min(g.W, g.H) * 0.33;
    const [cx, cy] = [g.W / 2, g.H / 2];
    const ok = Math.abs(v.n - Math.round(v.n)) < 0.01;
    g.circle(cx, cy, R, 'mut dash thin')
      .dot(cx, cy, 6, 'c2')
      .text(cx, cy + 22, 'nucleus', 'mut');
    const A = Math.min(24, R * 0.22) * Math.cos(t * 3);
    for (const [a, cls] of [
      [A, 'c1 thick'],
      [-A, 'c1 faint'],
    ])
      g.poly(
        Array.from({ length: 361 }, (_, i) => {
          const q = rad(i);
          const r = R + a * Math.sin(v.n * q);
          return [cx + r * Math.cos(q), cy - r * Math.sin(q)];
        }),
        cls,
      );
    if (!ok) g.circle(cx + R, cy, 16, 'c4').text(cx + R + 4, cy - 24, 'no join', 'c4');
    g.text(12, 20, ok ? `Allowed: n = ${Math.round(v.n)}` : 'Not allowed', ok ? 'c3 big' : 'c4 big', 'start');
  },
  now(v) {
    const ok = Math.abs(v.n - Math.round(v.n)) < 0.01;
    const n = Math.round(v.n);
    return [
      ['Does it join up?', ok ? 'yes, a stationary wave' : 'no'],
      ['Angular momentum mvr', ok ? `${sf((n * HP) / 2 / Math.PI)} kg m² s⁻¹` : 'no such orbit'],
    ];
  },
  work(v) {
    const n = Math.max(1, Math.round(v.n));
    return [
      `A whole number of waves fits the circumference: $2\\pi r=n\\lambda$, here with $n=${n}$`,
      'De Broglie: $\\lambda=\\dfrac{h}{mv}$. Put it in: $2\\pi r=\\dfrac{nh}{mv}$',
      `So $mvr=\\dfrac{nh}{2\\pi}=${n}\\times\\dfrac{6.63\\times10^{-34}}{2\\pi}=${sci((n * HP) / 2 / Math.PI)}$ kg m$^2$ s$^{-1}$. **Angular momentum is quantised**`,
    ];
  },
  tries: [
    ['Try n = 2.5.', { n: 2.5 }, 'After one lap the wave comes back upside down and cancels. No stationary wave, so no such orbit.'],
    ['In 2πr = nλ, what is n in words?', { n: 4 }, 'The number of **whole wavelengths** that fit round the orbit. This was asked in 2026.'],
  ],
});

lab('uncertain', {
  title: 'You cannot know both',
  about: 'Squeeze the particle into a smaller space and its momentum spreads out.',
  controls: [['x', 'Uncertainty in position Δx', 0.05, 1, 0.01, 0.3, 'nm']],
  draw(g, v) {
    const m = g.H / 2;
    const dp = HP / 4 / Math.PI / (v.x * 1e-9);
    const wave = (y, w, cls, name, u, k) => {
      const A = Math.min(m * 0.42, (m * 0.12) / w ** 0.5);
      g.line(20, y, g.W - 20, y, 'axis')
        .poly(
          Array.from({ length: 241 }, (_, i) => {
            const q = (i / 240 - 0.5) * 2;
            return [g.W / 2 + q * (g.W / 2 - 20), y - A * Math.exp(-(q * q) / (4 * w * w)) * (k ? Math.cos(q * 34) : 1)];
          }),
          cls,
        )
        .text(22, y - m * 0.5, name, 'mut', 'start');
      const s = w * (g.W / 2 - 20);
      const low = k ? y + A + 8 : y + 14;
      g.line(g.W / 2 - s, low, g.W / 2 + s, low, 'c2 thick').text(g.W / 2, low + 18, u, 'c2');
    };
    wave(m * 0.52, v.x * 0.4, 'c1 thick', 'Where it might be', `Δx = ${fx(v.x)} nm`, true);
    wave(m * 1.7, 0.02 / v.x, 'c3 thick', 'What momentum it might have', `Δp ≥ ${sf(dp)} kg m s⁻¹`);
  },
  now(v) {
    const dp = HP / 4 / Math.PI / (v.x * 1e-9);
    return [
      ['Least Δp', `${sf(dp)} kg m s⁻¹`],
      ['For an electron, least Δv', `${sf(dp / ME)} m s⁻¹`],
      ['For a 1 g bead, least Δv', `${sf(dp / 1e-3)} m s⁻¹`],
    ];
  },
  work(v) {
    const dp = HP / 4 / Math.PI / (v.x * 1e-9);
    return [
      `$\\Delta x\\,\\Delta p_x\\ge\\dfrac{h}{4\\pi}$, so $\\Delta p_{min}=\\dfrac{6.63\\times10^{-34}}{4\\pi\\times${sci(v.x * 1e-9)}}=${sci(dp)}$ kg m s$^{-1}$`,
      'This is not about clumsy instruments. It is how nature is: a particle does not **have** an exact position and momentum at once',
    ];
  },
  tries: [
    ['Halve Δx.', { x: 0.15 }, 'The least $\\Delta p$ doubles.'],
    ['Why do we never notice this with a football?', { x: 1 }, 'Look at the 1 g bead: the spread in speed is far too small to measure. $h$ is tiny.'],
  ],
});

lab('helix', {
  title: 'A charge in a magnetic field',
  about: 'The part of the velocity across the field goes round. The part along the field just carries on. Together: a helix.',
  controls: [
    ['a', 'Angle between v and B', 0, 90, 1, 65, '°'],
    ['v', 'Speed', 1, 10, 0.5, 5, '× 10⁶ m s⁻¹'],
    ['B', 'Magnetic induction B', 0.05, 0.5, 0.01, 0.2, 'T'],
    [
      'q',
      'Particle',
      [
        ['p', 'Proton'],
        ['a', 'Alpha particle'],
      ],
      'p',
    ],
  ],
  time: (v) => helixOf(v).T * 1e9 * 4,
  speed: (v) => (helixOf(v).T * 1e9) / 2,
  loop: true,
  draw(g, v, t) {
    const s = helixOf(v);
    const n = 4;
    const k = Math.min((g.H * 0.36) / Math.max(s.r, 0.02), 900);
    const long = Math.max(0.02, s.pitch * n);
    const kz = Math.min(k, (g.W - 120) / long);
    const cy = g.H * 0.5;
    for (const y of [0.14, 0.5, 0.86]) g.arrow(16, g.H * y, g.W - 40, 0, 'mut faint', '');
    g.text(g.W - 10, g.H * 0.14 - 10, 'B', 'mut', 'end');
    const P = (f) => [50 + s.r * k * 0.3 + s.pitch * kz * f + s.r * k * 0.28 * Math.sin(2 * Math.PI * f), cy - s.r * k * Math.cos(2 * Math.PI * f)];
    g.poly(
      Array.from({ length: 401 }, (_, i) => P((n * i) / 400)),
      'c1',
    );
    const f = clamp(t / (s.T * 1e9), 0, n);
    const [x, y] = P(f);
    g.dot(x, y, 7, 'c2').arrow(x, y, 0, clamp(cy - y, -40, 40), 'c3', Math.abs(cy - y) > 20 ? 'F' : '');
    g.text(12, 20, v.a === 0 ? 'Straight along the field: no force' : v.a === 90 ? 'A circle' : 'A helix', 'big', 'start');
  },
  now(v) {
    const s = helixOf(v);
    return [
      ['v across the field', `${sf(s.vp)} m s⁻¹`],
      ['v along the field', `${sf(s.vl)} m s⁻¹`],
      ['Radius', `${fx(s.r, 3)} m`],
      ['Time for one turn', `${sf(s.T)} s`],
      ['Pitch', `${fx(s.pitch, 3)} m`],
    ];
  },
  work(v) {
    const s = helixOf(v);
    return [
      `Split the velocity: $v\\sin\\theta=${sci(s.vp)}$ (goes round) and $v\\cos\\theta=${sci(s.vl)}$ (carries on)`,
      `$\\dfrac{m(v\\sin\\theta)^2}{r}=q(v\\sin\\theta)B$, so $r=\\dfrac{mv\\sin\\theta}{qB}=${sci(s.r)}$ m`,
      `$T=\\dfrac{2\\pi r}{v\\sin\\theta}=\\dfrac{2\\pi m}{qB}=${sci(s.T)}$ s, and pitch $=v\\cos\\theta\\times T=${sci(s.pitch)}$ m`,
    ];
  },
  tries: [
    ['Double the speed. Does each turn take longer?', { v: 10, a: 65, B: 0.2 }, 'No. The circle is twice as big but it goes twice as fast. $T=\\dfrac{2\\pi m}{qB}$ has no $v$.'],
    ['Does the magnetic force speed the particle up?', { a: 90, v: 5, B: 0.2 }, 'Never. It is always at right angles to the motion, so it does no work. It only turns it.'],
    ['Swap the proton for an alpha.', { q: 'a', a: 90, v: 5, B: 0.2 }, 'Four times the mass, twice the charge: twice the radius.'],
  ],
});
function helixOf(v) {
  const [m, q] = v.q === 'p' ? [MP, QE] : [6.645e-27, 2 * QE];
  const u = v.v * 1e6;
  const vp = u * Math.sin(rad(v.a));
  const vl = u * Math.cos(rad(v.a));
  const T = (2 * Math.PI * m) / (q * v.B);
  return { vp: v.a === 0 ? 0 : vp, vl: v.a === 90 ? 0 : vl, r: (m * vp) / (q * v.B), T, pitch: v.a === 90 ? 0 : vl * T };
}

lab('shm', {
  title: 'SHM is a circle seen from the side',
  about: 'The orange dot goes round steadily. Its shadow, the blue one, moves with SHM.',
  controls: [
    ['A', 'Amplitude A', 0.05, 0.5, 0.01, 0.3, 'm'],
    ['T', 'Period T', 1, 8, 0.25, 4, 's'],
    ['m', 'Mass', 0.1, 2, 0.1, 0.5, 'kg'],
    ['d', 'Damping', 0, 2, 0.05, 0, ''],
  ],
  toggles: [
    ['c', 'Show the circle', true],
    ['va', 'Velocity and acceleration', true],
  ],
  time: (v) => v.T * 3,
  loop: true,
  draw(g, v, t) {
    const s = shmOf(v);
    const R = Math.min(g.W * 0.17, g.H * 0.36);
    const cx = R + 16;
    const cy = g.H * 0.46;
    const k = R / 0.5;
    const y = s.y(t);
    if (v.c && v.d === 0) {
      const q = s.w * t;
      g.circle(cx, cy, v.A * k, 'mut dash')
        .line(cx, cy, cx + v.A * k * Math.cos(q), cy - v.A * k * Math.sin(q), 'c2 thin')
        .dot(cx + v.A * k * Math.cos(q), cy - v.A * k * Math.sin(q), 6, 'c2')
        .line(cx + v.A * k * Math.cos(q), cy - v.A * k * Math.sin(q), cx, cy - y * k, 'mut dash thin');
    }
    g.line(cx, cy - R, cx, cy + R, 'mut thin').line(cx - 12, cy, cx + 12, cy, 'mut');
    if (v.va) {
      g.arrow(cx, cy - y * k, 0, clamp(-s.v(t) * 60, -70, 70), 'c3', 'v').arrow(cx - 14, cy - y * k, 0, clamp(-s.a(t) * 40, -70, 70), 'c4', 'a');
    }
    g.dot(cx, cy - y * k, 9, 'c1');
    const x0 = cx + R + 26;
    const ax = { X: (q) => x0 + ((g.W - 12 - x0) * q) / (v.T * 3) };
    g.line(x0, cy, g.W - 10, cy, 'axis')
      .line(x0, cy - R, x0, cy + R, 'axis')
      .text(g.W - 10, cy + 16, 'time', 'mut', 'end')
      .text(x0 + 6, cy - R + 4, 'y', 'mut', 'start');
    g.poly(
      Array.from({ length: 241 }, (_, i) => {
        const q = (v.T * 3 * i) / 240;
        return [ax.X(q), cy - s.y(q) * k];
      }),
      'c1',
    ).dot(ax.X(t), cy - y * k, 5, 'c1');
    if (v.d) g.text(g.W / 2, g.H - 8, s.words, 'c2');
  },
  now(v, t) {
    const s = shmOf(v);
    return [
      ['ω', `${fx(s.w)} rad s⁻¹`],
      ['Displacement y', `${fx(s.y(t), 3)} m`],
      ['Velocity', `${fx(s.v(t), 3)} m s⁻¹`],
      ['Acceleration', `${fx(s.a(t), 3)} m s⁻²`],
    ];
  },
  bars(v, t) {
    const s = shmOf(v);
    const E = 0.5 * v.m * s.w ** 2 * v.A ** 2;
    const p = 0.5 * v.m * s.w ** 2 * s.y(t) ** 2;
    const kE = 0.5 * v.m * s.v(t) ** 2;
    const J = (q) => (q < 0.01 ? `${fx(q * 1000, 1)} mJ` : `${fx(q, 3)} J`);
    return [
      ['Kinetic', kE, 'c3', J(kE)],
      ['Potential', p, 'c1', J(p)],
      ['Lost', Math.max(0, E - p - kE), 'mut', J(Math.max(0, E - p - kE))],
    ].slice(0, v.d ? 3 : 2);
  },
  work(v) {
    const s = shmOf(v);
    return [
      `$\\omega=\\dfrac{2\\pi}{T}=\\dfrac{2\\pi}{${tx(v.T)}}=${tx(s.w)}$ rad s$^{-1}$`,
      `$y=A\\sin\\omega t$, so $v=A\\omega\\cos\\omega t$ and $a=-A\\omega^2\\sin\\omega t=-\\omega^2y$. **That minus sign is the definition of SHM**`,
      `Greatest speed, in the middle: $\\omega A=${tx(s.w * v.A, 3)}$ m s$^{-1}$. Greatest acceleration, at the ends: $\\omega^2A=${tx(s.w ** 2 * v.A, 3)}$ m s$^{-2}$`,
      `$v=\\pm\\omega\\sqrt{A^2-y^2}$, and total energy $\\tfrac12m\\omega^2A^2=${sci(0.5 * v.m * s.w ** 2 * v.A ** 2)}$ J`,
    ];
  },
  tries: [
    [
      'Pause where the speed is greatest. What is the acceleration there?',
      { A: 0.3, T: 4, d: 0 },
      'Zero. In the middle there is no displacement, so $a=-\\omega^2y=0$. At the ends it is the other way round.',
    ],
    [
      'Double the amplitude. What happens to the period and the energy?',
      { A: 0.5, T: 4, d: 0 },
      'The period does not change. The energy goes with $A^2$, so doubling $A$ makes it four times bigger.',
    ],
    ['Turn the damping up slowly.', { A: 0.5, T: 4, d: 0.3 }, 'The amplitude shrinks with time. Damping of 1 here is **critical**: back to rest in the shortest time without swinging past.'],
  ],
});
function shmOf(v) {
  const w = (2 * Math.PI) / v.T;
  const A = v.A;
  const z = v.d;
  if (z === 0) return { w, y: (t) => A * Math.sin(w * t), v: (t) => A * w * Math.cos(w * t), a: (t) => -A * w * w * Math.sin(w * t), words: '' };
  let y;
  if (z < 0.999) {
    const q = w * Math.sqrt(1 - z * z);
    y = (t) => A * Math.exp(-z * w * t) * (Math.cos(q * t) + ((z * w) / q) * Math.sin(q * t));
  } else if (z < 1.001) y = (t) => A * (1 + w * t) * Math.exp(-w * t);
  else {
    const q = w * Math.sqrt(z * z - 1);
    const [a, b] = [-z * w + q, -z * w - q];
    y = (t) => (A * (b * Math.exp(a * t) - a * Math.exp(b * t))) / (b - a);
  }
  const h = 1e-4;
  const u = (t) => (y(t + h) - y(t - h)) / 2 / h;
  return {
    w,
    y,
    v: (t) => (t === 0 ? 0 : u(t)),
    a: (t) => -w * w * y(t) - 2 * z * w * (t === 0 ? 0 : u(t)),
    words: z < 0.999 ? 'Underdamped: it swings, less each time' : z < 1.001 ? 'Critically damped: the quickest way back without swinging past' : 'Overdamped: it creeps back slowly',
  };
}

lab('waves', {
  title: 'Travelling and stationary waves',
  about: 'Pick two points on the wave and see how far out of step they are. Then add a reflection.',
  controls: [
    ['f', 'Frequency', 0.2, 1, 0.05, 0.4, 'Hz'],
    ['l', 'Wavelength', 1, 6, 0.25, 4, 'm'],
    ['A', 'Amplitude', 0.2, 1, 0.1, 0.8, 'm'],
    ['x', 'Second point, from the first', 0, 6, 0.1, 1, 'm'],
    [
      'k',
      'Waves',
      [
        ['r', 'One, to the right'],
        ['l', 'One, to the left'],
        ['s', 'Both together: stationary'],
      ],
      'r',
    ],
  ],
  time: (v) => 4 / v.f,
  loop: true,
  draw(g, v, t) {
    const ax = { X: (x) => 14 + ((g.W - 28) * x) / 12, k: (g.H * 0.36) / (v.k === 's' ? 2 : 1.1) };
    const cy = g.H * 0.46;
    const y = (x) => waveAt(v, x, t);
    g.line(14, cy, g.W - 14, cy, 'axis');
    const pl = (f, c) =>
      g.poly(
        Array.from({ length: 241 }, (_, i) => [ax.X(i / 20), cy - f(i / 20) * ax.k]),
        c,
      );
    if (v.k === 's') {
      pl((x) => waveAt({ ...v, k: 'r' }, x, t), 'c3 dash thin');
      pl((x) => waveAt({ ...v, k: 'l' }, x, t), 'c4 dash thin');
      for (let n = 0; (n * v.l) / 2 <= 12; n++) g.dot(ax.X((n * v.l) / 2), cy, 4, 'mut');
      g.text(14, g.H - 10, 'grey dots are nodes: they never move', 'mut', 'start');
    }
    pl(y, 'c1 thick');
    for (const [x, c, n] of [
      [3, 'c2', 'P'],
      [3 + v.x, 'c3', 'Q'],
    ])
      g.line(ax.X(x), cy, ax.X(x), cy - y(x) * ax.k, `${c} thin`)
        .dot(ax.X(x), cy - y(x) * ax.k, 6, c)
        .text(ax.X(x), cy + g.H * 0.36 + 14, n, c);
  },
  now(v) {
    const p = (2 * Math.PI * v.x) / v.l;
    return [
      ['Speed v = fλ', v.k === 's' ? 'the pattern does not travel' : `${fx(v.f * v.l)} m s⁻¹`],
      ['Phase difference', v.k === 's' ? '0 or π: in step, or opposite' : `${fx(p)} rad`],
      ['In wavelengths', `${fx(v.x / v.l)} λ`],
      ['Nodes are apart by', v.k === 's' ? `${fx(v.l / 2)} m` : 'no nodes'],
    ];
  },
  work(v) {
    const e = `y=${tx(v.A)}\\sin2\\pi\\left(${tx(v.f)}t${v.k === 'l' ? '+' : '-'}\\dfrac{x}{${tx(v.l)}}\\right)`;
    if (v.k === 's')
      return [
        'Two waves with the same $f$, $\\lambda$ and $A$ going opposite ways',
        `They are always opposite at the **nodes** (cancel) and always in step at the **antinodes** (double). Nodes are $\\tfrac{\\lambda}{2}=${tx(v.l / 2, 3)}$ m apart`,
      ];
    return [
      `$${e}$. A minus sign goes to the right, a plus sign goes to the left`,
      `$\\phi=\\dfrac{2\\pi x}{\\lambda}=\\dfrac{2\\pi\\times${tx(v.x)}}{${tx(v.l)}}=${tx((2 * Math.PI * v.x) / v.l)}$ rad`,
      'If energy is lost on reflection the amplitude is smaller: $E=kA^2$, so half the energy means $A\\div\\sqrt2$',
    ];
  },
  tries: [
    ['Put Q exactly half a wavelength from P.', { x: 2, l: 4, k: 'r' }, 'Out of phase, $\\pi$ rad: one is up when the other is down.'],
    [
      'In the stationary wave, do all points have the same amplitude?',
      { k: 's', l: 4, x: 1 },
      'No. Zero at a node, greatest at an antinode. In a travelling wave every point has the same amplitude.',
    ],
  ],
});
function waveAt(v, x, t) {
  const a = v.A * Math.sin(2 * Math.PI * (v.f * t - x / v.l));
  const b = v.A * Math.sin(2 * Math.PI * (v.f * t + x / v.l));
  return v.k === 'r' ? a : v.k === 'l' ? b : a - b;
}

lab('film', {
  title: 'Colours in a thin film',
  about: 'Light bounces off the top and off the bottom. The bottom one goes further, and that decides whether they add or cancel.',
  controls: [
    ['d', 'Thickness', 20, 600, 5, 100, 'nm'],
    ['n', 'Refractive index of the film', 1.2, 1.8, 0.01, 1.38, ''],
    ['l', 'Wavelength in air', 400, 700, 10, 550, 'nm'],
    [
      'k',
      'What it is',
      [
        ['coat', 'Coating on glass (n = 1.9)'],
        ['soap', 'Soap film in air'],
      ],
      'coat',
    ],
  ],
  draw(g, v) {
    const s = filmOf(v);
    const y1 = g.H * 0.4;
    const y2 = y1 + 34 + v.d * 0.14;
    const col = hue(v.l);
    g.rect(0, y1, g.W, y2 - y1, 'c1 wash')
      .rect(0, y2, g.W, g.H - y2, v.k === 'coat' ? 'mut wash' : 'none')
      .text(12, y1 + 18, `film, n = ${fx(v.n)}`, 'c1', 'start')
      .text(12, y2 + 20, v.k === 'coat' ? 'glass' : 'air', 'mut', 'start')
      .text(12, 20, 'air', 'mut', 'start');
    const x = g.W * 0.42;
    const ray = (a, b, c, d, w = 2.5) => g.add(`<line x1="${p1(a)}" y1="${p1(b)}" x2="${p1(c)}" y2="${p1(d)}" stroke="${col}" stroke-width="${w}"/>`);
    ray(x - 70, 26, x, y1);
    ray(x, y1, x + 70, 26);
    ray(x, y1, x + 18, y2);
    ray(x + 18, y2, x + 36, y1);
    ray(x + 36, y1, x + 106, 26);
    g.text(x + 62, 18, '1', 'ink').text(x + 112, 18, '2', 'ink');
    const cy = g.H * 0.82;
    const w = g.W - 40;
    const wave = (ph, c, A) =>
      g.poly(
        Array.from({ length: 161 }, (_, i) => [20 + (w * i) / 160, cy - A * Math.sin((i / 160) * 6 * Math.PI + ph)]),
        c,
      );
    wave(0, 'c2 thin', 15);
    wave(s.phase, 'c3 thin', 15);
    g.poly(
      Array.from({ length: 161 }, (_, i) => {
        const q = (i / 160) * 6 * Math.PI;
        return [20 + (w * i) / 160, cy - 15 * (Math.sin(q) + Math.sin(q + s.phase))];
      }),
      'ink thick',
    );
    g.text(20, g.H - 6, 'white: rays 1 and 2 added together', 'mut', 'start');
  },
  now(v) {
    const s = filmOf(v);
    return [
      ['Optical path difference 2nd', `${fx(s.opd, 0)} nm`],
      ['In wavelengths', `${fx(s.opd / v.l)} λ`],
      ['Phase changes of π', v.k === 'coat' ? 'both rays: they balance' : 'only the top ray'],
      ['Brightness of the reflection', `${fx(s.I * 100, 0)}% of the most`],
    ];
  },
  work(v) {
    const s = filmOf(v);
    const m = v.l / 4 / v.n;
    return [
      'Light reflecting off something with a **higher** refractive index is flipped: a phase change of $\\pi$',
      v.k === 'coat' ? 'Here both rays are flipped, so the flips do not matter' : 'Here only the top ray is flipped, so they start half a wavelength out',
      v.k === 'coat'
        ? `To cancel, ray 2 must go half a wavelength further: $2nd=\\tfrac{\\lambda}{2}$, so $d=\\dfrac{\\lambda}{4n}=\\dfrac{${v.l}}{4\\times${tx(v.n)}}=${tx(m, 1)}$ nm`
        : `For a bright reflection: $2nd=\\left(m+\\tfrac12\\right)\\lambda$. The thinnest is $d=\\dfrac{\\lambda}{4n}=${tx(m, 1)}$ nm`,
      `At ${v.d} nm: $2nd=2\\times${tx(v.n)}\\times${v.d}=${tx(s.opd, 0)}$ nm`,
    ];
  },
  tries: [
    ['Find the thinnest coating that kills the reflection of 550 nm light.', { k: 'coat', d: 100, n: 1.38, l: 550 }, 'About 100 nm: $d=\\dfrac{\\lambda}{4n}$.'],
    ['Now shine 420 nm at the same coating.', { k: 'coat', d: 100, n: 1.38, l: 420 }, 'Some gets reflected. The coating is right for one colour only, so camera lenses look purple.'],
    ['Same thickness, but a soap film.', { k: 'soap', d: 100, n: 1.38, l: 550 }, 'It turns bright. Only one ray is flipped now, so the rule swaps round.'],
  ],
});
function filmOf(v) {
  const opd = 2 * v.n * v.d;
  const phase = (2 * Math.PI * opd) / v.l + (v.k === 'soap' ? Math.PI : 0);
  return { opd, phase, I: Math.cos(phase / 2) ** 2 };
}

lab('fringes', {
  title: 'Fringes from two slits, or from a wedge',
  about: 'Watch how the gap between the lines changes.',
  controls: [
    [
      'k',
      'Set-up',
      [
        ['y', "Young's slits"],
        ['w', 'Thin wedge of air'],
      ],
      'y',
    ],
    ['l', 'Wavelength', 400, 700, 10, 630, 'nm'],
    ['d', 'Slit separation, or wire thickness', 0.02, 0.5, 0.01, 0.2, 'mm'],
    ['D', 'Distance to the screen', 0.5, 5, 0.1, 2, 'm'],
    ['L', 'Length of the wedge', 20, 150, 5, 75, 'mm'],
  ],
  draw(g, v) {
    const s = fringe(v);
    const col = hue(v.l);
    const w = g.W - 24;
    const span = v.k === 'y' ? 60 : 4;
    const n = Math.min(400, Math.floor(w / 1.5));
    const y = g.H * 0.52;
    const h = g.H * 0.34;
    for (let i = 0; i < n; i++) {
      const x = (i / n - (v.k === 'y' ? 0.5 : 0)) * span;
      const I = v.k === 'y' ? Math.cos((Math.PI * x) / s) ** 2 : Math.sin((Math.PI * x) / s) ** 2;
      g.add(`<rect x="${p1(12 + (w * i) / n)}" y="${p1(y)}" width="${p1(w / n + 0.6)}" height="${p1(h)}" fill="${col}" opacity="${I.toFixed(2)}"/>`);
    }
    g.text(12, y + h + 18, `${span} mm across`, 'mut', 'start');
    const m = v.k === 'y' ? g.W / 2 : 12;
    const px = (s / span) * w;
    if (px < w) g.line(m, y - 10, m + px, y - 10, 'c2 thick').text(m + px / 2, y - 17, `Δx = ${fx(s, s < 1 ? 3 : 1)} mm`, 'c2');
    if (v.k === 'y') {
      const a = 10 + v.d * 40;
      const cy = g.H * 0.2;
      g.line(24, cy - 30, 24, cy - a / 2 - 3, 'ink thick')
        .line(24, cy - a / 2 + 3, 24, cy + a / 2 - 3, 'ink thick')
        .line(24, cy + a / 2 + 3, 24, cy + 30, 'ink thick');
      const X = 60 + (v.D * (g.W - 110)) / 5;
      g.line(X, cy - 34, X, cy + 34, 'mut thick')
        .line(24, cy - a / 2, X, cy, 'c3 thin')
        .line(24, cy + a / 2, X, cy, 'c3 thin')
        .text((24 + X) / 2, cy + 42, 'D', 'mut');
    } else {
      const cy = g.H * 0.26;
      const X = 40 + ((g.W - 80) * v.L) / 150;
      const t = 6 + v.d * 50;
      g.line(30, cy, X, cy, 'c1 thick')
        .line(30, cy, X, cy - t, 'c1 thick')
        .dot(X, cy - t / 2, Math.max(3, t / 2 - 2), 'c2')
        .text(X + 12, cy - t / 2 + 4, 'wire', 'c2', 'start')
        .text((30 + X) / 2, cy + 18, 'l', 'mut');
    }
  },
  now(v) {
    const s = fringe(v);
    return [
      ['Fringe separation Δx', `${fx(s, s < 1 ? 3 : 2)} mm`],
      ['20 gaps measure', `${fx(20 * s, 1)} mm`],
    ];
  },
  work(v) {
    const s = fringe(v) / 1000;
    return v.k === 'y'
      ? [
          `$\\Delta x=\\dfrac{\\lambda D}{d}=\\dfrac{${v.l}\\times10^{-9}\\times${tx(v.D)}}{${tx(v.d)}\\times10^{-3}}=${sci(s)}$ m`,
          'This splits the **wave front** in two (division of wavefront)',
          'A bright line is where the waves arrive in phase. They must also be coherent',
        ]
      : [
          `$\\Delta x=\\dfrac{\\lambda l}{2d}=\\dfrac{${v.l}\\times10^{-9}\\times${v.L}\\times10^{-3}}{2\\times${tx(v.d)}\\times10^{-3}}=${sci(s)}$ m`,
          'The 2 is there because light crosses the gap **twice**',
          'This splits the light by partial reflection (division of amplitude)',
        ];
  },
  tries: [
    ['Swap red light for blue.', { k: 'y', l: 450, d: 0.2, D: 2 }, 'The lines move closer together: $\\Delta x\\propto\\lambda$.'],
    [
      'You want a more certain value for Δx. What helps?',
      { k: 'y', l: 630, d: 0.1, D: 5 },
      'Move the screen further away, and measure across **many** gaps. Both make the percentage uncertainty smaller.',
    ],
    ['Use a thicker wire in the wedge.', { k: 'w', d: 0.1, L: 75, l: 630 }, 'A steeper wedge, so the lines are closer together.'],
  ],
});
function fringe(v) {
  return v.k === 'y' ? ((v.l * 1e-9 * v.D) / (v.d * 1e-3)) * 1000 : ((v.l * 1e-9 * v.L * 1e-3) / (2 * v.d * 1e-3)) * 1000;
}

lab('polar', {
  title: 'Polaroids and reflected light',
  about: 'A polaroid lets through one direction of vibration. Reflection at one special angle does the same.',
  controls: [
    ['q', 'Turn the second polaroid', 0, 360, 5, 30, '°'],
    ['i', 'Angle of incidence on the surface', 0, 85, 1, 40, '°'],
    ['n', 'Refractive index', 1.3, 2.4, 0.01, 1.5, ''],
  ],
  draw(g, v) {
    const m = g.H * 0.46;
    const I = Math.cos(rad(v.q)) ** 2;
    const r = Math.min(38, g.W / 10);
    const y = m * 0.5;
    const at = [g.W * 0.2, g.W * 0.5, g.W * 0.82];
    g.line(8, y, at[2] - r, y, 'c2 dash');
    [0, 1].forEach((i) => {
      g.circle(at[i], y, r, 'c1 wash');
      const a = rad(90 - (i ? v.q : 0));
      g.line(at[i] - r * Math.cos(a), y + r * Math.sin(a), at[i] + r * Math.cos(a), y - r * Math.sin(a), 'c1 thick');
    });
    g.add(`<circle cx="${p1(at[2])}" cy="${p1(y)}" r="${p1(r)}" fill="#ffd98a" opacity="${(0.04 + 0.96 * I).toFixed(2)}"/>`)
      .circle(at[2], y, r, 'mut')
      .text(at[2], y + r + 16, 'what you see', 'mut')
      .text(at[1], y + r + 16, `turned ${v.q}°`, 'mut');
    const s = brew(v);
    const py = g.H * 0.8;
    const px = g.W / 2;
    const L = g.H * 0.3;
    g.rect(0, py, g.W, g.H - py, 'c3 pale')
      .line(0, py, g.W, py, 'c3')
      .line(px, py - L, px, g.H, 'mut dash thin');
    const a = rad(v.i);
    g.arrow(px - L * Math.sin(a), py - L * Math.cos(a), L * Math.sin(a), L * Math.cos(a), 'c2', '').arrow(px, py, L * Math.sin(a), -L * Math.cos(a), 'c4', '');
    const b = rad(s.r);
    g.arrow(px, py, (g.H - py) * Math.tan(b), g.H - py - 4, 'c1', '');
    if (Math.abs(v.i - s.ip) < 0.8) g.text(px, m + 6, 'Brewster: the reflected light is plane polarised', 'c4 big');
  },
  now(v) {
    const s = brew(v);
    return [
      ['Through the second polaroid', `${fx(100 * Math.cos(rad(v.q)) ** 2, 0)}% of the light`],
      ['Brewster angle', `${fx(s.ip, 1)}°`],
      ['Reflected ray to refracted ray', `${fx(180 - v.i - s.r, 1)}°`],
    ];
  },
  work(v) {
    const s = brew(v);
    return [
      '**Plane polarised** light vibrates in one plane only',
      `$n=\\tan i_p$, so $i_p=\\tan^{-1}${tx(v.n)}=${tx(s.ip, 1)}\\degree$`,
      'At that angle the reflected and refracted rays are at 90° to each other. This is where the formula comes from: $\\sin r=\\sin(90\\degree-i_p)=\\cos i_p$',
    ];
  },
  tries: [
    ['Turn the second polaroid all the way round. How often does it go dark?', { q: 90 }, 'Twice, at 90° and 270°. If the brightness did not change at all, the light was not polarised.'],
    ['Why do polarising sunglasses cut the glare off water?', { i: 53, n: 1.33, q: 90 }, 'Glare is reflected light, mostly polarised one way. The glasses block exactly that direction.'],
  ],
});
function brew(v) {
  return { ip: deg(Math.atan(v.n)), r: deg(Math.asin(Math.sin(rad(v.i)) / v.n)) };
}

lab('charges', {
  title: 'Field and potential near two charges',
  about: 'Arrows add as arrows. Potentials add as plain numbers. So the field can be zero where the potential is not.',
  controls: [
    ['q1', 'Left charge', -5, 5, 1, 4, 'nC'],
    ['q2', 'Right charge', -5, 5, 1, -4, 'nC'],
    ['x', 'Test point: across', -0.5, 0.5, 0.02, 0, 'm'],
    ['y', 'Test point: up', -0.3, 0.3, 0.02, 0.2, 'm'],
  ],
  toggles: [['l', 'Field lines', true]],
  draw(g, v) {
    const k = Math.min(g.W / 1.15, g.H / 0.8);
    const P = (x, y) => [g.W / 2 + x * k, g.H / 2 - y * k];
    if (v.l)
      for (const [q, x] of [
        [v.q1, -0.25],
        [v.q2, 0.25],
      ]) {
        const n = Math.abs(q) * 2;
        const s = Math.sign(q);
        for (let i = 0; i < n; i++) {
          let [a, b] = [x + 0.02 * Math.cos((2 * Math.PI * (i + 0.5)) / n), 0.02 * Math.sin((2 * Math.PI * (i + 0.5)) / n)];
          if (v.q1 * v.q2 < 0 && (Math.abs(q) < Math.max(Math.abs(v.q1), Math.abs(v.q2)) || (v.q1 === -v.q2 && q < 0))) break;
          /* the lines of the bigger charge already end on this one */ const p = [P(a, b)];
          for (let j = 0; j < 400; j++) {
            const E = fieldAt(v, a, b);
            const m = Math.hypot(E.x, E.y);
            if (!(m > 1e-6)) break;
            a += (s * 0.006 * E.x) / m;
            b += (s * 0.006 * E.y) / m;
            if (Math.abs(a) > 0.8 || Math.abs(b) > 0.6 || Math.hypot(a + 0.25, b) < 0.018 || Math.hypot(a - 0.25, b) < 0.018) break;
            p.push(P(a, b));
          }
          g.poly(p, 'mut thin');
          const h = p[Math.min(p.length - 1, 14)];
          const h0 = p[Math.min(p.length - 2, 12)];
          if (h0 && h) {
            const L = Math.hypot(h[0] - h0[0], h[1] - h0[1]) || 1;
            g.arrow(h0[0], h0[1], ((h[0] - h0[0]) / L) * 9 * s, ((h[1] - h0[1]) / L) * 9 * s, 'mut', '');
          }
        }
      }
    for (const [q, x] of [
      [v.q1, -0.25],
      [v.q2, 0.25],
    ])
      if (q) {
        const [a, b] = P(x, 0);
        g.dot(a, b, 11, q > 0 ? 'c2' : 'c1').text(a, b + 5, q > 0 ? '+' : '−', 'dark big');
      }
    const E = fieldAt(v, v.x, v.y);
    const [px, py] = P(v.x, v.y);
    const z = 60 / Math.max(300, Math.hypot(E.x1, E.y1), Math.hypot(E.x2, E.y2));
    g.arrow(px, py, E.x1 * z, -E.y1 * z, 'c3 faint', '')
      .arrow(px, py, E.x2 * z, -E.y2 * z, 'c3 faint', '')
      .arrow(px, py, E.x * z, -E.y * z, 'c4', 'E')
      .dot(px, py, 5);
  },
  now(v) {
    const E = fieldAt(v, v.x, v.y);
    return [
      ['Field strength E', `${sf(Math.hypot(E.x, E.y))} N C⁻¹`],
      ['Potential V', `${fx(E.V, 1)} V`],
      ['From the left charge', `${fx(E.V1, 1)} V`],
      ['From the right charge', `${fx(E.V2, 1)} V`],
    ];
  },
  work(v) {
    const E = fieldAt(v, v.x, v.y);
    return [
      `Distances: $r_1=${tx(E.r1, 3)}$ m and $r_2=${tx(E.r2, 3)}$ m`,
      `$V=\\dfrac{Q_1}{4\\pi\\varepsilon_0r_1}+\\dfrac{Q_2}{4\\pi\\varepsilon_0r_2}=${tx(E.V1, 1)}+(${tx(E.V2, 1)})=${tx(E.V, 1)}$ V. **Signs stay in.** No directions`,
      `$E=\\dfrac{Q}{4\\pi\\varepsilon_0r^2}$ for each: ${sf(Math.hypot(E.x1, E.y1))} and ${sf(Math.hypot(E.x2, E.y2))} N C⁻¹, then add them **as arrows**: ${sf(Math.hypot(E.x, E.y))} N C⁻¹`,
    ];
  },
  tries: [
    ['Two equal positive charges, exactly half way. What are E and V?', { q1: 4, q2: 4, x: 0, y: 0 }, 'E is zero: equal and opposite arrows. V is **not** zero: two positive numbers add.'],
    ['Equal and opposite charges, half way.', { q1: 4, q2: -4, x: 0, y: 0 }, 'The other way round. V is zero but E is large, pointing from plus to minus.'],
    ['Half way, double one charge. Where does the zero-field point go?', { q1: 5, q2: 2, x: 0.06, y: 0 }, 'Towards the smaller charge, where being closer makes up for being weaker.'],
  ],
});
function fieldAt(v, x, y) {
  const K = 1 / (4 * Math.PI * EPS0);
  const one = (q, x0) => {
    const dx = x - x0;
    const r = Math.max(0.012, Math.hypot(dx, y));
    const e = (K * q * 1e-9) / r ** 2;
    return [(e * dx) / r, (e * y) / r, (K * q * 1e-9) / r, r];
  };
  const a = one(v.q1, -0.25);
  const b = one(v.q2, 0.25);
  return { x: a[0] + b[0], y: a[1] + b[1], x1: a[0], y1: a[1], x2: b[0], y2: b[1], V1: a[2], V2: b[2], V: a[2] + b[2], r1: a[3], r2: b[3] };
}

lab('plates', {
  title: 'Steer an electron beam',
  about: 'The electric force and the magnetic force pull opposite ways. At one speed they balance and the beam goes straight.',
  controls: [
    ['V', 'Voltage across the plates', 0, 2000, 50, 1000, 'V'],
    ['d', 'Gap between the plates', 1, 5, 0.5, 2, 'cm'],
    ['B', 'Magnetic induction', 0, 5, 0.1, 0, 'mT'],
    ['v', 'Speed of the electrons', 1, 6, 0.1, 3, '× 10⁷ m s⁻¹'],
  ],
  draw(g, v) {
    const s = beamRun(v);
    const x0 = 40;
    const x1 = g.W * 0.72;
    const cy = g.H / 2;
    const h = Math.min(g.H * 0.34, 34 + v.d * 14);
    const k = (x1 - x0) / 0.06;
    const ky = h / (v.d / 100 / 2);
    g.rect(x0, cy - h - 8, x1 - x0, 8, 'c2 fill', 2)
      .rect(x0, cy + h, x1 - x0, 8, 'c1 fill', 2)
      .text(x1 + 8, cy - h, `+${v.V} V`, 'c2', 'start')
      .text(x1 + 8, cy + h + 8, '0 V', 'c1', 'start');
    for (let i = 1; i < 6; i++) {
      const x = x0 + ((x1 - x0) * i) / 6;
      if (v.V) g.arrow(x, cy - h + 6, 0, 2 * h - 14, 'mut faint', '');
      if (v.B) g.text(x + 12, cy + 26, '×', 'c3 big').text(x + 12, cy - 18, '×', 'c3 big');
    }
    const p = [[8, cy]];
    let hit = false;
    let last = null;
    for (let i = 0; i <= 80; i++) {
      const q = s.pts[i];
      if (!q) break;
      if (Math.abs(q[1]) > v.d / 200) {
        hit = true;
        break;
      }
      p.push([x0 + q[0] * k, cy - q[1] * ky]);
      last = q;
    }
    if (!hit && last) {
      const slope = (last[3] / last[2]) * (ky / k);
      p.push([g.W - 6, cy - last[1] * ky - slope * (g.W - 6 - x1)]);
    }
    g.poly(p, 'c4 thick');
    g.text(
      12,
      20,
      hit
        ? 'It hits a plate'
        : Math.abs(s.net) < 0.02 * Math.max(s.FE, s.FB, 1e-20)
          ? 'The forces balance: straight through'
          : s.net > 0
            ? 'Bends towards the + plate'
            : 'Bends away from the + plate',
      'big',
      'start',
    );
  },
  now(v) {
    const s = beamRun(v);
    return [
      ['Field between the plates', `${sf(s.E)} V m⁻¹`],
      ['Electric force', `${sf(s.FE)} N`],
      ['Magnetic force', `${sf(s.FB)} N`],
      ['Speed that goes straight', v.B ? `${sf(s.E / (v.B / 1000))} m s⁻¹` : 'needs a magnetic field'],
    ];
  },
  work(v) {
    const s = beamRun(v);
    return [
      `Uniform field: $E=\\dfrac Vd=\\dfrac{${v.V}}{${tx(v.d / 100, 3)}}=${sci(s.E)}$ V m$^{-1}$`,
      `$F=QE=1.60\\times10^{-19}\\times${sci(s.E)}=${sci(s.FE)}$ N and $F=qvB=${sci(s.FB)}$ N`,
      'Straight through when $qvB=QE$, so $v=\\dfrac EB$. The charge cancels',
      'With only the electric force the path is like a **projectile**: steady along, accelerating across',
    ];
  },
  tries: [
    ['With 1000 V and 2 cm, find the B that sends 3 × 10⁷ m s⁻¹ straight on.', { V: 1000, d: 2, B: 1.7, v: 3 }, 'About 1.7 mT: $B=\\dfrac Ev=\\dfrac{5\\times10^4}{3\\times10^7}$.'],
    ['Now send in slower electrons.', { V: 1000, d: 2, B: 1.7, v: 2 }, 'The magnetic force needs speed, so it is weaker now. The electric one wins.'],
  ],
});
function beamRun(v) {
  const E = v.V / (v.d / 100);
  const B = v.B / 1000;
  const u = v.v * 1e7;
  const FE = QE * E;
  const FB = QE * u * B;
  const f = (_t, [, , a, b]) => [a, b, (QE * B * b) / ME, (QE * (E - a * B)) / ME];
  let y = [0, 0, u, 0];
  const pts = [y];
  const dt = 0.06 / u / 80;
  for (let i = 0; i < 80; i++) {
    y = follow(f, y, dt, 2);
    pts.push(y);
  }
  return { E, FE, FB, net: FE - FB, pts };
}

lab('motor', {
  title: 'A coil in a magnetic field',
  about: 'Follow the two sides of the coil. The twist is greatest when the coil lies flat along the field.',
  controls: [
    ['q', 'Angle of the coil to the field', 0, 360, 5, 30, '°'],
    ['B', 'Magnetic induction', 0.05, 0.5, 0.05, 0.2, 'T'],
    ['I', 'Current', 0.5, 5, 0.5, 2, 'A'],
    ['l', 'Length of the side', 2, 10, 1, 5, 'cm'],
    ['w', 'Width of the coil', 2, 10, 1, 4, 'cm'],
  ],
  draw(g, v) {
    const s = motorOf(v);
    const [cx, cy] = [g.W * 0.42, g.H * 0.46];
    const R = Math.min(g.H * 0.3, g.W * 0.25) * (0.5 + v.w / 20);
    g.rect(6, cy - 60, 30, 120, 'c2 wash', 4)
      .text(21, cy + 5, 'N')
      .rect(g.W * 0.84 - 30, cy - 60, 30, 120, 'c1 wash', 4)
      .text(g.W * 0.84 - 15, cy + 5, 'S');
    for (const y of [-44, 0, 44]) g.arrow(42, cy + y, g.W * 0.84 - 82, 0, 'mut faint', '');
    const a = rad(v.q);
    const [dx, dy] = [R * Math.cos(a), R * Math.sin(a)];
    g.line(cx - dx, cy + dy, cx + dx, cy - dy, 'ink thick').dot(cx, cy, 4, 'mut');
    const F = clamp(s.F * 700, 12, 70);
    g.circle(cx - dx, cy + dy, 9, 'c4')
      .text(cx - dx, cy + dy + 5, '×', 'c4')
      .circle(cx + dx, cy - dy, 9, 'c4')
      .dot(cx + dx, cy - dy, 3, 'c4')
      .arrow(cx - dx, cy + dy + 10, 0, F, 'c3', 'F')
      .arrow(cx + dx, cy - dy - 10, 0, -F, 'c3', 'F')
      .angle(cx, cy, 24, 0, Math.min(v.q, 360), 'mut');
    const ax = g.axes([40, g.H - 54, g.W - 12, g.H - 6], [0, 360], [-1.2, 1.2], { ticks: false });
    g.plot(ax, (x) => Math.cos(rad(x)), 'c3')
      .dot(ax.X(v.q), ax.Y(Math.cos(a)), 5, 'c3')
      .text(ax.r, ax.top - 2, 'torque', 'c3', 'end');
  },
  now(v) {
    const s = motorOf(v);
    return [
      ['Force on each long side', `${fx(s.F, 4)} N`],
      ['Distance to the axis, square to F', `${fx(s.arm * 100)} cm`],
      ['Torque', `${sf(s.T)} N m`],
    ];
  },
  work(v) {
    const s = motorOf(v);
    return [
      `Long sides are always at 90° to the field: $F=IlB=${tx(v.I)}\\times${tx(v.l / 100)}\\times${tx(v.B)}=${tx(s.F, 4)}$ N`,
      `Two forces, each with the arm $\\tfrac w2\\cos\\theta$: $\\tau=2\\times${tx(s.F, 4)}\\times${tx(v.w / 200, 3)}\\cos${v.q}\\degree=${sci(s.T)}$ N m`,
      'The short ends feel forces along the axis, or none at all. Neither turns the coil',
    ];
  },
  tries: [
    ['Turn the coil to 90°.', { q: 90 }, 'The forces are still there, but they pull straight through the axis, so there is **no torque**.'],
    ['Go just past 90°. What happens to the twist?', { q: 120 }, 'It reverses. A motor needs a commutator to swap the current at that moment.'],
    ['How could you make a motor turn more smoothly?', { q: 60 }, 'Use several coils at different angles, so one is always in a good position. SQA asked this in 2026.'],
  ],
});
function motorOf(v) {
  const F = v.B * v.I * (v.l / 100);
  const arm = (v.w / 200) * Math.cos(rad(v.q));
  return { F, arm: Math.abs(arm) < 1e-12 ? 0 : arm, T: Math.abs(arm) < 1e-12 ? 0 : 2 * F * arm };
}

lab('capacitor', {
  title: 'Charge a capacitor',
  about: 'One time constant takes it 63% of the way. After five it is as good as full.',
  controls: [
    ['R', 'Resistance', 1, 100, 1, 10, 'kΩ'],
    ['C', 'Capacitance', 10, 1000, 10, 200, 'µF'],
    ['V', 'Supply', 1, 20, 1, 12, 'V'],
    [
      'k',
      'It is',
      [
        ['c', 'charging'],
        ['d', 'discharging'],
      ],
      'c',
    ],
  ],
  time: (v) => (6 * v.R * v.C) / 1000,
  speed: (v) => (v.R * v.C) / 1000,
  draw(g, v, t) {
    const s = rc(v);
    const ax = g.axes([44, 16, g.W - 12, g.H - 34], [0, 6 * s.tau], [0, v.V * 1.15], { x: 'time (s)', y: 'V across C (V)' });
    const f = v.k === 'c' ? 0.632 : 0.368;
    for (let i = 1; i <= 5; i++) g.line(ax.X(i * s.tau), ax.b, ax.X(i * s.tau), ax.Y(s.v(i * s.tau)), i === 1 ? 'c3 dash' : 'mut dash thin');
    g.line(ax.l, ax.Y(f * v.V), ax.X(s.tau), ax.Y(f * v.V), 'c3 dash')
      .text(ax.X(s.tau) + 6, ax.Y(f * v.V) + 16, `one τ: ${v.k === 'c' ? 63 : 37}%`, 'c3', 'start')
      .line(ax.l, ax.Y(v.V), ax.r, ax.Y(v.V), 'mut dash')
      .line(ax.X(0), ax.Y(s.v(0)), ax.X(s.tau), ax.Y(v.k === 'c' ? v.V : 0), 'c2 dash thin')
      .plot(ax, s.v, 'c1 thick')
      .dot(ax.X(t), ax.Y(s.v(t)), 6, 'c1');
  },
  now(v, t) {
    const s = rc(v);
    return [
      ['Time constant τ', `${sf(s.tau)} s`],
      ['Voltage across C', `${fx(s.v(t))} V`],
      ['Voltage across R', `${fx(v.k === 'c' ? v.V - s.v(t) : s.v(t))} V`],
      ['Current', `${fx((v.k === 'c' ? v.V - s.v(t) : s.v(t)) / v.R, 3)} mA`],
      ['Time constants gone', fx(t / s.tau, 1)],
    ];
  },
  work(v) {
    const s = rc(v);
    return [
      `$\\tau=RC=${v.R}\\times10^3\\times${v.C}\\times10^{-6}=${sci(s.tau)}$ s`,
      v.k === 'c'
        ? `After one $\\tau$: $0.63\\times${v.V}=${tx(0.63 * v.V)}$ V. After $5\\tau=${sci(5 * s.tau)}$ s it is taken as fully charged`
        : `After one $\\tau$ it has dropped **to** 37%: $0.37\\times${v.V}=${tx(0.37 * v.V)}$ V`,
      'It slows down because the voltage left for the resistor gets smaller, so the current gets smaller',
    ];
  },
  tries: [
    ['Double the resistance. Does the final voltage change?', { R: 20, C: 200, V: 12, k: 'c' }, 'No. It just takes twice as long. $R$ slows the flow but does not change where it stops.'],
    ['Does a bigger supply voltage charge it in less time?', { R: 10, C: 200, V: 20, k: 'c' }, 'No. $\\tau=RC$ has no $V$. It still reaches 63% of its own final value in one $\\tau$.'],
  ],
});
function rc(v) {
  const tau = (v.R * v.C) / 1000;
  return { tau, v: (t) => (v.k === 'c' ? v.V * (1 - Math.exp(-t / tau)) : v.V * Math.exp(-t / tau)) };
}

lab('inductor', {
  title: 'An inductor fights change',
  about: 'When the current starts to grow, the coil makes a voltage against it. When it stops changing, so does the voltage.',
  controls: [
    ['V', 'Supply', 1, 12, 0.5, 6, 'V'],
    ['R', 'Total resistance', 1, 20, 1, 4, 'Ω'],
    ['L', 'Inductance', 0.1, 4, 0.1, 2, 'H'],
  ],
  time: (v) => (6 * v.L) / v.R,
  speed: (v) => v.L / v.R,
  draw(g, v, t) {
    const s = rl(v);
    const T = (6 * v.L) / v.R;
    const m = g.H / 2;
    const ax = g.axes([48, 14, g.W - 12, m - 16], [0, T], [0, s.max * 1.2], { x: 't (s)', y: 'current (A)' });
    g.line(ax.l, ax.Y(s.max), ax.r, ax.Y(s.max), 'c3 dash')
      .plot(ax, (q) => (v.V / v.L) * q, 'c2 dash thin', 0, Math.min(T, (s.max * 1.15 * v.L) / v.V))
      .plot(ax, s.i, 'c1 thick')
      .dot(ax.X(t), ax.Y(s.i(t)), 5, 'c1');
    const bx = g.axes([48, m + 10, g.W - 12, g.H - 20], [0, T], [-v.V * 1.2, v.V * 0.2], { y: 'back EMF (V)' });
    g.plot(bx, (q) => -(v.V - s.i(q) * v.R), 'c4 thick').dot(bx.X(t), bx.Y(-(v.V - s.i(t) * v.R)), 5, 'c4');
  },
  now(v, t) {
    const s = rl(v);
    const i = s.i(t);
    return [
      ['Current', `${fx(i, 3)} A`],
      ['Rate of change of current', `${fx((v.V - i * v.R) / v.L)} A s⁻¹`],
      ['Back EMF', `${fx(-(v.V - i * v.R))} V`],
      ['Energy stored', `${fx(0.5 * v.L * i * i, 3)} J`],
    ];
  },
  work(v) {
    const s = rl(v);
    return [
      `At the start $I=0$, so the whole supply is across the coil: $\\dfrac{dI}{dt}=\\dfrac VL=\\dfrac{${tx(v.V)}}{${tx(v.L)}}=${tx(v.V / v.L)}$ A s$^{-1}$`,
      `In the end the current is steady, so there is no back EMF: $I=\\dfrac VR=${tx(s.max, 3)}$ A`,
      `Energy stored: $E=\\tfrac12LI^2=\\tfrac12(${tx(v.L)})(${tx(s.max, 3)})^2=${tx(0.5 * v.L * s.max ** 2, 3)}$ J`,
      '$\\varepsilon=-L\\dfrac{dI}{dt}$. The minus means it **opposes the change**',
    ];
  },
  tries: [
    ['Double L.', { V: 6, R: 4, L: 4 }, 'The current grows more slowly but ends at the same value, $\\dfrac VR$.'],
    ['Why is there a big spark when you switch a coil off?', { V: 12, R: 4, L: 4 }, 'The current falls to zero very fast, so $\\dfrac{dI}{dt}$ is huge and so is the back EMF.'],
  ],
});
function rl(v) {
  const max = v.V / v.R;
  return { max, i: (t) => max * (1 - Math.exp((-t * v.R) / v.L)) };
}

lab('reactance', {
  title: 'Turn up the frequency',
  about: 'A coil and a capacitor do opposite things. Watch the two currents swap places.',
  controls: [
    ['f', 'Frequency', 10, 1000, 10, 100, 'Hz'],
    ['C', 'Capacitance', 1, 50, 1, 10, 'µF'],
    ['L', 'Inductance', 10, 500, 10, 100, 'mH'],
    ['V', 'Supply (rms)', 1, 12, 1, 6, 'V'],
  ],
  draw(g, v) {
    const s = react(v);
    const m = g.H / 2;
    const top = Math.max(400, Math.min(3000, react({ ...v, f: 1000 }).L));
    const ax = g.axes([48, 14, g.W - 12, m - 16], [0, 1000], [0, top], { x: 'f (Hz)', y: 'reactance (Ω)' });
    g.plot(ax, (f) => (f < 1 ? NaN : react({ ...v, f }).C), 'c1 thick', 0, 1000, 600)
      .plot(ax, (f) => react({ ...v, f }).L, 'c2 thick')
      .dot(ax.X(v.f), clamp(ax.Y(s.C), ax.top, ax.b), 5, 'c1')
      .dot(ax.X(v.f), clamp(ax.Y(s.L), ax.top, ax.b), 5, 'c2')
      .text(ax.r, ax.top + 40, 'coil', 'c2', 'end')
      .text(ax.r, ax.b - 8, 'capacitor', 'c1', 'end');
    const it = Math.min(3, Math.max(v.V / react({ ...v, f: 1000 }).C, 0.05) * 1.1);
    const bx = g.axes([48, m + 14, g.W - 12, g.H - 20], [0, 1000], [0, it], { y: 'current (A)' });
    g.plot(bx, (f) => v.V / react({ ...v, f: Math.max(1, f) }).C, 'c1 thick')
      .plot(bx, (f) => v.V / react({ ...v, f: Math.max(1, f) }).L, 'c2 thick', 0, 1000, 600)
      .dot(bx.X(v.f), clamp(bx.Y(v.V / s.C), bx.top, bx.b), 5, 'c1')
      .dot(bx.X(v.f), clamp(bx.Y(v.V / s.L), bx.top, bx.b), 5, 'c2');
  },
  now(v) {
    const s = react(v);
    return [
      ['Capacitor: reactance', `${fx(s.C, 1)} Ω`],
      ['Capacitor: current', `${fx(v.V / s.C, 3)} A`],
      ['Coil: reactance', `${fx(s.L, 1)} Ω`],
      ['Coil: current', `${fx(v.V / s.L, 3)} A`],
    ];
  },
  work(v) {
    const s = react(v);
    return [
      `$X_C=\\dfrac{1}{2\\pi fC}=\\dfrac{1}{2\\pi\\times${v.f}\\times${v.C}\\times10^{-6}}=${tx(s.C, 1)}\\ \\Omega$`,
      `$X_L=2\\pi fL=2\\pi\\times${v.f}\\times${v.L}\\times10^{-3}=${tx(s.L, 1)}\\ \\Omega$`,
      'For the capacitor, plot $X_C$ against $\\dfrac1f$ to get a straight line. $X_C$ against $f$ is a curve',
    ];
  },
  tries: [
    ['What is the current through the capacitor doing as f goes up?', { f: 800, C: 10, L: 100, V: 6 }, 'Rising in a straight line through zero: $I=V\\times2\\pi fC$.'],
    [
      'A speaker needs a circuit that blocks high notes. Coil or capacitor in series?',
      { f: 1000, L: 300, C: 10, V: 6 },
      'A coil. Its reactance grows with frequency, so high notes get little current.',
    ],
  ],
});
function react(v) {
  return { C: 1 / (2 * Math.PI * v.f * v.C * 1e-6), L: 2 * Math.PI * v.f * v.L * 1e-3 };
}

lab('emwave', {
  title: 'An electromagnetic wave',
  about: 'The electric and magnetic fields rise and fall together, at right angles to each other and to the way the wave goes.',
  controls: [
    ['t', 'Look from another side', 0, 90, 5, 35, '°'],
    ['l', 'Wavelength', 2, 6, 0.5, 4, ''],
  ],
  time: () => 8,
  loop: true,
  draw(g, v, t) {
    const P = view3d(g.W * 0.5, g.H * 0.54, Math.min(g.W / 13, g.H / 5), -(v.t + 30), 18);
    const n = 60;
    const S = (x) => Math.sin(2 * Math.PI * (x / v.l - t * 0.35));
    g.line(...P(0, -6, 0), ...P(0, 6, 0), 'axis');
    const E = [];
    const B = [];
    for (let i = 0; i <= n; i++) {
      const y = -6 + (12 * i) / n;
      const s = S(y);
      E.push(P(0, y, 1.7 * s));
      B.push(P(1.7 * s, y, 0));
      if (i % 3 === 0) {
        g.line(...P(0, y, 0), ...P(0, y, 1.7 * s), 'c2 thin').line(...P(0, y, 0), ...P(1.7 * s, y, 0), 'c1 thin');
      }
    }
    g.poly(E, 'c2 thick').poly(B, 'c1 thick').text(12, 20, 'E, electric', 'c2 big', 'start').text(12, 40, 'B, magnetic', 'c1 big', 'start');
    const [ax, ay] = P(0, 6, 0);
    g.text(ax, ay - 8, 'direction of travel', 'mut', 'end');
  },
  now() {
    return [
      ['Phase between E and B', 'none: they peak together'],
      ['Angle between E and B', '90°'],
      ['Speed in a vacuum', '3.00 × 10⁸ m s⁻¹'],
    ];
  },
  work() {
    return [
      `$c=\\dfrac{1}{\\sqrt{\\varepsilon_0\\mu_0}}=\\dfrac{1}{\\sqrt{8.85\\times10^{-12}\\times4\\pi\\times10^{-7}}}=${sci(1 / Math.sqrt(EPS0 * MU0))}$ m s$^{-1}$`,
      'Two numbers measured with charges and wires give the speed of light. That is the evidence that **light is an electromagnetic wave**',
    ];
  },
  tries: [['When E is at its greatest, what is B?', { t: 35, l: 4 }, 'Also at its greatest. They are in phase.']],
});

lab('uncert', {
  title: 'Put uncertainties together',
  about: 'The biggest percentage nearly always wins. Find it, and improve that one first.',
  controls: [
    ['a', 'Uncertainty in length L', 0, 10, 0.5, 1, '%'],
    ['b', 'Uncertainty in time T', 0, 10, 0.5, 4, '%'],
    ['c', 'Uncertainty in mass m', 0, 10, 0.5, 2, '%'],
    [
      'p',
      'T appears as',
      [
        ['1', 'T'],
        ['2', 'T²'],
        ['3', 'T³'],
      ],
      '1',
    ],
  ],
  draw(g, v) {
    const s = unc(v);
    const big = Math.max(s.all, 5);
    const k = (g.W - 150) / big;
    const rows = [
      ['L', v.a, 'c1'],
      [`T${v.p === '1' ? '' : sup(v.p)}`, s.b, 'c2'],
      ['m', v.c, 'c3'],
      ['All three', s.all, 'c4'],
    ];
    const h = Math.min(34, (g.H - 40) / 5);
    rows.forEach(([n, x, c], i) => {
      const y = 18 + (i * (g.H - 30)) / 4;
      g.text(84, y + h / 2 + 5, n, c, 'end')
        .rect(94, y, x * k, h, `${c} fill`, 3)
        .text(94 + x * k + 8, y + h / 2 + 5, `${fx(x, 1)}%`, 'ink', 'start');
      if (g.W > 480 && i < 3 && x < s.max / 3 && x > 0) g.text(94 + x * k + 60, y + h / 2 + 5, 'less than a third: leave it out', 'mut', 'start');
    });
    g.line(94, 10, 94, g.H - 8, 'axis');
  },
  now(v) {
    const s = unc(v);
    return [
      ['Combined', `${fx(s.all, 1)}%`],
      ['Using the one-third rule', `${fx(s.third, 1)}%`],
      ['Just adding them (wrong)', `${fx(v.a + s.b + v.c, 1)}%`],
      ['Biggest one', s.name],
    ];
  },
  work(v) {
    const s = unc(v);
    return [
      ...(v.p === '1' ? [] : [`A power multiplies the percentage: $${v.p}\\times${tx(v.b)}=${tx(s.b)}$%`.replace('%', '\\%').replace('$\\%', '\\%$')]),
      `$\\sqrt{${tx(v.a)}^2+${tx(s.b)}^2+${tx(v.c)}^2}=${tx(s.all)}\\%$`,
      'Anything smaller than a third of the biggest can be ignored, because squaring makes it tiny',
      `As an absolute uncertainty on 9.6: $${tx(s.all)}\\%$ of 9.6 is ${tx(0.096 * s.all, 1)}, so $9.6\\pm${tx(0.096 * s.all, 1)}$`,
    ];
  },
  tries: [
    ['You can halve one uncertainty. Which one?', { a: 1, b: 4, c: 2, p: '1' }, 'The time. Halving the length changes the total by almost nothing.'],
    ['What happens when T is squared?', { a: 1, b: 4, c: 2, p: '2' }, 'Its percentage doubles, and now it is nearly the whole story.'],
  ],
});
function unc(v) {
  const b = v.b * Number(v.p);
  const xs = [v.a, b, v.c];
  const max = Math.max(...xs);
  const q = (l) => Math.sqrt(l.reduce((s, x) => s + x * x, 0));
  return { b, max, all: q(xs), third: q(xs.filter((x) => x >= max / 3)), name: max === 0 ? 'none' : ['length', 'time', 'mass'][xs.indexOf(max)] };
}

lab('bestfit', {
  title: 'What a graph gives away',
  about: 'Random errors scatter the points. A systematic error shifts them all, so the line misses the origin.',
  controls: [
    ['r', 'Random scatter', 0, 10, 1, 3, ''],
    ['s', 'Systematic shift', -4, 4, 0.5, 0, 'N'],
    ['k', 'True spring constant', 5, 20, 1, 12, 'N m⁻¹'],
    ['n', 'Number of points', 4, 12, 1, 6, ''],
  ],
  draw(g, v) {
    const s = fitOf(v);
    const ax = g.axes([44, 14, g.W - 12, g.H - 32], [0, 1.1], [-5, 28], { x: 'extension (m)', y: 'force (N)' });
    g.plot(ax, (x) => v.k * x, 'c3 dash').plot(ax, (x) => s.m * x + s.c, 'c2 thick');
    s.pts.forEach(([x, y]) => g.line(ax.X(x), ax.Y(y - 0.3 * v.r - 0.2), ax.X(x), ax.Y(y + 0.3 * v.r + 0.2), 'c1 thin').dot(ax.X(x), ax.Y(y), 4, 'c1'));
    g.text(ax.r, ax.b - 26, 'orange: best fit', 'c2', 'end').text(ax.r, ax.b - 8, 'green: the truth', 'c3', 'end');
  },
  now(v) {
    const s = fitOf(v);
    return [
      ['Gradient of the best fit', `${fx(s.m)} N m⁻¹`],
      ['Where it crosses the axis', `${fx(s.c)} N`],
      ['From one point only, F ÷ x', `${fx(s.pts[1][1] / s.pts[1][0])} N m⁻¹`],
      ['True value', `${v.k} N m⁻¹`],
    ];
  },
  work(v) {
    const s = fitOf(v);
    return [
      `Use two points **on the line**, far apart: gradient $=\\dfrac{${tx(s.m + s.c)}-(${tx(0.2 * s.m + s.c)})}{1.0-0.2}=${tx(s.m)}$ N m$^{-1}$`,
      Math.abs(s.c) > 0.6
        ? 'The line misses the origin, which points to a **systematic** error. The gradient is still good'
        : 'The line goes (almost) through the origin, so there is no sign of a systematic error',
    ];
  },
  tries: [
    [
      'Give it a systematic shift and no scatter. Which is wrong: the gradient, or F ÷ x from one point?',
      { s: 3, r: 0, k: 12, n: 6 },
      'The single point is wrong. The gradient does not care about the shift. That is why you draw a graph.',
    ],
    [
      'Lots of scatter: how do more points help?',
      { r: 9, s: 0, n: 12, k: 12 },
      'Random errors go both ways and partly cancel, so the line settles down. More points do nothing for a systematic error.',
    ],
  ],
});
const JITTER = [0.6, -0.9, 0.35, 0.8, -0.7, -0.2, 0.95, -0.55, 0.15, -0.85, 0.5, -0.1];
function fitOf(v) {
  const pts = Array.from({ length: v.n }, (_, i) => {
    const x = 0.1 + (0.9 * i) / (v.n - 1);
    return [x, v.k * x + v.s + JITTER[i] * 0.4 * v.r];
  });
  const mx = pts.reduce((s, p) => s + p[0], 0) / v.n;
  const my = pts.reduce((s, p) => s + p[1], 0) / v.n;
  const m = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return { pts, m, c: my - m * mx };
}
