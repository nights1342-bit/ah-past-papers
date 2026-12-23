// Makes the tutorial video (tutorial/tutorial.mp4 and tutorial/poster.jpg) by using the real site, one frame at a time. See README.md.
//
//   node tools/tutorial/render.mjs                 time every scene, write the list of parts into index.html, then draw every scene and join them
//   node tools/tutorial/render.mjs --dry           only time the scenes: a quick check that everything they press is still on the site
//   node tools/tutorial/render.mjs --preview       the same as --dry, and a sheet of small pictures of each scene, one a second, in the work folder
//   node tools/tutorial/render.mjs --only notes    draw just these scenes again (names from scenes.mjs, commas between) and join
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readSiteData } from '../site-data.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..');
// Playwright and ffmpeg-static are not dependencies of this repository. TUTORIAL_MODULES names a folder they are installed in.
const need = createRequire(pathToFileURL(path.join(process.env.TUTORIAL_MODULES || ROOT, 'x.js')));
const { chromium } = need('playwright');
const FFMPEG = process.env.FFMPEG || need('ffmpeg-static');
const WORK = process.env.TUTORIAL_WORK || path.join(ROOT, 'node_modules', '.tutorial');
const { SCENES, seed, NOW } = await import('./scenes.mjs');

const FPS = 30;
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
const PREVIEW = process.argv.includes('--preview');
const DRY = PREVIEW || process.argv.includes('--dry');
const only = arg('--only') ? arg('--only').split(',') : null;
const JOBS = Number(process.env.TUTORIAL_JOBS || 5);
fs.mkdirSync(WORK, { recursive: true });
fs.mkdirSync(path.join(ROOT, 'tutorial'), { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const INDEX = path.join(ROOT, 'index.html');
function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = rel === '/stage.html' ? path.join(here, 'stage.html') : path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    // The site hides the part about phones when it is shown inside another page, which it is here.
    if (file === INDEX) res.end(fs.readFileSync(file, 'utf8').replace('window.self !== window.top', 'false'));
    else fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

class Scene {
  constructor(def, { page, site, cdp, sink }) { Object.assign(this, { def, page, site, cdp, sink, frames: 0, clock: 0, last: null }); }
  get ms() { return (this.frames * 1000) / FPS; }

  async frame() {
    const next = Math.round(((this.frames + 1) * 1000) / FPS);
    const dt = next - this.clock;
    this.clock = next;
    this.frames += 1;
    const pos = await this.page.evaluate((d) => { const p = stage.tick(d); return [p.x, p.y]; }, dt);
    if (!this.last || Math.abs(this.last[0] - pos[0]) + Math.abs(this.last[1] - pos[1]) > 0.2) { await this.page.mouse.move(pos[0], pos[1]); this.last = pos; }
    await this.page.clock.runFor(dt);
    if (this.sink) await this.sink(this);
  }
  async wait(seconds) { const n = Math.round(seconds * FPS); for (let i = 0; i < n; i++) await this.frame(); }
  // Lets pictures, files and the site's own saving finish while the video stands still.
  async settle(ms = 120) {
    for (let i = 0; i < 60; i++) {
      await this.page.evaluate(() => stage.animations(0));
      await this.page.waitForTimeout(i ? 60 : ms);
      const busy = await this.site.evaluate(() => [...document.images].some((im) => { const r = im.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && !im.complete; }));
      if (!busy) return;
    }
  }
  loc(sel) { return typeof sel === 'string' ? this.site.locator(sel).first() : sel; }
  async box(sel) {
    const l = this.loc(sel);
    await l.waitFor({ state: 'visible', timeout: 6000 });
    return l.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  }
  async point(to) { if (Array.isArray(to)) return to; const b = await this.box(to); return [b.x + b.w / 2, b.y + b.h / 2]; }

  async cap(title, text) { await this.page.evaluate(([a, b]) => stage.caption(a, b), [title, text]); }
  async say(text) { await this.cap(this.def.name, text); }
  async move(to, seconds = 0.7) {
    if (!Array.isArray(to)) { const b = await this.box(to); const H = this.def.h || 720; if (b.y + b.h / 2 < 60 || b.y + b.h / 2 > H - 20) await this.scroll(to, 0.6, H * 0.55); }
    const [x, y] = await this.point(to); await this.page.evaluate(([a, b, ms]) => stage.tween('cur', { x: a, y: b }, ms), [x, y, seconds * 1000]); await this.wait(seconds + 0.05);
  }
  async cam(z, to = [this.def.w ? this.def.w / 2 : 640, 360], seconds = 0.9, wait = true) { const [x, y] = await this.point(to); await this.page.evaluate(([a, b, c, ms]) => stage.tween('cam', { x: a, y: b, z: c }, ms), [x, y, z, seconds * 1000]); if (wait) await this.wait(seconds); }
  async click(to, { seconds = 0.7, after = 0.35, settle = 120 } = {}) {
    if (to) await this.move(to, seconds);
    await this.page.evaluate(() => stage.press());
    await this.page.mouse.down(); await this.wait(0.07); await this.page.mouse.up();
    await this.settle(settle);
    await this.wait(after);
  }
  async type(text, perSecond = 15) { for (const ch of text) { await this.page.keyboard.type(ch); await this.wait(1 / perSecond); } }
  async key(k) { await this.page.keyboard.press(k); await this.settle(); }
  async scroll(to, seconds = 0.9, offset = 90) {
    const h = typeof to === 'number' ? null : await this.loc(to).elementHandle();
    await this.site.evaluate(([el, n, ms, off]) => { const root = document.scrollingElement; const y = el ? el.getBoundingClientRect().top + root.scrollTop - off : n; parent.stage_scroll(root, Math.max(0, Math.min(root.scrollHeight - innerHeight, y)), ms); }, [h, h ? 0 : to, seconds * 1000, offset]);
    await this.wait(seconds + 0.05); await this.settle();
  }
  // Goes to a page of the site by its address, without showing it: for the start of a scene.
  async open(hash) { await this.site.evaluate((x) => { window.location.hash = x; }, hash); await this.page.clock.runFor(50); await this.settle(300); }
  // Draws lines with the mouse held down. lines: [[[x, y], ...], ...] in the site's pixels.
  async draw(lines, speed = 900) {
    for (const line of lines) {
      const put = async ([x, y]) => { const p = await this.page.evaluate(([a, b]) => { const q = stage.put(a, b); return [q.x, q.y]; }, [x, y]); await this.page.mouse.move(p[0], p[1]); this.last = p; };
      await put(line[0]);
      await this.page.mouse.down();
      let run = 0;
      for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1]; const [bx, by] = line[i];
        run += Math.hypot(bx - ax, by - ay);
        await put(line[i]);
        if (run >= speed / FPS) { run = 0; await this.frame(); }
      }
      await this.page.mouse.up();
      await this.frame();
    }
  }
}

async function runScene(browser, server, def, { from = 0, total = 0, file = null, preview = null }) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block', locale: 'en-GB', timezoneId: 'Europe/London', colorScheme: 'dark' });
  await context.route((u) => !u.href.startsWith(server.url) && !/^(data|blob|about):/.test(u.href), (route) => (/\/gate\/status$/.test(route.request().url())
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"required":false}' }) : route.abort()));
  await context.addInitScript((items) => {
    if (window === window.top) window.stage_scroll = (el, y, ms) => stage.scrollTo(el, y, ms);
    if (window === window.top) return;
    if (!localStorage.getItem('seeded')) { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v); localStorage.setItem('seeded', '1'); }
    try { ServiceWorkerContainer.prototype.register = async () => ({}); } catch (e) { /* no service workers here */ }
    // Smooth scrolling runs on the browser's own clock, so it is handed to the stage, which moves it frame by frame.
    const native = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scroll(o) {
      if (!o || o.behavior !== 'smooth') { native.call(this, o); return; }
      const root = document.scrollingElement; const y0 = root.scrollTop;
      native.call(this, { ...o, behavior: 'instant' });
      const y1 = root.scrollTop; root.scrollTop = y0;
      window.top.stage_scroll(root, y1, 700);
    };
    const css = () => { const st = document.createElement('style'); st.textContent = '*{caret-color:transparent!important;scrollbar-width:none!important}'; document.documentElement.append(st); };
    if (document.documentElement) css(); else addEventListener('DOMContentLoaded', css);
  }, seed(readSiteData(fs.readFileSync(INDEX, 'utf8'))));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(`${server.url}/stage.html`);
  await page.clock.pauseAt(new Date(NOW + 1000));
  await page.evaluate((o) => stage.setup(o), { accent: def.accent, w: def.w, h: def.h, from, total });
  await page.evaluate(() => new Promise((ok) => { const f = document.getElementById('site'); f.onload = ok; f.src = '/index.html'; }));
  let site = null; // on a busy computer the frame can take a moment to know its address
  for (let i = 0; i < 100 && !site; i++) { site = page.frames().find((f) => f.url().endsWith('/index.html')); if (!site) await page.waitForTimeout(50); }
  for (let i = 0; i < 40 && !(await site.locator('#main-panel').count()); i++) { await page.clock.runFor(50); await page.waitForTimeout(50); }
  await page.clock.runFor(2000); // the launch fade

  let encoder = null; let sink = null; const cdp = await context.newCDPSession(page);
  if (file) {
    encoder = spawn(FFMPEG, ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-threads', '2', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    sink = async () => {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true });
      if (!encoder.stdin.write(Buffer.from(data, 'base64'))) await new Promise((ok) => encoder.stdin.once('drain', ok));
    };
  }
  if (preview) {
    encoder = spawn(FFMPEG, ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '1', '-i', '-', '-vf', 'scale=640:-1,tile=4x7:padding=6', '-frames:v', '1', '-q:v', '3', preview], { stdio: ['pipe', 'inherit', 'inherit'] });
    encoder.stdin.on('error', () => {});
    sink = async (sc) => { if (sc.frames % FPS === 20) encoder.stdin.write(Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).data, 'base64')); };
  }
  const scene = new Scene(def, { page, site, cdp, sink: null });
  try {
    if (def.before) await def.before(scene);
    await scene.settle(200);
    scene.sink = sink; scene.frames = 0; scene.clock = 0;
    await page.evaluate(() => { s.t = 0; stage.fade(0, 300); });
    await def.run(scene);
    await page.evaluate(() => { stage.fade(1, 250); stage.caption('', ' '); });
    await scene.wait(0.3);
  } catch (e) {
    await page.screenshot({ path: path.join(WORK, `failed-${def.id}.png`) }).catch(() => {});
    throw new Error(`scene "${def.id}": ${e.message}`);
  } finally {
    if (encoder) { encoder.stdin.end(); await new Promise((ok) => encoder.on('close', ok)); }
    await context.close();
  }
  if (errors.length) console.warn(`scene "${def.id}": the page reported ${errors.join(' | ')}`);
  return scene.frames / FPS;
}

async function pool(list, work) {
  const left = [...list]; const failures = [];
  await Promise.all(Array.from({ length: Math.min(JOBS, left.length) }, async () => { while (left.length) { const x = left.shift(); try { await work(x); } catch (e) { failures.push(e); console.error(e.message); } } }));
  if (failures.length) process.exitCode = 1;
  return !failures.length;
}

const server = await serve();
const browser = await chromium.launch(process.env.TUTORIAL_CHANNEL ? { channel: process.env.TUTORIAL_CHANNEL } : {});
const timesFile = path.join(WORK, 'times.json');
const times = fs.existsSync(timesFile) ? JSON.parse(fs.readFileSync(timesFile, 'utf8')) : {};
const chosen = only ? SCENES.filter((x) => only.includes(x.id)) : SCENES;
try {
  // 1. How long is every scene? They are run without taking pictures.
  const started = Date.now();
  if (!(await pool(chosen, async (d) => { times[d.id] = await runScene(browser, server, d, { preview: PREVIEW ? path.join(WORK, `sheet-${d.id}.jpg`) : null }); }))) throw new Error('a scene could not be run');
  fs.writeFileSync(timesFile, JSON.stringify(times));
  let at = 0;
  const starts = {};
  for (const d of SCENES) { starts[d.id] = at; at += times[d.id] || 0; }
  console.log(SCENES.map((d) => `${d.id} ${(times[d.id] || 0).toFixed(1)}s`).join(', '), `| ${at.toFixed(1)}s in all, timed in ${Math.round((Date.now() - started) / 1000)}s`);
  if (!DRY) {
    // 2. The list of parts in the Tutorial tab, so that its times are the video's.
    const parts = SCENES.filter((d) => d.text).map((d) => `  [${Math.round((starts[d.id] + (d.id === SCENES[0].id ? 0 : 0.1)) * 10) / 10}, ${JSON.stringify(d.name)}, ${JSON.stringify(d.text)}],`).join('\n');
    const html = fs.readFileSync(INDEX, 'utf8');
    fs.writeFileSync(INDEX, html.replace(/(const TUTORIAL_PARTS = \[\n)[\s\S]*?(\];)/, (_a, b, c) => `${b}${parts}\n${c}`));
    // 3. Draw.
    const drawing = Date.now();
    if (!(await pool(chosen, async (d) => { const t = Date.now(); await runScene(browser, server, d, { from: starts[d.id] * 1000, total: at * 1000, file: path.join(WORK, `${d.id}.mp4`) }); console.log(`drew ${d.id} in ${Math.round((Date.now() - t) / 1000)}s`); }))) throw new Error('a scene could not be drawn');
    console.log(`drawn in ${Math.round((Date.now() - drawing) / 1000)}s`);
    // 4. Join, smaller than it was drawn: the video opens by itself for everyone, phones on mobile data included.
    const list = path.join(WORK, 'list.txt');
    fs.writeFileSync(list, SCENES.map((d) => `file '${path.join(WORK, `${d.id}.mp4`).replace(/\\/g, '/')}'`).join('\n'));
    const ff = (...a) => { const r = spawnSync(FFMPEG, ['-y', '-v', 'error', ...a], { stdio: 'inherit' }); if (r.status) throw new Error('ffmpeg failed'); };
    ff('-f', 'concat', '-safe', '0', '-i', list, '-vf', 'scale=1600:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '30', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', String(FPS * 8), '-movflags', '+faststart', '-an', path.join(ROOT, 'tutorial', 'tutorial.mp4'));
    ff('-ss', '2.4', '-i', path.join(WORK, `${SCENES[0].id}.mp4`), '-frames:v', '1', '-vf', 'scale=1280:-1', '-q:v', '4', path.join(ROOT, 'tutorial', 'poster.jpg'));
    console.log(`tutorial.mp4 is ${(fs.statSync(path.join(ROOT, 'tutorial', 'tutorial.mp4')).size / 1e6).toFixed(1)} MB`);
  }
} finally { await browser.close(); server.close(); }
