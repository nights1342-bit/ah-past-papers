import { aiProblems, markerProvider } from './ai.js';

// Pure helpers for the marking endpoint: who may call it, and what a request may contain.
// Nothing here touches the network, so test/policy.test.mjs can check every rule without a server.

export const LIMITS = {
  maxBodyBytes: 20_000_000, // the whole request, as sent by the browser
  maxImages: 8,
  maxImageBase64Chars: 2_200_000, // a little over 1.5 MB of picture; the page keeps its pictures under that
  maxTurns: 12,
  maxTurnChars: 40_000,
  maxTotalChars: 200_000,
  maxOutputTokens: 16_000,
};

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const TIERS = ['default', 'complex'];
export const TASKS = ['mark', 'tutor']; // what the page wants: working marked, or a question about a lesson answered

// "https://a.example, https://b.example" -> ['https://a.example', 'https://b.example']
export function parseOrigins(text) {
  return String(text || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function originAllowed(origin, allowed) {
  return typeof origin === 'string' && origin !== '' && allowed.includes(origin);
}

// The settings the endpoint cannot work without. Returns the names of any that are missing or malformed.
export function configProblems(env) {
  const problems = [];
  // The Claude key is needed only when Claude does the marking. With the free provider (MARKER_PROVIDER = workers-ai) it is the AI binding instead.
  if (markerProvider(env) === 'workers-ai') problems.push(...aiProblems(env));
  else if (!env.ANTHROPIC_API_KEY) problems.push('ANTHROPIC_API_KEY');
  if (!/^https:\/\/[^\s/]+$/.test(String(env.SUPABASE_URL || '').replace(/\/+$/, ''))) problems.push('SUPABASE_URL');
  if (!env.SUPABASE_ANON_KEY) problems.push('SUPABASE_ANON_KEY');
  if (!env.OWNER_USER_ID && !env.OWNER_EMAIL) problems.push('OWNER_USER_ID');
  if (parseOrigins(env.ALLOWED_ORIGINS).length === 0) problems.push('ALLOWED_ORIGINS');
  return problems;
}

const sameText = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

// Decides from what Supabase says about the token. `user` is the body of GET /auth/v1/user.
// With no owner configured nobody passes. When both the id and the email are configured, both must match.
export function checkOwner(user, env) {
  if (!user || typeof user !== 'object') return { ok: false, reason: 'no_user' };
  const wantId = String(env.OWNER_USER_ID || '').trim();
  const wantEmail = String(env.OWNER_EMAIL || '').trim();
  if (!wantId && !wantEmail) return { ok: false, reason: 'owner_not_configured' };
  if (wantId && !sameText(user.id, wantId)) return { ok: false, reason: 'not_owner' };
  if (wantEmail) {
    if (!sameText(user.email, wantEmail)) return { ok: false, reason: 'not_owner' };
    if (!user.email_confirmed_at && !user.confirmed_at) return { ok: false, reason: 'email_unconfirmed' };
  }
  return { ok: true, reason: '' };
}

export function bearerToken(header) {
  const m = /^Bearer\s+([A-Za-z0-9\-._~+/]+=*)$/.exec(String(header || '').trim());
  return m ? m[1] : '';
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// What the page sends to POST /mark:
//   { turns: [{role:'user'|'assistant', content:string}, ...], images: [{media_type, data}], tier: 'default'|'complex', task: 'mark'|'tutor' }
// The pictures belong to the first user turn. Returns { ok:true, value } or { ok:false, error }.
export function validateMarkRequest(body) {
  const bad = (error) => ({ ok: false, error });
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('bad_request');
  const { turns, images = [], tier = 'default', task = 'mark' } = body;
  if (!TIERS.includes(tier) || !TASKS.includes(task)) return bad('bad_request');
  if (!Array.isArray(turns) || turns.length < 1 || turns.length > LIMITS.maxTurns) return bad('bad_request');
  let chars = 0;
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    if (!t || typeof t !== 'object' || typeof t.content !== 'string' || t.content.length === 0) return bad('bad_request');
    if (t.role !== (i % 2 === 0 ? 'user' : 'assistant')) return bad('bad_request');
    if (t.content.length > LIMITS.maxTurnChars) return bad('prompt_too_large');
    chars += t.content.length;
  }
  if (turns[turns.length - 1].role !== 'user') return bad('bad_request');
  if (chars > LIMITS.maxTotalChars) return bad('prompt_too_large');
  if (!Array.isArray(images) || images.length > LIMITS.maxImages) return bad('too_long');
  for (const img of images) {
    if (!img || typeof img !== 'object' || !IMAGE_TYPES.includes(img.media_type) || typeof img.data !== 'string') return bad('bad_request');
    if (img.data.length === 0 || img.data.length > LIMITS.maxImageBase64Chars) return bad('image_rejected');
    if (!BASE64.test(img.data)) return bad('bad_request');
  }
  return { ok: true, value: { turns: turns.map((t) => ({ role: t.role, content: t.content })), images: images.map((i) => ({ media_type: i.media_type, data: i.data })), tier, ...(task === 'tutor' ? { task } : {}) } };
}

// The Anthropic messages for a validated request: the pictures go ahead of the text in the first user turn.
export function buildMessages({ turns, images }) {
  return turns.map((t, i) => {
    if (i === 0 && images.length > 0) {
      return {
        role: 'user',
        content: [
          ...images.map((img) => ({ type: 'image', source: { type: 'base64', media_type: img.media_type, data: img.data } })),
          { type: 'text', text: t.content },
        ],
      };
    }
    return { role: t.role, content: t.content };
  });
}

// A small best-effort limiter kept in the memory of one running copy of the Worker. It stops a runaway loop in the page;
// the spending limit set in the Claude console is what actually caps the bill.
export function createLimiter({ max, windowMs, now = Date.now }) {
  const hits = [];
  return {
    take() {
      const t = now();
      while (hits.length && t - hits[0] >= windowMs) hits.shift();
      if (hits.length >= max) return false;
      hits.push(t);
      return true;
    },
  };
}

export function corsHeaders(origin, allowed) {
  if (!originAllowed(origin, allowed)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}
