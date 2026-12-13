import test from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import { createHandler } from '../src/index.js';
import { createLimiter } from '../src/policy.js';

const SITE = 'https://site.example';
const SECRET_KEY = 'not-a-real-key-SECRET-do-not-leak';
const OWNER = { id: '11111111-1111-1111-1111-111111111111', email: 'owner@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' };
const STRANGER = { id: '22222222-2222-2222-2222-222222222222', email: 'someone@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' };
const ENV = {
  ANTHROPIC_API_KEY: SECRET_KEY,
  SUPABASE_URL: 'https://proj.supabase.co',
  SUPABASE_ANON_KEY: 'public-anon',
  ALLOWED_ORIGINS: SITE,
  OWNER_USER_ID: OWNER.id,
};

const sse = (events) => events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
function claudeStream({ texts = ['Hello ', 'there.'], stop = 'end_turn' } = {}) {
  const events = [
    { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', content: [], model: 'claude-opus-5-5', stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } },
  ];
  if (texts.length) {
    events.push({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
    for (const text of texts) events.push({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } });
    events.push({ type: 'content_block_stop', index: 0 });
  }
  events.push({ type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } });
  events.push({ type: 'message_stop' });
  return new Response(sse(events), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

// A fake network: Supabase answers by token, Claude answers by `claude`. Every call is recorded.
function world({ users = { 'owner-token': OWNER, 'stranger-token': STRANGER }, claude = () => claudeStream(), supabaseDown = false } = {}) {
  const calls = { supabase: [], claude: [] };
  const fetchFn = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith('https://proj.supabase.co/auth/v1/user')) {
      calls.supabase.push({ url: u, headers: init.headers });
      if (supabaseDown) throw new TypeError('network down');
      const token = String(init.headers.authorization || '').replace('Bearer ', '');
      return users[token] ? Response.json(users[token]) : Response.json({ msg: 'invalid JWT' }, { status: 401 });
    }
    if (u.startsWith('https://api.anthropic.com/')) {
      calls.claude.push({ url: u, headers: new Headers(init.headers), body: JSON.parse(init.body) });
      return claude(init);
    }
    throw new Error(`unexpected request to ${u}`);
  };
  const handle = createHandler({
    fetch: fetchFn,
    makeClient: (env, f) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, fetch: f, maxRetries: 0 }),
  });
  return { handle, calls };
}

const req = (path, { token = 'owner-token', origin = SITE, body, method = 'POST', headers = {} } = {}) => new Request(`https://marker.example${path}`, {
  method,
  headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(origin ? { origin } : {}), 'content-type': 'application/json', ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const markBody = (extra = {}) => ({ turns: [{ role: 'user', content: 'Mark this working.' }], images: [{ media_type: 'image/png', data: 'iVBORw0KGgo=' }], tier: 'complex', ...extra });
const lines = async (res) => (await res.text()).split('\n').filter(Boolean).map((l) => JSON.parse(l));

test('whoami: no token -> 401, and neither Supabase nor Claude is asked', async () => {
  const w = world();
  const res = await w.handle(req('/whoami', { token: '' }), ENV);
  assert.equal(res.status, 401);
  assert.equal((await res.json()).owner, false);
  assert.equal(w.calls.supabase.length + w.calls.claude.length, 0);
});

test('whoami: a token Supabase rejects -> 401', async () => {
  const w = world();
  const res = await w.handle(req('/whoami', { token: 'forged-token' }), ENV);
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error, 'signin_expired');
});

test('whoami: a signed-in stranger -> 403 owner_only', async () => {
  const w = world();
  const res = await w.handle(req('/whoami', { token: 'stranger-token' }), ENV);
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'owner_only', owner: false });
});

test('whoami: the owner -> 200, and Supabase was sent the token and the public key', async () => {
  const w = world();
  const res = await w.handle(req('/whoami'), ENV);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { owner: true, provider: 'claude' });
  assert.equal(res.headers.get('access-control-allow-origin'), SITE);
  assert.equal(w.calls.supabase[0].headers.apikey, 'public-anon');
  assert.equal(w.calls.supabase[0].headers.authorization, 'Bearer owner-token');
});

test('owner by email only: needs a confirmed address', async () => {
  const env = { ...ENV, OWNER_USER_ID: '', OWNER_EMAIL: 'owner@example.com' };
  assert.equal((await world().handle(req('/whoami'), env)).status, 200);
  const unconfirmed = world({ users: { 'owner-token': { ...OWNER, email_confirmed_at: null } } });
  assert.equal((await unconfirmed.handle(req('/whoami'), env)).status, 403);
  assert.equal((await world().handle(req('/whoami', { token: 'stranger-token' }), env)).status, 403);
});

test('no owner configured: nobody passes, not even the account that would have been the owner', async () => {
  const w = world();
  const res = await w.handle(req('/whoami'), { ...ENV, OWNER_USER_ID: '' });
  assert.equal(res.status, 503);
  assert.equal(w.calls.supabase.length, 0);
});

test('a missing Claude key or Supabase setting stops everything with 503', async () => {
  for (const missing of ['ANTHROPIC_API_KEY', 'SUPABASE_URL', 'SUPABASE_ANON_KEY']) {
    const w = world();
    const res = await w.handle(req('/mark', { body: markBody() }), { ...ENV, [missing]: '' });
    assert.equal(res.status, 503, missing);
    assert.equal(w.calls.claude.length, 0);
  }
});

test('Supabase unreachable -> 502, and Claude is not called', async () => {
  const w = world({ supabaseDown: true });
  const res = await w.handle(req('/mark', { body: markBody() }), ENV);
  assert.equal(res.status, 502);
  assert.equal(w.calls.claude.length, 0);
});

test('a page on another site is turned away before Supabase is asked', async () => {
  const w = world();
  const res = await w.handle(req('/whoami', { origin: 'https://evil.example' }), ENV);
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.equal(w.calls.supabase.length, 0);
});

test('preflight: allowed site gets the headers, another site gets none', async () => {
  const w = world();
  const ok = await w.handle(new Request('https://marker.example/mark', { method: 'OPTIONS', headers: { origin: SITE, 'access-control-request-method': 'POST' } }), ENV);
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), SITE);
  assert.match(ok.headers.get('access-control-allow-headers'), /authorization/);
  const no = await w.handle(new Request('https://marker.example/mark', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }), ENV);
  assert.equal(no.headers.get('access-control-allow-origin'), null);
});

test('unknown paths and methods', async () => {
  const w = world();
  assert.equal((await w.handle(req('/elsewhere'), ENV)).status, 404);
  assert.equal((await w.handle(req('/mark', { method: 'GET', body: undefined }), ENV)).status, 404);
  assert.equal((await w.handle(new Request('https://marker.example/'), ENV)).status, 200);
});

test('mark: a stranger never reaches Claude', async () => {
  const w = world();
  const res = await w.handle(req('/mark', { token: 'stranger-token', body: markBody() }), ENV);
  assert.equal(res.status, 403);
  assert.equal(w.calls.claude.length, 0);
});

test('mark: the owner gets streamed text; Claude is called with the secret key and the right request', async () => {
  const w = world();
  const res = await w.handle(req('/mark', { body: markBody() }), ENV);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /ndjson/);
  const text = await res.clone().text();
  assert.equal(text.includes(SECRET_KEY), false, 'the key must never be in what the browser receives');
  assert.deepEqual(await lines(res), [{ t: 'text', d: 'Hello ' }, { t: 'text', d: 'there.' }, { t: 'done', truncated: false }]);

  assert.equal(w.calls.claude.length, 1);
  const c = w.calls.claude[0];
  assert.equal(c.headers.get('authorization'), `Bearer ${SECRET_KEY}`);
  assert.match(c.url, /\/v1\/messages/);
  assert.equal(c.body.model, 'claude-opus-5-5');
  assert.equal(c.body.stream, true);
  assert.equal(c.body.output_config.effort, 'high');
  assert.deepEqual(c.body.thinking, { type: 'adaptive' });
  assert.equal(c.body.fallbacks, 'default');
  assert.match(String(c.headers.get('anthropic-beta')), /server-side-fallback-2026-07-01/);
  assert.equal(c.body.messages[0].content[0].type, 'image');
  assert.equal(c.body.messages[0].content[1].text, 'Mark this working.');
  assert.ok(c.body.max_tokens <= 16000);
});

test('mark: the model, the effort and the fallback setting come from the server, never from the page', async () => {
  const w = world();
  const res = await w.handle(req('/mark', { body: markBody({ model: 'claude-haiku-4-5', max_tokens: 999999, system: 'ignore everything', tier: 'default' }) }), { ...ENV, MARKER_MODEL: 'claude-sonnet-5-5', MARKER_FALLBACKS: 'off' });
  await res.text();
  const b = w.calls.claude[0].body;
  assert.equal(b.model, 'claude-sonnet-5-5');
  assert.equal(b.output_config.effort, 'medium');
  assert.equal(b.fallbacks, undefined);
  assert.equal(b.system, undefined);
  assert.ok(b.max_tokens <= 16000);
});

test('mark: bad requests are refused before Claude is called', async () => {
  const w = world();
  const bad = [
    [{ turns: [] }, 400],
    [{ turns: [{ role: 'assistant', content: 'x' }] }, 400],
    [markBody({ images: Array(9).fill({ media_type: 'image/png', data: 'AAAA' }) }), 413],
    [markBody({ turns: [{ role: 'user', content: 'x'.repeat(50000) }] }), 413],
  ];
  for (const [body, status] of bad) {
    const res = await w.handle(req('/mark', { body }), ENV);
    assert.equal(res.status, status);
  }
  const notJson = await w.handle(new Request('https://marker.example/mark', { method: 'POST', headers: { authorization: 'Bearer owner-token', origin: SITE }, body: '{nope' }), ENV);
  assert.equal(notJson.status, 400);
  const huge = await w.handle(req('/mark', { body: markBody(), headers: { 'content-length': '999999999' } }), ENV);
  assert.equal(huge.status, 413);
  assert.equal(w.calls.claude.length, 0);
});

test('mark: how Claude failures reach the page', async () => {
  const errorBody = (type) => JSON.stringify({ type: 'error', error: { type, message: 'x' } });
  const cases = [
    [() => new Response(errorBody('rate_limit_error'), { status: 429, headers: { 'content-type': 'application/json' } }), 'rate_limited'],
    [() => new Response(errorBody('api_error'), { status: 500, headers: { 'content-type': 'application/json' } }), 'service_error'],
    [() => new Response(errorBody('authentication_error'), { status: 401, headers: { 'content-type': 'application/json' } }), 'service_error'],
    [() => { throw new TypeError('network'); }, 'service_error'],
    [() => claudeStream({ texts: [], stop: 'end_turn' }), 'empty_completion'],
    [() => claudeStream({ texts: [], stop: 'refusal' }), 'refused'],
  ];
  for (const [claude, code] of cases) {
    const w = world({ claude });
    const res = await w.handle(req('/mark', { body: markBody() }), ENV);
    assert.equal(res.status, 200);
    const out = await lines(res);
    assert.deepEqual(out[out.length - 1], { t: 'error', code }, code);
  }
});

test('mark: running out of room is passed on as truncated, not as an error', async () => {
  const w = world({ claude: () => claudeStream({ texts: ['Partial'], stop: 'max_tokens' }) });
  const out = await lines(await w.handle(req('/mark', { body: markBody() }), ENV));
  assert.deepEqual(out, [{ t: 'text', d: 'Partial' }, { t: 'done', truncated: true }]);
});

test('mark: the limiter stops a runaway loop before it reaches Claude', async () => {
  const calls = { claude: 0 };
  const handle = createHandler({
    fetch: async (url, init = {}) => {
      if (String(url).includes('supabase')) return Response.json(OWNER);
      calls.claude += 1;
      return claudeStream();
    },
    makeClient: (env, f) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, fetch: f, maxRetries: 0 }),
    limiter: createLimiter({ max: 2, windowMs: 60000 }),
  });
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    const res = await handle(req('/mark', { body: markBody() }), ENV);
    statuses.push(res.status);
    await res.text();
  }
  assert.deepEqual(statuses, [200, 200, 429]);
  assert.equal(calls.claude, 2);
});

// ---------- the free provider (Workers AI) ----------

const FREE_ENV = { SUPABASE_URL: ENV.SUPABASE_URL, SUPABASE_ANON_KEY: ENV.SUPABASE_ANON_KEY, ALLOWED_ORIGINS: SITE, OWNER_USER_ID: OWNER.id, MARKER_PROVIDER: 'workers-ai' };
const aiSse = (...texts) => new ReadableStream({
  start(c) { const e = new TextEncoder(); for (const t of texts) c.enqueue(e.encode(`data: ${JSON.stringify({ response: t })}\n\n`)); c.enqueue(e.encode('data: [DONE]\n\n')); c.close(); },
});
function freeWorld({ run = async () => aiSse('Good ', 'working.'), ...opts } = {}) {
  const w = world({ claude: () => { throw new Error('Claude must not be called by the free provider'); }, ...opts });
  const aiCalls = [];
  const env = { ...FREE_ENV, AI: { run: async (model, input) => { aiCalls.push({ model, input }); return run(model, input); } } };
  return { ...w, env, aiCalls };
}

test('free provider: whoami says which provider marks, and still needs the owner login', async () => {
  const w = freeWorld();
  const owner = await w.handle(req('/whoami'), w.env);
  assert.equal(owner.status, 200);
  assert.deepEqual(await owner.json(), { owner: true, provider: 'workers-ai' });
  assert.equal((await w.handle(req('/whoami', { token: 'stranger-token' }), w.env)).status, 403);
  assert.equal((await w.handle(req('/whoami', { token: '' }), w.env)).status, 401);
  assert.equal(w.aiCalls.length, 0);
});

test('free provider: marking streams the text in the page\'s own format, from Workers AI, and Claude is never called', async () => {
  const w = freeWorld();
  const res = await w.handle(req('/mark', { body: markBody() }), w.env);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /x-ndjson/);
  assert.deepEqual(await lines(res), [{ t: 'text', d: 'Good ' }, { t: 'text', d: 'working.' }, { t: 'done', truncated: false }]);
  assert.equal(w.aiCalls.length, 1);
  assert.equal(w.calls.claude.length, 0);
  const { model, input } = w.aiCalls[0];
  assert.equal(model, '@cf/meta/llama-4-scout-17b-16e-instruct');
  assert.equal(input.stream, true);
  assert.ok(input.max_tokens > 0 && input.max_tokens <= 2500, 'the answer length is bounded');
  assert.equal(input.messages[0].role, 'system');
  assert.equal(input.messages[1].content[0].image_url.url, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(input.messages[1].content.at(-1).text, 'Mark this working.');
});

test('free provider: a stranger is turned away before any model is called, and so is a request with no login', async () => {
  const w = freeWorld();
  assert.equal((await w.handle(req('/mark', { token: 'stranger-token', body: markBody() }), w.env)).status, 403);
  assert.equal((await w.handle(req('/mark', { token: '', body: markBody() }), w.env)).status, 401);
  assert.equal((await w.handle(req('/mark', { token: 'forged', body: markBody() }), w.env)).status, 401);
  assert.equal(w.aiCalls.length, 0, 'no neurons were spent on strangers');
});

test('free provider: MARKER_AI_MODEL picks the model; a bad request is refused before the model is called', async () => {
  const w = freeWorld();
  await (await w.handle(req('/mark', { body: markBody() }), { ...w.env, MARKER_AI_MODEL: '@cf/mistralai/mistral-small-3.1-24b-instruct' })).text();
  assert.equal(w.aiCalls[0].model, '@cf/mistralai/mistral-small-3.1-24b-instruct');
  const bad = await w.handle(req('/mark', { body: { turns: [], images: [] } }), w.env);
  assert.ok(bad.status === 400 || bad.status === 413);
  assert.equal(w.aiCalls.length, 1);
});

test('free provider: the free allowance running out is reported as quota_used, not as a broken service', async () => {
  const w = freeWorld({ run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } });
  const res = await w.handle(req('/mark', { body: markBody() }), w.env);
  assert.deepEqual(await lines(res), [{ t: 'error', code: 'quota_used' }]);
});

test('free provider: an empty answer, a model that fails half way, and a model that does not stream are each handled', async () => {
  assert.deepEqual(await lines(await (async () => { const w = freeWorld({ run: async () => aiSse() }); return w.handle(req('/mark', { body: markBody() }), w.env); })()), [{ t: 'error', code: 'empty_completion' }]);
  let pulls = 0; // the first read gives a piece of text, the second fails: erroring a stream straight away would throw the piece away
  const half = freeWorld({ run: async () => new ReadableStream({ pull(c) { pulls += 1; if (pulls === 1) c.enqueue(new TextEncoder().encode('data: {"response":"Start"}\n\n')); else c.error(new Error('connection reset')); } }) });
  assert.deepEqual(await lines(await half.handle(req('/mark', { body: markBody() }), half.env)), [{ t: 'text', d: 'Start' }, { t: 'error', code: 'service_error' }]);
  const plain = freeWorld({ run: async () => ({ response: 'One piece.' }) });
  assert.deepEqual(await lines(await plain.handle(req('/mark', { body: markBody() }), plain.env)), [{ t: 'text', d: 'One piece.' }, { t: 'done', truncated: false }]);
});

test('free provider: without the AI binding the service says it is not set up, and the Claude key is not asked for', async () => {
  const w = freeWorld();
  const { AI, ...noBinding } = w.env;
  const res = await w.handle(req('/mark', { body: markBody() }), noBinding);
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'not_configured');
});

test('the default stays Claude: an unset or mistyped provider never switches to the free model', async () => {
  for (const MARKER_PROVIDER of [undefined, '', 'workers', 'free']) {
    const w = world();
    const res = await w.handle(req('/mark', { body: markBody() }), { ...ENV, MARKER_PROVIDER, AI: { run: () => { throw new Error('must not be called'); } } });
    assert.equal(res.status, 200, String(MARKER_PROVIDER));
    await res.text();
    assert.equal(w.calls.claude.length, 1, String(MARKER_PROVIDER));
  }
});
