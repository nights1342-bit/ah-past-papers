// Starts the Worker in the real Workers runtime (wrangler dev --local, which runs workerd) and checks the parts that need no
// network: that it boots with the Claude library bundled in, and that callers are turned away. Run with `npm run smoke`.
// The calls that reach Supabase and Claude are covered by test/handler.test.mjs, with both faked.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const PORT = 8799;
const base = `http://127.0.0.1:${PORT}`;
const child = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--var', 'ANTHROPIC_API_KEY:test-key', '--var', 'OWNER_USER_ID:11111111-1111-1111-1111-111111111111'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: true, // so that the whole group (npx, wrangler, workerd) can be stopped together
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true', NO_COLOR: '1' },
});
let log = '';
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });

async function waitUntilUp() {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(`${base}/`); if (r.status === 200) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the Worker did not start:\n${log.slice(-2000)}`);
}
const post = (path, headers = {}) => fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: path === '/mark' ? '{}' : undefined });
const SITE = 'https://nights1342-bit.github.io';

try {
  await waitUntilUp();
  assert.deepEqual(await (await fetch(`${base}/`)).json(), { ok: true });
  const noToken = await post('/whoami', { origin: SITE });
  assert.equal(noToken.status, 401);
  assert.deepEqual(await noToken.json(), { error: 'signin_needed', owner: false });
  assert.equal(noToken.headers.get('access-control-allow-origin'), SITE);
  const mark = await post('/mark', { origin: SITE });
  assert.equal(mark.status, 401);
  const evil = await post('/whoami', { origin: 'https://evil.example', authorization: 'Bearer abc' });
  assert.equal(evil.status, 403);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
  const pre = await fetch(`${base}/mark`, { method: 'OPTIONS', headers: { origin: SITE, 'access-control-request-method': 'POST' } });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /authorization/);
  console.log('runtime smoke test passed (the Worker boots in workerd and turns callers away correctly)');
} finally {
  try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ }
}
