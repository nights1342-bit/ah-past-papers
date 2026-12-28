/* "Try to break it": targets to hit with the sliders of an experiment. Loaded after the experiments (see labs.js).

     ask       what to do
     from      where the sliders start, so that the target is not already hit
     hold      names of the sliders that may not be moved
     won(v)    has it been hit?
     far(v)    how it stands now, in a few words
     one       one way of doing it, for "Show me one way" and for tests/tutor.test.mjs
     why       what there is to learn from it
     show      extra things for the experiment to draw (only the projectile uses it: a wall and a strip to land on) */
const goals = (name, list) => {
  TUTOR_LABS[name].goals = list.map((g) => ({ hold: [], ...g }));
};
// A number as the "Right now" box shows it, so the target is judged by what can be seen.
function reading(name, v, label) {
  const row = TUTOR_LABS[name].now(v, 0).find((r) => r[0] === label);
  const m = /[−-]?\d[\d ]*(\.\d+)?/.exec(row ? row[1] : '');
  return m ? Number(m[0].replace('−', '-').replace(/ /g, '')) : NaN;
}
const words = (name, v, label) => TUTOR_LABS[name].now(v, 0).find((r) => r[0] === label)[1];
const closeTo = (x, y, by) => Math.abs(x - y) <= by + 1e-9;

/* ---------- Mechanics ---------- */

const heightAt = (v, x) => {
  const f = flight(v);
  const t = x / f.vx;
  return v.h + f.vy * t - (G / 2) * t * t;
};
goals('projectile', [
  {
    ask: 'Clear a 3 m wall that is 20 m away, and land before 40 m.',
    from: { u: 24, a: 40, h: 0, ghost: false },
    hold: ['h'],
    show: { wall: [20, 3], land: [20, 40] },
    won: (v) => heightAt(v, 20) > 3 && flight(v).R < 40,
    far: (v) => {
      const y = flight(v).R <= 20 ? 0 : heightAt(v, 20);
      return y <= 3 ? `At the wall it is ${fx(Math.max(0, y), 1)} m up. It needs more than 3 m.` : `Over the wall, but it lands at ${fx(flight(v).R, 1)} m.`;
    },
    one: { u: 18, a: 45 },
    why: 'Two conditions, two inequalities. Clearing the wall sets a **least** speed and landing in time sets a **greatest** one. Exam questions like this ask for the range of speeds in between.',
  },
  {
    ask: 'The speed is stuck at 24 m s⁻¹. Land within 1 m of a target 40 m away. Then find a second angle that does it.',
    from: { u: 24, a: 40, h: 0, ghost: false },
    hold: ['u', 'h'],
    show: { land: [39, 41] },
    won: (v) => closeTo(flight(v).R, 40, 1),
    far: (v) => `It lands at ${fx(flight(v).R, 1)} m.`,
    one: { a: 21 },
    why: 'There are two: about 21° and 69°. They add up to 90°, because $\\sin2\\theta$ is the same for both.',
  },
]);
goals('strings', [
  {
    ask: 'Hold up 10 kg with neither string pulling harder than 60 N.',
    from: { a: 30, b: 60, m: 10 },
    hold: ['m'],
    won: (v) => twoStrings(v).T1 <= 60 && twoStrings(v).T2 <= 60,
    far: (v) => `The bigger tension is ${fx(Math.max(twoStrings(v).T1, twoStrings(v).T2), 1)} N.`,
    one: { a: 60, b: 60 },
    why: 'Both strings must be steep. The upward parts always have to add up to 98 N, and a flat string wastes most of its pull sideways.',
  },
  {
    ask: 'Make the left string pull twice as hard as the right one (between 1.95 and 2.05 times).',
    from: { a: 30, b: 60, m: 5 },
    won: (v) => closeTo(twoStrings(v).T1 / twoStrings(v).T2, 2, 0.05),
    far: (v) => `It pulls ${fx(twoStrings(v).T1 / twoStrings(v).T2)} times as hard.`,
    one: { a: 70, b: 47 },
    why: 'The sideways parts must match: $T_1\\cos a=T_2\\cos b$. So you need $\\cos b=2\\cos a$. The mass makes no difference.',
  },
]);
goals('incline', [
  {
    ask: 'With μ = 0.5 and no pull, find the steepest whole-number angle where the block still stays put.',
    from: { a: 10, mu: 0.5, m: 5, P: 0 },
    hold: ['mu', 'P'],
    won: (v) => v.a === 26,
    far: (v) => (Math.tan(rad(v.a)) > v.mu ? `At ${v.a}° it slides.` : `At ${v.a}° it stays put, but can you go steeper?`),
    one: { a: 26 },
    why: 'It slips when $\\tan\\theta=\\mu$, and $\\tan^{-1}0.5=26.6\\degree$. Try changing the mass: nothing happens, because it cancels.',
  },
  {
    ask: 'Slope 30°, μ = 0.3, mass 5 kg. Find the smallest whole-number pull that stops it sliding down.',
    from: { a: 30, mu: 0.3, m: 5, P: 0 },
    hold: ['a', 'mu', 'm'],
    won: (v) => v.P === 12,
    far: (v) => (v.P < 12 ? `With ${v.P} N it slides down.` : `${v.P} N holds it, but a smaller pull would do.`),
    one: { P: 12 },
    why: 'At the least pull, friction points **up** the slope and helps: $P=mg\\sin30\\degree-\\mu mg\\cos30\\degree=11.8$ N.',
  },
]);
goals('collision', [
  {
    ask: 'Make both trolleys stop dead.',
    from: { m1: 4, m2: 2, u1: 5, u2: -2, e: 0 },
    won: (v) => [reading('collision', v, 'A after'), reading('collision', v, 'B after')].every((x) => x === 0) && v.u1 > 0,
    far: (v) => `Total momentum is ${fx(v.m1 * v.u1 + v.m2 * v.u2, 1)} kg m s⁻¹.`,
    one: { m1: 4, u1: 4, m2: 2, u2: -8 },
    why: 'The total momentum has to be zero **before** they meet. All of the kinetic energy goes, but no momentum is lost.',
  },
]);
goals('power', [
  {
    ask: 'Against 1000 N on a flat road, make the top speed 50 m s⁻¹.',
    from: { P: 40, R: 1000, m: 1000, v: 15, s: '0' },
    hold: ['R', 's'],
    won: (v) => closeTo(reading('power', v, 'Top speed'), 50, 0.05),
    far: (v) => `Top speed is ${words('power', v, 'Top speed')}.`,
    one: { P: 50 },
    why: 'At top speed the engine force equals the resistance, so $P=Rv$. The mass does not come into it. It only changes how long it takes to get there.',
  },
]);
goals('swing', [
  {
    ask: 'Make the tension at the lowest point exactly twice the weight.',
    from: { a: 45, L: 8, m: 60 },
    won: (v) => v.a === 60,
    far: (v) => `At the bottom the tension is ${fx(3 - 2 * Math.cos(rad(v.a)))} times the weight.`,
    one: { a: 60 },
    why: 'Energy gives $v^2=2gL(1-\\cos\\theta)$, and $T-mg=\\dfrac{mv^2}L$ gives $T=mg(3-2\\cos\\theta)$. That is $2mg$ at 60°, for **any** rope and any person.',
  },
]);
goals('beam', [
  {
    ask: 'The load is 60 kg. Push it as far right as it will go without tipping the beam.',
    from: { p: 1, q: 8, x: 4, M: 60, m: 20 },
    hold: ['p', 'q', 'M', 'm'],
    won: (v) => v.x === 9,
    far: (v) => (v.x > 9 ? 'It has tipped.' : `The left support still carries ${words('beam', v, 'Reaction at the left support')}.`),
    one: { x: 9 },
    why: 'About to tip means the left reaction is **zero**. Moments about the right support: $60g(x-8)=20g\\times3$, so $x=9$ m.',
  },
]);
goals('stringshm', [
  {
    ask: 'Find the biggest pull that still gives true SHM, with the string never going slack.',
    from: { l: 1, lam: 80, m: 2, A: 0.4, kind: 'string' },
    hold: ['l', 'lam', 'm', 'kind'],
    won: (v) => closeTo(v.A, 0.24, 0.001),
    far: (v) => (v.A > 0.245 ? `At ${fx(v.A)} m the string goes slack near the top.` : `${fx(v.A)} m stays tight, but can you pull further?`),
    one: { A: 0.24 },
    why: 'The amplitude cannot be more than the extension at equilibrium: $e=\\dfrac{mgl}\\lambda=0.245$ m. Past that, there is no tension for part of the way and it is just falling.',
  },
]);
goals('river', [
  {
    ask: 'Land exactly opposite (within 1 m), with a 5 m s⁻¹ boat in a 3 m s⁻¹ current.',
    from: { b: 5, c: 3, a: 0, w: 100 },
    hold: ['b', 'c', 'w'],
    won: (v) => v.a === 37,
    far: (v) => (closeTo(v.a, 37, 0.5) ? '' : v.a < 37 ? 'You are swept downstream.' : 'You land upstream.'),
    one: { a: 37 },
    why: 'The upstream part of your velocity has to cancel the current: $5\\sin\\theta=3$, so 36.9°.',
  },
  {
    ask: 'Same boat, same river. Now get across in the shortest time.',
    from: { b: 5, c: 3, a: 37, w: 100 },
    hold: ['b', 'c', 'w'],
    won: (v) => v.a === 0,
    far: (v) => `It takes ${words('river', v, 'Time to cross')}.`,
    one: { a: 0 },
    why: 'Point straight across. Only the part of your velocity across the river gets you to the other side. You drift 60 m, but the current does not change the time.',
  },
]);
goals('approach', [
  {
    ask: 'B starts 8 km east and 6 km north. A goes north at 12. Pick the speed of B that makes them collide.',
    from: { x: 8, y: 6, va: 12, vb: 8 },
    hold: ['x', 'y', 'va'],
    won: (v) => v.vb === 16,
    far: (v) => `The closest they get is ${words('approach', v, 'Closest they get')}.`,
    one: { vb: 16 },
    why: 'A takes half an hour to go 6 km, so B must do 8 km in the same half hour. Seen from A, the relative velocity then points straight along the line between them.',
  },
]);
goals('loop', [
  {
    ask: 'A 1 m string. Find the slowest speed at the bottom that gets the ball right round.',
    from: { u: 5, r: 1, m: 0.5, kind: 'string' },
    hold: ['r', 'kind'],
    won: (v) => closeTo(v.u, 7, 0.001),
    far: (v) => (v.u < 7 ? `At ${fx(v.u, 1)} it does not get round.` : `${fx(v.u, 1)} gets round, but a slower one would too.`),
    one: { u: 7 },
    why: 'At the top it still needs $v^2=gr$ to keep the string tight. Add the energy for climbing $2r$ and you get $u^2=5gr=49$.',
  },
  {
    ask: 'Swap the string for a rod. Now what is the slowest speed that gets round?',
    from: { u: 5, r: 1, m: 0.5, kind: 'rod' },
    hold: ['r', 'kind'],
    won: (v) => closeTo(v.u, 6.3, 0.001),
    far: (v) => (v.u < 6.27 ? `At ${fx(v.u, 1)} it swings back.` : `${fx(v.u, 1)} gets round, but a slower one would too.`),
    one: { u: 6.3 },
    why: 'A rod can **push**, so the ball only has to reach the top: $u^2=4gr=39.2$, so $u=6.26$.',
  },
]);
goals('conical', [
  {
    ask: 'Make the string hang at 60° to the vertical (within 1°).',
    from: { w: 3, L: 1.2, m: 0.5 },
    won: (v) => closeTo(reading('conical', v, 'Angle to the vertical'), 60, 1),
    far: (v) => `It is at ${words('conical', v, 'Angle to the vertical')}.`,
    one: { w: 4 },
    why: 'The height of the cone is $L\\cos\\theta=\\dfrac g{\\omega^2}$. A longer string needs a **slower** spin for the same angle, and the mass does nothing.',
  },
]);
goals('bank', [
  {
    ask: 'The road is ice: μ = 0. For 20 m s⁻¹ round an 80 m bend, choose the bank that keeps the car on.',
    from: { v: 20, a: 10, r: 80, mu: 0 },
    hold: ['v', 'r', 'mu'],
    won: (v) => v.a === 27,
    far: (v) => (v.a < 27 ? 'Too flat: it slides up and out.' : 'Too steep: it slides down.'),
    one: { a: 27 },
    why: 'With no friction, only the road pushing at an angle can turn the car: $\\tan\\theta=\\dfrac{v^2}{gr}=0.51$.',
  },
]);
goals('fall', [
  {
    ask: 'An 80 kg skydiver with drag $kv^2$. Choose k so the final speed is 40 m s⁻¹ (within 1).',
    from: { m: 80, k: 0.25, n: '2' },
    hold: ['m', 'n'],
    won: (v) => closeTo(Math.sqrt((v.m * G) / v.k), 40, 1),
    far: (v) => `The final speed is ${fx(Math.sqrt((v.m * G) / v.k), 1)} m s⁻¹.`,
    one: { k: 0.5 },
    why: 'At the final speed the drag equals the weight: $kv^2=mg$. To halve the speed you need **four** times the drag constant.',
  },
]);

/* ---------- Maths ---------- */

goals('tangent', [
  {
    ask: 'Find a point on the curve where the gradient is zero (within 0.1).',
    from: { c: 'cubic', x: 60, h: 0.6 },
    hold: ['c'],
    won: (v) => closeTo(reading('tangent', v, 'Gradient of the tangent (orange)'), 0, 0.1),
    far: (v) => `The gradient is ${words('tangent', v, 'Gradient of the tangent (orange)')}.`,
    one: { x: 30 },
    why: 'That is a stationary point. There are two on this curve. Look at the second derivative at each: it is negative at one and positive at the other.',
  },
]);
goals('accumulate', [
  {
    ask: 'Make the integral 0 (within 0.05) while the real area is more than 2.',
    from: { a: 0, b: 2, c: '0' },
    hold: ['c'],
    won: (v) => closeTo(reading('accumulate', v, 'The integral'), 0, 0.05) && reading('accumulate', v, 'The real area') > 2,
    far: (v) => `Integral ${words('accumulate', v, 'The integral')}, real area ${words('accumulate', v, 'The real area')}.`,
    one: { a: -2, b: 2 },
    why: 'Area under the axis counts as minus, so it can cancel the area above. To find a real area, split at every place the curve crosses.',
  },
]);
goals('implicit', [
  {
    ask: 'Find a place where the tangent is flat (slope within 0.05 of 0).',
    from: { q: 40 },
    won: (v) => closeTo(reading('implicit', v, 'Slope'), 0, 0.05) && /\d/.test(words('implicit', v, 'Slope')),
    far: (v) => `The slope is ${words('implicit', v, 'Slope')}.`,
    one: { q: 117 },
    why: 'The top line of $\\dfrac{dy}{dx}$ is zero there: $2x+y=0$. Check that the $x$ and $y$ you found fit it.',
  },
]);
goals('binomial', [
  {
    ask: 'With n = 12, find the term with no x in it.',
    from: { n: 12, a: 2, b: -3, p: '2', r: 0 },
    hold: ['n', 'p'],
    won: (v) => v.r === 4,
    far: (v) => `This term has x to the power ${words('binomial', v, 'Its power of x')}.`,
    one: { r: 4 },
    why: 'The power is $12-3r$. Set it equal to 0 instead of writing out all thirteen terms.',
  },
]);
goals('sums', [
  {
    ask: 'A geometric series starts at 8. Choose r so it adds up to 32 in the end.',
    from: { k: 'g', a: 8, d: -2, r: 0.5, n: 20 },
    hold: ['k', 'a'],
    won: (v) => closeTo(v.r, 0.75, 0.001),
    far: (v) => (Math.abs(v.r) < 1 ? `It adds up to ${words('sums', v, 'Sum to infinity')}.` : 'It never settles.'),
    one: { r: 0.75 },
    why: '$\\dfrac8{1-r}=32$ gives $r=\\dfrac34$. The closer $r$ is to 1, the bigger the sum, and at 1 it is gone.',
  },
]);
goals('maclaurin', [
  {
    ask: 'Get sin 2 right to within 0.01, using as low a power as you can.',
    from: { c: 'sin', n: 1, x: 2 },
    hold: ['c', 'x'],
    won: (v) => v.n === 7,
    far: (v) => `Out by ${words('maclaurin', v, 'Out by')}${v.n > 7 ? '. A lower power would do' : ''}.`,
    one: { n: 7 },
    why: 'At $x=0.5$ you would only need the power 3. The further from 0 you go, the more terms it takes.',
  },
]);
goals('euclid', [
  {
    ask: 'Find two different numbers over 100 whose greatest common divisor is 17.',
    from: { a: 132, b: 84 },
    won: (v) => v.a > 100 && v.b > 100 && v.a !== v.b && reading('euclid', v, 'Greatest common divisor') === 17,
    far: (v) => `Now it is ${words('euclid', v, 'Greatest common divisor')}.`,
    one: { a: 119, b: 102 },
    why: 'Both must be multiples of 17, and what is left after dividing by 17 must share nothing: 7 and 6 work, 8 and 6 do not.',
  },
]);
goals('lines2', [
  {
    ask: 'The nudge is only 0.1. Make the answer for x move by more than 1.5.',
    from: { m: -0.5, c: 3, e: 0.1 },
    hold: ['e'],
    won: (v) => Math.abs(reading('lines2', v, 'x moved by')) > 1.5,
    far: (v) => `x moved by ${words('lines2', v, 'x moved by')}.`,
    one: { m: 0.95 },
    why: 'The lines have to be nearly parallel. That is what **ill-conditioned** means: a small change in the numbers makes a big change in the answer.',
  },
]);
goals('matrix', [
  {
    ask: 'Turn the square a quarter turn anticlockwise, without changing its size.',
    from: { a: 2, b: 1, c: 0, d: 1.5, s: 100 },
    won: (v) => v.a === 0 && v.b === -1 && v.c === 1 && v.d === 0,
    far: (v) => `(1, 0) goes to (${fx(v.a, 1)}, ${fx(v.c, 1)}) and (0, 1) goes to (${fx(v.b, 1)}, ${fx(v.d, 1)}).`,
    one: { a: 0, b: -1, c: 1, d: 0 },
    why: 'The first column is where $(1,0)$ lands and the second is where $(0,1)$ lands. You can write any of these matrices that way.',
  },
  {
    ask: 'Squash the square flat, with no zeros anywhere in the matrix.',
    from: { a: 2, b: 1, c: 0, d: 1.5, s: 100 },
    won: (v) => [v.a, v.b, v.c, v.d].every(Boolean) && v.a * v.d === v.b * v.c,
    far: (v) => `The determinant is ${fx(v.a * v.d - v.b * v.c)}.`,
    one: { a: 2, b: 1, c: 2, d: 1 },
    why: 'One row is a multiple of the other, so the determinant is 0. Everything lands on one line and you cannot undo it: there is no inverse.',
  },
]);
goals('cross', [
  {
    ask: 'a is (2, 1, −1). Find a b with no zeros in it that is at right angles to a.',
    from: { a1: 2, a2: 1, a3: -1, b1: 1, b2: 2, b3: 1 },
    hold: ['a1', 'a2', 'a3'],
    won: (v) => v.b1 * v.b2 * v.b3 !== 0 && v.a1 * v.b1 + v.a2 * v.b2 + v.a3 * v.b3 === 0,
    far: (v) => `a · b is ${words('cross', v, 'a · b')}.`,
    one: { b1: 1, b2: -1, b3: 1 },
    why: 'At right angles means $\\mathbf a\\cdot\\mathbf b=0$. There are lots of answers: they fill a whole plane, and $\\mathbf a$ is its normal.',
  },
]);
goals('planeline', [
  {
    ask: 'Make the line miss the plane completely.',
    from: { p: 1, q: 1, r: 2, h: 1 },
    won: (v) => v.r === 0 && (v.p !== 0 || v.q !== 0) && v.h > 0,
    far: () => 'It still hits the plane somewhere.',
    one: { r: 0 },
    why: 'The line must run along the plane, so its direction is at right angles to the **normal**: $\\mathbf d\\cdot\\mathbf n=0$.',
  },
]);
goals('argand', [
  {
    ask: 'Choose z so that z³ is exactly −1.',
    from: { r: 1.15, a: 40, n: 3, k: 'pow' },
    hold: ['n', 'k'],
    won: (v) => closeTo(v.r, 1, 0.001) && [60, -60, 180, -180].includes(v.a),
    far: (v) => `z³ has size ${words('argand', v, '|z³|')} and angle ${words('argand', v, 'arg z³')}.`,
    one: { r: 1, a: 60 },
    why: '$-1$ has size 1 and angle 180°. Cubing multiplies the angle by 3, so 60° works, and so do 180° and $-60\\degree$. Those are the three cube roots of $-1$.',
  },
]);
goals('locus', [
  {
    ask: 'Put the test point on the circle |z − 2 − i| = 2.',
    from: { k: 'c', a: 2, b: 1, r: 2, x: 1, y: 2 },
    hold: ['k', 'a', 'b', 'r'],
    won: (v) => closeTo(Math.hypot(v.x - 2, v.y - 1), 2, 0.001),
    far: (v) => `It is ${fx(Math.hypot(v.x - 2, v.y - 1))} from 2 + i. It should be 2.`,
    one: { x: 4, y: 1 },
    why: '$|z-2-i|$ is the distance from $z$ to $2+i$. The easy points are straight up, down, left and right of the centre.',
  },
]);
goals('partial', [
  {
    ask: 'Choose A and B so that the two sides match.',
    from: { p: 5, q: 1, A: 1, B: 1 },
    hold: ['p', 'q'],
    won: (v) => /^yes/i.test(words('partial', v, 'Matched?')),
    far: (v) => `Your top line is ${words('partial', v, 'With your A and B, the top is')}. It should be ${words('partial', v, 'It should be')}.`,
    one: { A: 2, B: 3 },
    why: 'You could keep guessing, or put in the value of $x$ that makes one bracket zero. Then one letter disappears and you can read off the other.',
  },
]);
goals('second', [
  {
    ask: 'With c = 9, find the smallest b that stops it swinging.',
    from: { b: 1, c: 9, y: 2, s: 0, f: 0 },
    hold: ['c'],
    won: (v) => v.b === 6,
    far: (v) => `b² − 4c is ${words('second', v, 'b² − 4c')}, so ${v.b < 6 ? 'it still swings' : 'it does not swing, but a smaller b would do'}.`,
    one: { b: 6 },
    why: 'It stops swinging when $b^2-4c=0$. That is **critical damping**: one repeated root, and $y=(A+Bx)e^{-3x}$.',
  },
]);

/* ---------- Physics ---------- */

goals('disc', [
  {
    ask: 'Make the disc come to rest after exactly 4 s.',
    from: { w0: 2, al: 0.5 },
    won: (v) => v.w0 > 0 && closeTo(v.w0 + 4 * v.al, 0, 0.001),
    far: (v) => (v.al >= 0 ? 'It is not slowing down.' : v.w0 > 0 ? `It stops after ${fx(-v.w0 / v.al, 1)} s.` : 'It has to be turning to start with.'),
    one: { w0: 2, al: -0.5 },
    why: '$\\omega=\\omega_0+\\alpha t$ with $\\omega=0$. Slowing down means $\\alpha$ has the opposite sign to $\\omega_0$.',
  },
]);
goals('skater', [
  {
    ask: 'The skater starts at 2 rad s⁻¹ with arms right out. Get to at least 4 rad s⁻¹.',
    from: { r: 1, m: 2, w: 2 },
    hold: ['w'],
    won: (v) => reading('skater', v, 'ω now') >= 4,
    far: (v) => `ω is ${words('skater', v, 'ω now')}.`,
    one: { r: 0.2, m: 5 },
    why: 'Heavier hands help, because then more of the moment of inertia can be pulled in. $L$ stays the same, so halving $I$ doubles $\\omega$.',
  },
]);
goals('orbit', [
  {
    ask: 'Find the smallest percentage that lets the satellite escape for ever.',
    from: { h: 2000, s: 100 },
    won: (v) => v.s === 142,
    far: (v) => (v.s < 142 ? 'It comes back.' : 'It escapes, but a slower one would too.'),
    one: { s: 142 },
    why: 'Escape speed is $\\sqrt2=1.414$ times the speed for a circular orbit, at **any** height: $\\sqrt{\\dfrac{2GM}r}$ against $\\sqrt{\\dfrac{GM}r}$.',
  },
]);
goals('clocks', [
  {
    ask: 'Put the clock where it runs at half the rate of one far away (0.49 to 0.51).',
    from: { M: 5, r: 2 },
    won: (v) => closeTo(reading('clocks', v, 'Rate of the clock'), 0.5, 0.01),
    far: (v) => `It runs at ${words('clocks', v, 'Rate of the clock')}.`,
    one: { r: 1.34 },
    why: 'About $1.33$ Schwarzschild radii out. Change the mass and it stays at half: what counts is how close you are **compared with** the event horizon.',
  },
]);
const suns = (v) => 10 ** (2 * v.R) * (v.T / 5800) ** 4;
goals('star', [
  {
    ask: 'Make a white dwarf: hotter than 15 000 K, but with less than a tenth of the luminosity of the Sun.',
    from: { T: 5800, R: 0, d: 10 },
    won: (v) => v.T > 15000 && suns(v) < 0.1,
    far: (v) => `${fx(v.T, 0)} K and ${sf(suns(v))} Suns.`,
    one: { T: 20000, R: -2 },
    why: 'Every square metre of it is very bright, so to be dim over all it has to be **tiny**, about the size of the Earth. That is the bottom left of the H-R diagram.',
  },
  {
    ask: 'Make a red supergiant: cooler than 4000 K, but more than 10 000 Suns.',
    from: { T: 5800, R: 0, d: 10 },
    won: (v) => v.T < 4000 && suns(v) > 10000,
    far: (v) => `${fx(v.T, 0)} K and ${sf(suns(v))} Suns.`,
    one: { T: 3500, R: 2.6 },
    why: 'A cool surface gives out little from each square metre, so it needs an enormous one. $L=4\\pi r^2\\sigma T^4$.',
  },
]);
goals('blackbody', [
  {
    ask: 'Move the peak to the edge of the visible, 400 nm (within 5).',
    from: { T: 5000 },
    won: (v) => closeTo(reading('blackbody', v, 'Peak wavelength'), 400, 5),
    far: (v) => `The peak is at ${words('blackbody', v, 'Peak wavelength')}.`,
    one: { T: 7200 },
    why: 'Hotter means a shorter peak wavelength **and** more of every wavelength. A star like this looks blue-white.',
  },
]);
goals('helix', [
  {
    ask: 'Make the proton go in a flat circle of radius 0.50 m (within 0.01).',
    from: { a: 65, v: 5, B: 0.2, q: 'p' },
    hold: ['q'],
    won: (v) => v.a === 90 && closeTo(reading('helix', v, 'Radius'), 0.5, 0.01),
    far: (v) => (v.a === 90 ? `The radius is ${words('helix', v, 'Radius')}.` : 'It is still a helix, not a flat circle.'),
    one: { a: 90, v: 10, B: 0.21 },
    why: 'No velocity along the field means no drift, so 90°. Then $r=\\dfrac{mv}{qB}$: a weaker field or a faster proton makes a bigger circle.',
  },
]);
goals('shm', [
  {
    ask: 'With a period of 2 s, make the greatest speed 1 m s⁻¹ (within 0.02).',
    from: { A: 0.15, T: 2, m: 0.5, d: 0 },
    hold: ['T', 'd'],
    won: (v) => closeTo((2 * Math.PI * v.A) / v.T, 1, 0.02),
    far: (v) => `The greatest speed is ${fx((2 * Math.PI * v.A) / v.T)} m s⁻¹.`,
    one: { A: 0.32 },
    why: '$v_{max}=\\omega A$ and $\\omega=\\dfrac{2\\pi}2=3.14$. The mass changes the energy, not the speed.',
  },
]);
goals('waves', [
  {
    ask: 'Put the two points exactly out of step (a phase difference of π).',
    from: { f: 0.4, l: 4, A: 0.8, x: 1, k: 'r' },
    hold: ['l', 'k'],
    won: (v) => closeTo((v.x / v.l) % 1, 0.5, 0.001),
    far: (v) => `They are ${words('waves', v, 'In wavelengths')} apart.`,
    one: { x: 2 },
    why: 'Half a wavelength apart, or one and a half. The frequency makes no difference: $\\phi=\\dfrac{2\\pi x}\\lambda$.',
  },
]);
goals('film', [
  {
    ask: 'Find the thinnest coating that stops red light (650 nm) reflecting. Get it below 1%.',
    from: { d: 60, n: 1.38, l: 650, k: 'coat' },
    hold: ['n', 'l', 'k'],
    won: (v) => v.d < 200 && reading('film', v, 'Brightness of the reflection') < 1,
    far: (v) => `${words('film', v, 'Brightness of the reflection')} is still reflected${v.d >= 200 ? ', and a thinner one would do' : ''}.`,
    one: { d: 120 },
    why: '$d=\\dfrac\\lambda{4n}=118$ nm. The two reflections are half a wavelength apart, there and back, so they cancel.',
  },
]);
goals('fringes', [
  {
    ask: 'Spread the two-slit fringes out to 10 mm apart (within 0.1), with red light of 630 nm.',
    from: { k: 'y', l: 630, d: 0.2, D: 2 },
    hold: ['k', 'l'],
    won: (v) => closeTo(reading('fringes', v, 'Fringe separation Δx'), 10, 0.1),
    far: (v) => `They are ${words('fringes', v, 'Fringe separation Δx')} apart.`,
    one: { d: 0.2, D: 3.2 },
    why: 'Move the screen away or bring the slits together. Wider fringes are easier to measure, so their percentage uncertainty is smaller.',
  },
]);
goals('polar', [
  {
    ask: 'Turn the second polaroid until exactly a quarter of the light gets through.',
    from: { q: 30, i: 40, n: 1.5 },
    won: (v) => closeTo(Math.cos(rad(v.q)) ** 2, 0.25, 0.001),
    far: (v) => `${words('polar', v, 'Through the second polaroid')} gets through.`,
    one: { q: 60 },
    why: 'The **field** is halved at 60°, since $\\cos60\\degree=\\tfrac12$, and the brightness goes as the square of that.',
  },
  {
    ask: 'For n = 1.60, find the whole-number angle where the reflected light is completely polarised.',
    from: { q: 30, i: 40, n: 1.6 },
    hold: ['n'],
    won: (v) => v.i === 58,
    far: (v) => `The reflected and refracted rays are ${words('polar', v, 'Reflected ray to refracted ray')} apart. It should be 90°.`,
    one: { i: 58 },
    why: 'Brewster: $\\tan i_p=1.60$, so 58°. There the reflected and refracted rays are at right angles.',
  },
]);
goals('charges', [
  {
    ask: 'Charges of +4 and +1 nC. Find the spot where the field is almost nothing (under 20 N C⁻¹).',
    from: { q1: 4, q2: 1, x: 0, y: 0.2 },
    hold: ['q1', 'q2'],
    won: (v) => reading('charges', v, 'Field strength E') < 20 && Math.abs(v.x) < 0.25,
    far: (v) => `The field is ${words('charges', v, 'Field strength E')}.`,
    one: { x: 0.08, y: 0 },
    why: 'It is on the line between them, closer to the **smaller** charge: twice as far from the 4 as from the 1, because $E$ goes as $\\dfrac1{r^2}$. Look at the potential there. It is not zero.',
  },
]);
goals('plates', [
  {
    ask: 'Send electrons at 3 × 10⁷ m s⁻¹ straight through, with 1000 V across a 2 cm gap.',
    from: { V: 1000, d: 2, B: 0, v: 3 },
    hold: ['V', 'd', 'v'],
    won: (v) => closeTo(v.B, 1.7, 0.001),
    far: (v) => (v.B < 1.7 ? 'The electric force is winning.' : 'The magnetic force is winning.'),
    one: { B: 1.7 },
    why: 'The forces balance when $qE=qvB$, so $B=\\dfrac Ev=1.67$ mT. Any other speed bends one way or the other: that is a velocity selector.',
  },
]);
goals('motor', [
  {
    ask: 'Stop the coil from turning, without switching off the current or the field.',
    from: { q: 30, B: 0.2, I: 2, l: 5, w: 4 },
    won: (v) => v.q === 90 || v.q === 270,
    far: (v) => `The torque is ${words('motor', v, 'Torque')}.`,
    one: { q: 90 },
    why: 'The forces are as big as ever, but both now act along a line through the axis, so there is no torque. Real motors have several coils so that one is always pushing.',
  },
]);
goals('capacitor', [
  {
    ask: 'Make the time constant 5.0 s (within 0.05).',
    from: { R: 10, C: 200, V: 12, k: 'c' },
    won: (v) => closeTo((v.R * v.C) / 1000, 5, 0.05),
    far: (v) => `It is ${words('capacitor', v, 'Time constant τ')}.`,
    one: { R: 10, C: 500 },
    why: '$\\tau=RC$. Change the supply and nothing happens to $\\tau$: a bigger voltage means more charge, but also more current.',
  },
]);
goals('inductor', [
  {
    ask: 'Make the final current 2 A, starting off at 3 A s⁻¹.',
    from: { V: 6, R: 4, L: 2 },
    won: (v) => closeTo(v.V / v.R, 2, 0.001) && closeTo(v.V / v.L, 3, 0.001),
    far: (v) => `It ends at ${fx(v.V / v.R)} A and starts at ${fx(v.V / v.L)} A s⁻¹.`,
    one: { V: 6, R: 3, L: 2 },
    why: 'The **resistance** decides where the current ends: $\\dfrac VR$. The **inductance** decides how fast it starts: $\\dfrac VL$. Neither does the other job.',
  },
]);
goals('reactance', [
  {
    ask: 'Keep the 10 µF capacitor and the 100 mH coil. Find the frequency where they block the current equally (within 2%).',
    from: { f: 100, C: 10, L: 100, V: 6 },
    hold: ['C', 'L'],
    won: (v) => v.f === 160,
    far: (v) => `Capacitor ${words('reactance', v, 'Capacitor: reactance')}, coil ${words('reactance', v, 'Coil: reactance')}.`,
    one: { f: 160 },
    why: '$2\\pi fL=\\dfrac1{2\\pi fC}$, so $f=\\dfrac1{2\\pi\\sqrt{LC}}=159$ Hz.',
  },
]);
goals('uncert', [
  {
    ask: 'Get the combined uncertainty under 3% by improving only one measurement.',
    from: { a: 1, b: 4, c: 2, p: '1' },
    hold: ['p'],
    won: (v) => [v.a !== 1, v.b !== 4, v.c !== 2].filter(Boolean).length === 1 && Math.hypot(v.a, v.b, v.c) < 3 - 1e-9,
    far: (v) => ([v.a !== 1, v.b !== 4, v.c !== 2].filter(Boolean).length > 1 ? 'You changed more than one. Reset and try again.' : `It is ${words('uncert', v, 'Combined')}.`),
    one: { b: 1 },
    why: 'Only the biggest one is worth fixing. Make the other two perfect and you still have more than 4%.',
  },
]);
goals('bestfit', [
  {
    ask: 'Make a perfectly straight line that misses the origin.',
    from: { r: 3, s: 0, k: 12, n: 6 },
    won: (v) => v.r === 0 && v.s !== 0,
    far: (v) => (v.r ? 'The points are still scattered.' : 'It goes through the origin.'),
    one: { r: 0, s: 2 },
    why: 'No scatter, so it is **precise**, but every reading is shifted, so it is not accurate. The gradient is still right, which is why you use it and not one point.',
  },
]);
