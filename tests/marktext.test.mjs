// The marker's feedback and its copy of the handwriting, without the symbols of markdown and LaTeX. Run with: node tests/marktext.test.mjs
// tests/fixtures/marker-feedback.txt is a shortened copy of what the free model sent although it was asked for plain text (the bold word was added).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { runSections, counter, root } from './_sections.mjs';

const api = runSections(['markText', 'marking'], ['plainMaths', 'plainWorking', 'feedbackLines', 'buildMarkingPrompt', 'buildRecheckPrompt']);
const { plainMaths, plainWorking } = api;
const feedbackLines = (...a) => JSON.parse(JSON.stringify(api.feedbackLines(...a)));
const { test, done } = counter();
const real = fs.readFileSync(path.join(root, 'tests/fixtures/marker-feedback.txt'), 'utf8');
const SYMBOLS = /[#$\\`{}]|\*\*/;
const words = (lines) => lines.flatMap((l) => l.parts.map((p) => p.text ?? ''));

await test('real feedback: five headings, smaller headings, numbered lines and bullets, with no symbols left in the words', () => {
  const lines = feedbackLines(real);
  assert.deepEqual(lines.filter((l) => l.t === 'h').map((l) => l.parts[0].text), ['ESTIMATED MARK', 'WHAT YOU DID WELL', 'YOUR WORKING, LINE BY LINE', 'CORRECTED SOLUTION', 'ADVICE']);
  assert.deepEqual(lines.filter((l) => l.t === 'sub').map((l) => l.parts[0].text), ['(a) ', '(c) Gradient of ']);
  assert.deepEqual(lines.filter((l) => l.t === 'li').map((l) => l.label), ['1.', '2.', '3.', '4.', '9.', '•', '•']);
  for (const w of words(lines)) assert.ok(!SYMBOLS.test(w), w);
  const first = lines.find((l) => l.label === '1.');
  assert.deepEqual(first.parts, [{ math: "g'(x) = \\frac{3x^2f(x) - x^3f'(x)}{(f(x))^2}", block: false }, { text: ': correct' }]);
});

await test('while it is still arriving, no cut of it shows a dollar sign, a backslash or half a formula', () => {
  for (let i = 1; i <= real.length; i++) {
    const lines = feedbackLines(real.slice(0, i), true);
    for (const w of words(lines)) assert.ok(!/[$\\{}#]/.test(w), `${i}: ${w}`);
    for (const p of lines.flatMap((l) => l.parts)) if (p.math) assert.ok(real.includes(`$${p.math}$`), `${i}: ${p.math}`);
  }
});

await test('the other ways of writing maths and headings are understood too', () => {
  const only = (t) => feedbackLines(t)[0].parts;
  assert.deepEqual(only('So \\(x^2\\) is right'), [{ text: 'So ' }, { math: 'x^2', block: false }, { text: ' is right' }]);
  assert.deepEqual(only('\\[\nx = 1\n\\]'), [{ math: 'x = 1', block: true }]);
  assert.deepEqual(only('$$\\begin{pmatrix} 1 \\\\[2pt] 2 \\end{pmatrix}$$'), [{ math: '\\begin{pmatrix} 1 \\\\[2pt] 2 \\end{pmatrix}', block: true }]);
  assert.deepEqual(only('**Answer: $x$**'), [{ text: 'Answer: ', bold: true }, { math: 'x', block: false }]);
  assert.deepEqual(only('so \\frac{1}{2} of x^2'), [{ text: 'so 1/2 of x²' }]);
  assert.deepEqual(only('a * b * c and *really*'), [{ text: 'a * b * c and really' }]);
  assert.deepEqual(only('never closed $x^2 + \\pi'), [{ text: 'never closed ' + 'x² + π' }]);
  assert.equal(feedbackLines('**Estimated mark:**')[0].t, 'h');
  assert.deepEqual(feedbackLines('ESTIMATED MARK\nabout 2 out of 3').map((l) => l.t), ['h', 'p']);
  assert.deepEqual(feedbackLines(''), []);
});

await test('maths in ordinary characters keeps its meaning', () => {
  const cases = {
    '\\frac{9}{16}': '9/16', '\\frac{1}{2}x': '(1/2)x', '-\\frac{3}{2}': '-3/2', 'e^{-\\frac{1}{2}}': 'e^(-1/2)', '\\frac{3x^2 - 1}{(f(x))^2}': '(3x² - 1)/((f(x))²)', '\\frac12': '1/2',
    '\\frac{4}{3x}': '4/(3x)', '\\frac{d^2y}{dx^2}': 'd²y/dx²', '\\sqrt{2x}': '√(2x)', '\\sqrt{x}': '√x', '\\sqrt{x+1}': '√(x+1)', '\\sqrt[3]{8}': '∛8', 'x^{-2}': 'x⁻²', 'x^23': 'x²3', 'e^{2x}': 'e^(2x)', 'u_1': 'u₁', 'v_{max}': 'v_(max)', '30^\\circ': '30°', "f'(x)": "f'(x)",
    '\\int_0^1 x \\, dx': '∫₀¹ x dx', '\\sin 2\\theta': 'sin 2θ', '\\left(\\frac{a}{b}\\right)': '(a/b)', '9.8\\text{ m s}^{-2}': '9.8 m s⁻²', '\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}': '( 1 2 ; 3 4 )', '\\{1, 2\\}': '{1, 2}', '\\ddot{x}': 'x\u0308',
  };
  for (const [tex, plain] of Object.entries(cases)) assert.equal(plainMaths(tex), plain, tex);
  for (const odd of ['\\', '{', '}', '^', '_', '\\frac', '\\frac{1', '\\sqrt[', '{{{', 'x^']) assert.equal(typeof plainMaths(odd), 'string', odd);
});

await test('the handwriting check is plain text with the same lines', () => {
  assert.equal(plainWorking("1. $g'(x) = \\frac{3x^2}{4}$\n2. **x^10** = [unclear: y?]\n\n# 3. \\(\\sqrt{2}\\)"), "1. g'(x) = 3x²/4\n2. x¹⁰ = [unclear: y?]\n\n3. √2");
  const typed = '1. y = (a)/(b) + sqrt(x)\n2. {1, 2} & x^(2x), x^0.5\n3. x_1 = 5 * 3';
  assert.equal(plainWorking(typed), typed.replace('x_1', 'x₁'));
});

await test('marking and re-checking both ask for maths between dollar signs', () => {
  for (const p of [api.buildMarkingPrompt({ subject: 'maths', imageCount: 1 }), api.buildRecheckPrompt({ objection: 'line 2' })]) {
    assert.ok(p.includes("LaTeX between single dollar signs"), p);
    assert.ok(p.includes('$\\frac{3}{4}$'));
    assert.ok(!/no LaTeX|plain text only/.test(p));
  }
});

done();
