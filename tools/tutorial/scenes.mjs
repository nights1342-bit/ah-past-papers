// What happens in the tutorial video, scene by scene. Each scene opens a fresh copy of the site, so any one can be changed and drawn again
// by itself. `name` is the heading on the screen and in the Tutorial tab, `text` is what the tab says about it, `run` is what the viewer
// sees and `before` sets the page up first. The steps (say, click, cam, scroll...) are the methods of Scene in render.mjs.
// Show only what the student copy has.

export const NOW = Date.UTC(2027, 0, 18, 16, 30); // the day the video is set on, so the countdowns do not change from one drawing to the next

// A student part of the way through: marks, failed questions, daily counts and the last paper opened, in the site's own storage.
export function seed(data) {
  const tracker = {}; const failed = {};
  const mark = (paperId, how) => {
    const p = data.papers.find((x) => x.id === paperId);
    p.questions.forEach((q, i) => {
      const m = how[i % how.length]; const key = `${paperId}__${q.n}`;
      if (m === 'c' || m === 'w') tracker[key] = { done: true, mark: null };
      if (m === 'w' || m === 'r') failed[key] = { paperId, n: String(q.n), savedAt: NOW - (i + 1) * 864e5 };
    });
  };
  mark('maths-2026-p1', 'cccwccc'); mark('maths-2026-p2', 'ccwccrcccc-ccwcc'); mark('maths-2024-p1', 'ccc-cw--'); mark('maths-2023-p2', 'cc-rc---c');
  mark('physics-2026', 'ccwccc-c'); mark('physics-2025', 'cc-cwr--'); mark('mechanics-2026', 'cccwcr--cc'); mark('mechanics-2025', 'c-cc----');
  tracker['maths-2026-p1'] = { done: true, mark: 29 };
  const day = (n) => new Date(NOW - n * 864e5).toISOString().slice(0, 10);
  const counts = [3, 9, 6, 8, 4, 7, 5, 0, 6, 3, 0, 8, 5, 2];
  return {
    'ah-tutorial-seen-v1': '1', 'ah-whatsnew-seen-v1': '999.0',
    'ah-progress-v1': JSON.stringify({ tracker, failed }),
    'ah-activity-v1': JSON.stringify({ days: Object.fromEntries(counts.map((n, i) => [day(i), n]).filter(([, n]) => n)), today: day(0), keys: ['maths-2026-p1__1', 'maths-2026-p1__2', 'physics-2026__1'] }),
    'ah-last-set-v1': JSON.stringify({ subject: 'maths', id: 'maths-2024-p1', i: 3, t: NOW - 36e5 }),
  };
}

/* ---------- handwriting: letters as pen strokes, in a box 1 high ---------- */
const arc = (cx, cy, rx, ry, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
const PEN = {
  0: [0.56, [arc(0.28, 0.5, 0.25, 0.47, -90, 270, 20)]], 1: [0.36, [[[0.06, 0.24], [0.22, 0.04], [0.21, 0.98]]]],
  2: [0.58, [[...arc(0.28, 0.27, 0.22, 0.24, -170, 25), [0.3, 0.66], [0.05, 0.96], [0.55, 0.95]]]],
  4: [0.6, [[[0.36, 0.04], [0.04, 0.64], [0.56, 0.62]], [[0.4, 0.36], [0.38, 0.99]]]], 5: [0.56, [[[0.48, 0.05], [0.13, 0.06], [0.1, 0.44], ...arc(0.25, 0.67, 0.25, 0.28, -100, 140)]]],
  8: [0.56, [[...arc(0.28, 0.26, 0.19, 0.22, -40, -270), ...arc(0.28, 0.73, 0.23, 0.25, -90, 200), [0.44, 0.13]]]],
  x: [0.58, [[[0.06, 0.42], [0.2, 0.46], [0.36, 0.92], [0.52, 0.94]], [[0.52, 0.42], [0.28, 0.72], [0.04, 0.96]]]],
  '-': [0.62, [[[0.1, 0.62], [0.5, 0.6]]]], '+': [0.68, [[[0.1, 0.61], [0.56, 0.6]], [[0.33, 0.38], [0.33, 0.84]]]], '=': [0.7, [[[0.1, 0.5], [0.56, 0.48]], [[0.1, 0.72], [0.56, 0.7]]]], ' ': [0.3, []],
};
// ^ starts a raised part and _ ends it: 'x^-4_'
export function write(text, x, y, size) {
  const lines = []; let up = false; let at = x;
  for (const ch of text) {
    if (ch === '^') { up = true; continue; } if (ch === '_') { up = false; continue; }
    const k = up ? size * 0.56 : size; const top = up ? y - size * 0.2 : y; const [w, strokes] = PEN[ch];
    for (const st of strokes) {
      const pts = [];
      st.forEach(([px, py], i) => { // short steps, so the pen moves evenly
        const b = [at + px * k, top + py * k]; const a = pts[pts.length - 1];
        if (i) { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5)); for (let j = 1; j < n; j++) pts.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); }
        pts.push(b);
      });
      lines.push(pts);
    }
    at += w * k + size * 0.07;
  }
  return lines;
}
const curve = (f, a, b, n = 60) => [Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, f(x)]; })];

const BLUE = '#7dd3fc'; const PINK = '#ff8fd3'; const GREEN = '#6ee7b7'; const AMBER = '#ffb85c'; const VIOLET = '#c4a1ff'; const YELLOW = '#ffd84d';

export const SCENES = [
  { id: 'intro', name: 'Welcome', accent: BLUE, text: 'What this video covers.',
    async run(s) { await s.page.evaluate(() => stage.title({ big: 'Welcome to Summit', small: 'How to use every part of the site', ms: 4300 })); await s.wait(4.3); await s.page.evaluate(() => stage.title(null)); await s.page.evaluate(() => { stage.fade(1, 1); }); } },

  { id: 'home', name: 'Home', accent: BLUE, text: 'The bookshelf, your exam countdown, today\u2019s target, your streak and the topics that need work.',
    async run(s) {
      await s.say('Your library is a shelf of books: past papers, topics, a textbook and new questions.');
      await s.wait(0.6);
      for (const b of ['maths-topics', 'maths-textbook', 'physics-papers', 'physics-topics', 'mechanics-papers', 'style']) { await s.move(`[data-book="${b}"]`, 0.42); await s.wait(0.2); }
      await s.say('The countdown shows the days left until your next exam.');
      await s.move('.dash-countdown', 0.7); await s.cam(1.7, '.dash-countdown', 0.8); await s.wait(1.7);
      await s.cam(1, undefined, 0.7);
      await s.say('Scroll down for today\u2019s target and your exam dates.');
      await s.scroll('.today-card', 1); await s.move('.today-card .btn.go', 0.6); await s.wait(1.8);
      await s.say('See how much you have done, your accuracy and your streak.');
      await s.scroll('.stat-tiles', 0.9); await s.move('.stat-tile:nth-child(3)', 0.6); await s.wait(1.8);
      await s.say('Needs work lists the topics you keep getting wrong.');
      await s.move('.work-list li a', 0.7); await s.cam(1.5, '.work-list', 0.8); await s.wait(1.9);
      await s.cam(1, undefined, 0.5);
    } },

  { id: 'around', name: 'Finding your way', accent: BLUE, text: 'The sidebar, and the search box that finds any topic, paper or question.',
    async run(s) {
      await s.say('The sidebar goes everywhere. Open a subject to see its topics.');
      await s.move('#tab-maths', 0.6); await s.cam(1.45, [300, 380], 0.8);
      await s.click('[aria-controls="tree-maths"]'); await s.wait(1.7);
      await s.cam(1, undefined, 0.7);
      await s.say('Search finds any topic, paper or question.');
      await s.click('.top-search-input'); await s.cam(1.45, [1000, 240], 0.7, false);
      await s.type('binomial', 11); await s.wait(1.5);
      await s.key('ArrowDown'); await s.wait(0.3); await s.key('ArrowDown'); await s.wait(1.1);
      await s.cam(1, undefined, 0.5);
    } },

  { id: 'subject', name: 'Subject pages', accent: BLUE, text: 'Everything there is for Maths, Physics or Mechanics on one page.',
    async run(s) {
      await s.say('Each subject has its own page, with everything for it in one place.');
      await s.click('#tab-maths', { after: 0.7 });
      await s.scroll('.hub-grid', 0.9, 110);
      for (const t of ['papers', 'topics', 'daily']) { await s.move(`.hub-card[href="#maths/${t}"]`, 0.4); await s.wait(0.15); }
      await s.wait(0.9);
    } },

  { id: 'papers', name: 'Past papers', accent: BLUE, text: 'Every paper on the site, with its marking instructions and course report. Filter by year or difficulty.',
    async run(s) {
      await s.say('Press a book to open it.');
      await s.click('[data-book="maths-papers"]', { after: 1.6 }); await s.wait(0.5);
      if (await s.site.locator('.shelf').count()) { await s.click('.open-book', { after: 1.5 }); }
      await s.settle(300);
      await s.say('Maths papers go back to 2001. The rings show what you have done.');
      await s.scroll(330, 0.9); await s.move('.set-card >> nth=1', 0.6); await s.wait(1.3);
      await s.say('Filter by year, source or difficulty.');
      await s.scroll(150, 0.5); await s.click('.filter-fold summary'); await s.wait(1.6);
      await s.click('.filter-fold summary', { seconds: 0.2 });
      await s.say('A paper\u2019s page has the full paper, its marking and the course report.');
      await s.click('a[href="#maths/papers/maths-2025-p1"].ring-card', { after: 0.6 }); await s.settle(300);
      const row = s.site.locator('.links a, .links button, .reader-open').filter({ visible: true });
      const n = Math.min(3, await row.count());
      if (n) await s.cam(1.35, row.nth(0), 0.8);
      for (let i = 0; i < n; i++) { await s.move(row.nth(i), 0.45); await s.wait(0.35); }
      await s.wait(0.6); await s.cam(1, undefined, 0.6);
      await s.say('Or go through it one question at a time.');
      await s.click('.hero-action .btn.go', { after: 1.2 });
    } },

  { id: 'questions', name: 'Answering a question', accent: BLUE, text: 'Write your working under the question, check the answer, mark yourself and leave a note.',
    async before(s) { await s.open('#maths/practice/maths-2025-p1/1'); },
    async run(s) {
      await s.say('Write your working under the question with a mouse, pen or finger.');
      const pad = await s.box('.ink-canvas');
      await s.cam(1.25, [pad.x + 420, 330], 0.8);
      await s.draw(write('x^-4_ -12x^-2_ +54 -108x^2_ +81x^4_', pad.x + 40, pad.y + 52, 46), 1900);
      await s.wait(0.6);
      await s.say('Change colour, highlight, rub out, or use shapes and a ruler.');
      await s.click('.ink-colour[data-colour="#4ade80"]', { after: 0.1 });
      await s.draw([[[pad.x + 40, pad.y + 122], [pad.x + 340, pad.y + 118], [pad.x + 700, pad.y + 122]]], 900);
      for (const t of ['hi', 'er', 'shape', 'ruler']) { await s.move(`.pad-bar [data-tool="${t}"]`, 0.3); await s.wait(0.22); }
      await s.cam(1, undefined, 0.6);
      await s.say('Press Show answer to see the marking instructions.');
      await s.click('.q-show', { after: 1, settle: 500 }); await s.wait(2.1);
      await s.say('Then mark yourself: Correct, Wrong, or Revisit to come back later.');
      await s.click('.q-mark.is-c', { after: 0.4 }); await s.cam(1.5, '.q-mark.is-w', 0.6); await s.wait(1.5);
      await s.cam(1, undefined, 0.5);
      await s.say('Move on with Next. Your working saves as you go.');
      await s.click('.q-bar .btn.go', { after: 0.7, settle: 300 });
      await s.click('.q-mark.is-w', { after: 0.7 });
      await s.say('Add a note to yourself under any question.');
      await s.click(s.site.locator('.q-mark', { hasText: 'Note' }).first(), { after: 0.2 });
      await s.scroll('.ink-note', 0.5, 260); await s.type('Quotient rule: bottom first!', 17); await s.wait(1.1);
    } },

  { id: 'tools', name: 'Timer and formula sheet', accent: BLUE, text: 'Time yourself against a real paper, and open the formula sheet beside any question.',
    async before(s) { await s.open('#maths/practice/maths-2025-p1/3'); },
    async run(s) {
      await s.say('Time yourself. The clock keeps running as you move around the site.');
      await s.click('.page-top .timer-open', { after: 0.5 });
      await s.cam(1.3, '.timer-box', 0.7, false);
      await s.click('.timer-preset >> nth=1', { after: 0.2 }); await s.click('.timer-go', { after: 1.9 });
      await s.click(s.site.locator('.timer-dialog .btn', { hasText: 'Close' }), { after: 0.2 }); await s.cam(1, undefined, 0.5);
      await s.say('The formula sheet is one press away on every question.');
      await s.click('.formulae-open', { after: 0.6, settle: 1500 }); await s.settle(600); await s.wait(2.3);
    } },

  { id: 'topics', name: 'Questions by topic', accent: '#8fa8ff', text: 'Past paper questions sorted by topic, with filters, answers and a list of what is left.',
    async before(s) { await s.open('#maths/topics'); },
    async run(s) {
      await s.say('Practise one topic at a time, with questions from every year.');
      await s.scroll(150, 0.8); await s.move('.topic-grid li:nth-child(3) a', 0.6); await s.wait(0.6);
      await s.click('.topic-grid li:nth-child(1) a', { after: 0.9 });
      await s.say('Search the questions, pick the years, or hide the ones you have done.');
      await s.cam(1.25, '.filters', 0.7); await s.move(s.site.locator('.filters select').first(), 0.6); await s.wait(0.6); await s.move(s.site.locator('.filters input[type="checkbox"]').first(), 0.7); await s.wait(0.9);
      await s.cam(1, undefined, 0.5);
      await s.say('Tick a question as done, save it as failed, or send it to the sketch pad.');
      await s.scroll('.card.result', 0.9); await s.settle(500); await s.wait(0.4);
      await s.scroll('.card.result .pad-actions', 0.8, 520); await s.move('.pad-add', 0.5); await s.wait(0.3);
      const row = s.site.locator('.card.result').first().locator('.pad-actions .btn');
      for (let i = 1; i < Math.min(3, await row.count()); i++) { await s.move(row.nth(i), 0.5); await s.wait(0.4); }
      await s.wait(0.6);
    } },

  { id: 'style', name: 'Past Paper Style Questions', accent: '#5fe0ee', text: 'A book of 600 new questions with mark schemes, 10 for every topic of all three subjects.',
    async run(s) {
      await s.say('Want more practice? Open Past Paper Style Questions.');
      await s.move('[data-book="style"]', 0.7); await s.wait(0.6);
      await s.click('[data-book="style"]', { seconds: 0.1, after: 1.6 }); await s.settle(300);
      await s.say('It has 10 new questions for every topic, in all three subjects.');
      await s.wait(0.6); await s.click('.style-subjects a >> nth=1', { after: 0.9 }); await s.click('.style-subjects a >> nth=0', { seconds: 0.4, after: 0.5 });
      await s.click('.topic-grid .topic-card >> nth=0', { after: 0.6, settle: 600 });
      await s.say('They work just like past paper questions, with space for your working.');
      await s.wait(2.2);
      await s.say('Show answer opens the mark scheme: one mark for each numbered point.');
      await s.click('.q-show', { after: 1, settle: 500 }); await s.wait(2.4);
    } },

  { id: 'textbook', name: 'Maths textbook', accent: VIOLET, text: 'The Zeta Maths textbook, which opens in a new tab, and the page each chapter starts on.',
    async run(s) {
      await s.say('The Zeta Maths textbook opens in a new tab, on Zeta\u2019s own site.');
      await s.move('[data-book="maths-textbook"]', 0.6); await s.wait(0.4); await s.move('.open-book', 0.6); await s.cam(1.5, '.open-book', 0.6); await s.wait(1.4); await s.cam(1, undefined, 0.5);
      await s.open('#maths/textbook');
      await s.say('Its page under Maths lists the chapters, and where each one starts.');
      await s.scroll(150, 0.8);
      for (const n of [2, 5, 6]) { await s.move(`.ring-card >> nth=${n}`, 0.5); await s.wait(0.2); }
      await s.wait(1.1);
    } },

  { id: 'worksheet', name: 'Worksheet builder', accent: AMBER, text: 'Pick topics and years, add the questions you want and make a PDF with solutions.',
    async before(s) { await s.open('#maths/worksheet'); },
    async run(s) {
      await s.say('Make your own worksheet. Choose a year, a paper or a topic.');
      await s.click(s.site.locator('.ws-years .check', { hasText: '2025' }), { after: 0.6, settle: 300 }); await s.wait(0.7);
      await s.say('Add the questions you want.');
      await s.click('.ws-add >> nth=0', { after: 0.4 }); await s.scroll('.ws-q >> nth=1', 0.6, 130); await s.click('.ws-add >> nth=1', { after: 0.3 }); await s.scroll('.ws-q >> nth=2', 0.6, 130); await s.click('.ws-add >> nth=2', { after: 0.3 });
      await s.scroll(0, 0.7);
      await s.say('Then turn them into a PDF, with solutions if you like.');
      await s.click('.ws-tab >> nth=1', { after: 0.9 });
      await s.click('.ws-generate', { after: 0.4, settle: 2500 });
      for (let i = 0; i < 40 && !(await s.site.locator('.ws-viewer[open]').count()); i++) { await s.page.clock.runFor(30); await s.settle(200); }
      await s.settle(3000); await s.wait(2.6);
    } },

  { id: 'more', name: 'More practice', accent: PINK, text: 'The daily question, extra question PDFs, topic stats and exam information.',
    async before(s) { await s.open('#maths/daily'); },
    async run(s) {
      const jump = async (h) => { await s.site.evaluate((x) => { window.location.hash = x; }, h); await s.settle(300); };
      await s.say('Daily Question: one question a day, the same for everyone.');
      await s.move(s.site.locator('.mk-toggle').first(), 0.8); await s.wait(1.7);
      await jump('#physics/extra');
      await s.say('Extra Questions: more practice PDFs, sorted by topic.');
      await s.move('.ring-card >> nth=3', 0.7); await s.wait(1.6);
      await jump('#maths/stats');
      await s.say('Topic Stats: how often each topic has come up in real exams.');
      await s.move(s.site.locator('.btn', { hasText: 'Practise' }).first(), 0.7); await s.wait(1.9);
      await jump('#maths/info');
      await s.say('Revision Info: your exam date and what the course covers.');
      await s.scroll(160, 1.6); await s.wait(1);
    } },

  { id: 'sketch', name: 'Sketch pad', accent: VIOLET, text: 'A big page for rough working, with shapes, a ruler and keyboard shortcuts.',
    async before(s) { await s.open('#sketch'); },
    async run(s) {
      await s.say('Sketch is a big blank page for rough working.');
      const c = s.site.locator('#sketch-root canvas, .page canvas').filter({ visible: true }).last();
      const b = await c.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top }; });
      const y0 = Math.min(b.y + 190, 560);
      await s.draw([[[b.x + 60, y0], [b.x + 480, y0]], [[b.x + 90, y0 + 90], [b.x + 90, y0 - 130]]], 1300);
      await s.click('.pad-bar [data-colour="#5fb0ff"]', { after: 0.1, seconds: 0.5 });
      await s.draw(curve((x) => y0 - 100 * Math.sin((x - b.x - 90) / 58), b.x + 90, b.x + 455), 800);
      await s.say('It has shapes, a ruler, more colours and different kinds of paper.');
      await s.click('.pad-bar [data-tool="shape"]', { after: 0.3, seconds: 0.5 });
      await s.draw([Array.from({ length: 24 }, (_, i) => [b.x + 540 + i * 7.5, y0 - 110 + i * 6.5])], 420);
      await s.click('.pad-bar [data-action="paper"]', { after: 0.9, seconds: 0.5 });
      await s.say('Go full screen, or save your page as a picture.');
      await s.move('.pad-bar [data-action="save-png"]', 0.5); await s.wait(0.4);
      await s.click('.pad-bar [data-action="fullscreen"]', { after: 1.8 });
    } },

  { id: 'notes', name: 'Notes', accent: YELLOW, text: 'Typed notes, whiteboards, and your own pictures and PDFs, sorted by subject.',
    async before(s) { await s.open('#notes'); },
    async run(s) {
      await s.say('Notes keeps everything you write. Start a typed note.');
      await s.click(s.site.locator('.btn', { hasText: 'Typed note' }).first(), { after: 0.3 });
      await s.click(s.site.locator('.notes-field-title input').first(), { seconds: 0.4, after: 0.1 }); await s.type('Integration by parts', 20);
      await s.click('.notes-body', { seconds: 0.5, after: 0.1 }); await s.type('Pick u to be the part that gets **simpler**.', 24);
      await s.wait(0.7);
      await s.say('Or draw on a whiteboard.');
      await s.scroll(0, 0.4);
      await s.click(s.site.locator('.btn', { hasText: '+ Whiteboard' }).first(), { after: 0.5, settle: 700 });
      const c = s.site.locator('.board-host canvas, .notes-editor canvas, #notes-root canvas').filter({ visible: true }).last();
      await s.scroll(c, 0.6, 250);
      const b = await c.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top }; });
      await s.draw(write('x^2_ + 4x = 12', b.x + 40, b.y + 60, 52), 1700); await s.wait(0.6);
      await s.say('You can bring in your own pictures and PDFs as well.');
      await s.scroll(0, 0.6); await s.move(s.site.locator('.btn', { hasText: 'Import files' }).first(), 0.5); await s.cam(1.6, s.site.locator('.btn', { hasText: 'Import files' }).first(), 0.7); await s.wait(1.6); await s.cam(1, undefined, 0.5);
    } },

  { id: 'progress', name: 'Tracker and Failed', accent: GREEN, text: 'Type your mark to get your percentage and grade, and redo the questions you got wrong.',
    async before(s) { await s.open('#tracker'); },
    async run(s) {
      await s.say('Tracker lists every paper. Type your mark to see your grade.');
      await s.scroll('tr[data-paper="maths-2026-p1"]', 0.9, 300);
      await s.click('tr[data-paper="maths-2026-p2"] input.mark', { after: 0.2 }); await s.type('63', 5);
      await s.click('tr[data-paper="maths-2026-p2"] input.done', { after: 0.4, seconds: 0.4 });
      await s.cam(1.35, 'tr[data-paper="maths-2026-p2"]', 0.7); await s.wait(2); await s.cam(1, undefined, 0.5);
      await s.say('Failed keeps every question you marked Wrong or Revisit.');
      await s.scroll(0, 0.4); await s.click('#tab-failed', { after: 0.4 });
      await s.scroll('.failed-item', 0.8, 90); await s.wait(1);
      await s.say('Try one again, then take it off the list.');
      await s.move(s.site.locator('.failed-item').first().locator('.btn', { hasText: 'Remove' }).first(), 0.7); await s.wait(1.6);
    } },

  { id: 'account', name: 'Your account', accent: BLUE, text: 'Log in to keep your marks, working and notes on every device.',
    async run(s) {
      await s.say('Log in, and your marks, working and notes follow you to any device.');
      const btn = s.site.locator('button', { hasText: 'Log in or sign up' }).first();
      await s.move(btn, 0.7); await s.cam(1.4, btn, 0.6); await s.click(btn, { seconds: 0.1, after: 0.2 }); await s.cam(1, undefined, 0.5); await s.wait(2);
    } },

  { id: 'phone', name: 'On your phone', accent: GREEN, w: 390, h: 780, text: 'Add the site to your home screen and save it for use without internet.',
    async run(s) {
      await s.say('Everything works on a phone or tablet too.');
      await s.wait(1); await s.scroll(420, 1.2); await s.wait(0.7);
      await s.say('Add it to your home screen, or save it to use without internet.');
      await s.scroll('#phone', 1.6, 20); await s.wait(1); await s.move(s.site.locator('#phone .btn', { hasText: 'Save for offline' }).first(), 0.6).catch(() => {}); await s.wait(1.9);
    } },

  { id: 'outro', name: 'Watch this again', accent: BLUE, text: 'The Tutorial tab, and What\u2019s new for changes to the site.',
    async run(s) {
      await s.say('This video lives in the Tutorial tab. Press a part to jump to it.');
      await s.move('#tab-tutorial', 0.7); await s.cam(1.7, '#tab-tutorial', 0.7); await s.click('#tab-tutorial', { seconds: 0.1, after: 0.3 }); await s.cam(1, undefined, 0.7);
      await s.scroll('.tutorial-parts', 1, 300); await s.wait(1.5);
      await s.say('What\u2019s new tells you when something changes.');
      await s.scroll(0, 0.4); await s.click('#tab-whatsnew', { after: 1.5 });
      await s.page.evaluate(() => { stage.fade(1, 250); }); await s.wait(0.3);
      await s.page.evaluate(() => stage.title({ big: 'Good luck!', small: 'Pick a book and start with one question', ms: 3600 })); await s.wait(3.6);
    } },
];
