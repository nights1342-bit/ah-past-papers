// Owner-only marking endpoint, run as a Cloudflare Worker.
//
//   POST /whoami  -> 200 {"owner":true} only for the owner's signed-in account, otherwise 401/403 {"owner":false}
//   POST /mark    -> owner only: streams Claude's feedback back as one JSON object per line
//   POST /gate/status  -> {"required":true|false}: whether the site password gate is switched on (it is when SITE_PASSWORD is set)
//   POST /gate/unlock  -> {"password":"..."} gives {"ok":true,"token":"...","expiresAt":<seconds>} or 401 for a wrong password
//   POST /gate/check   -> {"token":"..."} gives {"valid":true|false}
// The gate (src/gate.js) is separate from the owner check: it needs only SITE_PASSWORD and GATE_SECRET, not Claude or Supabase.
//
// Who is calling is decided here, on the server: the page sends the Supabase access token of whoever is signed in, this file
// asks Supabase who that token belongs to, and compares the answer with OWNER_USER_ID / OWNER_EMAIL. Nothing the browser says
// about itself is trusted. The Claude key (ANTHROPIC_API_KEY) is a Worker secret and never leaves this file.
import Anthropic from '@anthropic-ai/sdk';
import { LIMITS, bearerToken, buildMessages, checkOwner, configProblems, corsHeaders, createLimiter, originAllowed, parseOrigins, validateMarkRequest } from './policy.js';
import { AI_LIMITS, aiErrorCode, aiMessages, aiModel, markerProvider, readAiStream, TUTOR_SYSTEM } from './ai.js';
import { GATE_LIMITS, createFailureLimiter, gateConfigProblems, gateEnabled, issueToken, passwordMatches, verifyToken } from './gate.js';

const DEFAULT_MODEL = 'claude-opus-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

const json = (status, body, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
});

// What the page is told when the call to Claude fails. The codes are the ones the page already has words for.
function claudeErrorCode(err) {
  if (err instanceof Anthropic.RateLimitError) return 'rate_limited';
  if (err instanceof Anthropic.APIError && err.status === 413) return 'too_long';
  return 'service_error';
}

export function createHandler({
  fetch: fetchFn = (...args) => fetch(...args),
  makeClient = (env, f) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, fetch: f, maxRetries: 1 }),
  limiter = createLimiter({ max: 30, windowMs: 10 * 60 * 1000 }),
  now = () => Date.now(),
  gateLimiter = createFailureLimiter({ max: GATE_LIMITS.unlockMaxWrong, windowMs: GATE_LIMITS.unlockWindowMs, now }),
} = {}) {
  // Asks Supabase who the token belongs to. A token Supabase rejects (expired, signed out, forged) never gets past here.
  async function authenticate(request, env) {
    const token = bearerToken(request.headers.get('authorization'));
    if (!token) return { ok: false, status: 401, error: 'signin_needed' };
    let res;
    try {
      res = await fetchFn(`${String(env.SUPABASE_URL).replace(/\/+$/, '')}/auth/v1/user`, {
        headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
      });
    } catch {
      return { ok: false, status: 502, error: 'auth_unreachable' };
    }
    if (res.status === 401 || res.status === 403) return { ok: false, status: 401, error: 'signin_expired' };
    if (!res.ok) return { ok: false, status: 502, error: 'auth_unreachable' };
    let user = null;
    try { user = await res.json(); } catch { /* handled below */ }
    const verdict = checkOwner(user, env);
    if (!verdict.ok) return { ok: false, status: 403, error: 'owner_only' };
    return { ok: true };
  }

  // ---------- the site password gate ----------

  // The body of a gate request is tiny; anything bigger is refused before it is parsed.
  async function readSmallJson(request) {
    const text = await request.text();
    if (text.length > 2000) return null;
    try { const value = JSON.parse(text); return value && typeof value === 'object' && !Array.isArray(value) ? value : null; } catch { return null; }
  }

  async function gateRoute(request, url, env, cors) {
    if (request.method !== 'POST') return json(404, { error: 'not_found' }, cors);
    const route = url.pathname;
    if (route !== '/gate/status' && route !== '/gate/unlock' && route !== '/gate/check') return json(404, { error: 'not_found' }, cors);
    if (!gateEnabled(env)) {
      // The gate is off. The page is told so and shows the site; nothing else about the gate is available.
      return route === '/gate/status' ? json(200, { required: false }, cors) : json(409, { error: 'gate_off' }, cors);
    }
    const problems = gateConfigProblems(env);
    if (problems.length) {
      console.error('gate: settings missing or too weak:', problems.join(', '));
      return json(503, { error: 'not_configured', required: true }, cors); // fail closed: a half-set-up gate does not let anyone in
    }
    if (route === '/gate/status') return json(200, { required: true }, cors);

    const body = await readSmallJson(request);
    if (!body) return json(400, { error: 'bad_request' }, cors);
    const nowSeconds = Math.floor(now() / 1000);

    if (route === '/gate/check') {
      const valid = await verifyToken(body.token, env, nowSeconds);
      return json(valid ? 200 : 401, { valid }, cors);
    }

    // /gate/unlock
    const visitor = request.headers.get('cf-connecting-ip') || 'unknown';
    const state = gateLimiter.peek(visitor);
    if (state.blocked) return json(429, { error: 'rate_limited', retryAfter: state.retryAfterSeconds }, { ...cors, 'retry-after': String(state.retryAfterSeconds) });
    if (typeof body.password !== 'string') return json(400, { error: 'bad_request' }, cors);
    if (!(await passwordMatches(body.password, env))) {
      gateLimiter.record(visitor);
      return json(401, { error: 'wrong_password' }, cors);
    }
    const { token, expiresAt } = await issueToken(env, nowSeconds);
    return json(200, { ok: true, token, expiresAt }, cors);
  }

  async function mark(request, env, cors) {
    if (!limiter.take()) return json(429, { error: 'rate_limited' }, cors);
    const declared = Number(request.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > LIMITS.maxBodyBytes) return json(413, { error: 'too_long' }, cors);
    const text = await request.text();
    if (text.length > LIMITS.maxBodyBytes) return json(413, { error: 'too_long' }, cors);
    let body = null;
    try { body = JSON.parse(text); } catch { return json(400, { error: 'bad_request' }, cors); }
    const checked = validateMarkRequest(body);
    if (!checked.ok) return json(checked.error === 'bad_request' ? 400 : 413, { error: checked.error }, cors);
    const { value } = checked;

    const params = {
      model: env.MARKER_MODEL || DEFAULT_MODEL,
      max_tokens: LIMITS.maxOutputTokens,
      messages: buildMessages(value),
      ...(value.task === 'tutor' ? { system: TUTOR_SYSTEM } : {}),
      thinking: { type: 'adaptive' },
      output_config: { effort: value.tier === 'complex' ? 'high' : 'medium' },
    };
    if (env.MARKER_FALLBACKS !== 'off') {
      params.betas = [FALLBACK_BETA];
      params.fallbacks = 'default';
    }
    const stream = makeClient(env, fetchFn).beta.messages.stream(params);

    const encoder = new TextEncoder();
    let closed = false;
    const readable = new ReadableStream({
      async start(controller) {
        const send = (line) => { if (!closed) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)); };
        let sent = 0;
        stream.on('text', (delta) => { sent += delta.length; send({ t: 'text', d: delta }); });
        try {
          const final = await stream.finalMessage();
          if (final.stop_reason === 'refusal') send({ t: 'error', code: 'refused' });
          else if (sent === 0) send({ t: 'error', code: 'empty_completion' });
          else send({ t: 'done', truncated: final.stop_reason === 'max_tokens' });
        } catch (err) {
          if (!closed) {
            console.warn('marker: the call to Claude failed', err && err.status, err && err.constructor && err.constructor.name);
            send({ t: 'error', code: claudeErrorCode(err) });
          }
        } finally {
          if (!closed) { closed = true; controller.close(); }
        }
      },
      cancel() { closed = true; stream.abort(); },
    });
    return new Response(readable, {
      status: 200,
      headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no', ...cors },
    });
  }

  // The same answer as mark(), but from Workers AI (the free provider). One JSON object per line, in the shape the page already reads.
  async function markFree(request, env, cors) {
    if (!limiter.take()) return json(429, { error: 'rate_limited' }, cors);
    const declared = Number(request.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > LIMITS.maxBodyBytes) return json(413, { error: 'too_long' }, cors);
    const text = await request.text();
    if (text.length > LIMITS.maxBodyBytes) return json(413, { error: 'too_long' }, cors);
    let body = null;
    try { body = JSON.parse(text); } catch { return json(400, { error: 'bad_request' }, cors); }
    const checked = validateMarkRequest(body);
    if (!checked.ok) return json(checked.error === 'bad_request' ? 400 : 413, { error: checked.error }, cors);
    const { messages } = aiMessages(checked.value);

    const encoder = new TextEncoder();
    let closed = false;
    const readable = new ReadableStream({
      async start(controller) {
        const send = (line) => { if (!closed) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)); };
        let sent = 0;
        try {
          const result = await env.AI.run(aiModel(env), { messages, stream: true, max_tokens: AI_LIMITS.maxOutputTokens });
          const { truncated } = await readAiStream(result, (delta) => { sent += delta.length; send({ t: 'text', d: delta }); });
          if (sent === 0) send({ t: 'error', code: 'empty_completion' });
          else send({ t: 'done', truncated });
        } catch (err) {
          if (!closed) {
            console.warn('marker: the call to Workers AI failed', err && err.message);
            send({ t: 'error', code: aiErrorCode(err) });
          }
        } finally {
          if (!closed) { closed = true; controller.close(); }
        }
      },
      cancel() { closed = true; },
    });
    return new Response(readable, {
      status: 200,
      headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no', ...cors },
    });
  }

  return async function handle(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    const allowed = parseOrigins(env.ALLOWED_ORIGINS);
    const cors = corsHeaders(origin, allowed);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method === 'GET' && url.pathname === '/') return json(200, { ok: true });
    // A browser on any other site is turned away before anything else happens.
    if (origin && !originAllowed(origin, allowed)) return json(403, { error: 'origin_not_allowed' });
    if (url.pathname.startsWith('/gate/')) return gateRoute(request, url, env, cors);
    if (request.method !== 'POST' || (url.pathname !== '/whoami' && url.pathname !== '/mark')) return json(404, { error: 'not_found' }, cors);

    const problems = configProblems(env);
    if (problems.length) {
      console.error('marker: settings missing or malformed:', problems.join(', '));
      return json(503, { error: 'not_configured', owner: false }, cors);
    }
    const who = await authenticate(request, env);
    if (!who.ok) return json(who.status, { error: who.error, owner: false }, cors);
    const provider = markerProvider(env);
    if (url.pathname === '/whoami') return json(200, { owner: true, provider }, cors);
    return provider === 'workers-ai' ? markFree(request, env, cors) : mark(request, env, cors);
  };
}

const handle = createHandler();
export default { fetch: (request, env) => handle(request, env) };
