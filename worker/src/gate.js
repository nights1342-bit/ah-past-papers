// The site password gate: the pure parts. Nothing here touches the network or the page, so test/gate.test.mjs can check every rule.
//
// What it is: a shared password for visitors, kept as a Worker secret (SITE_PASSWORD). A visitor who sends the right password gets
// a signed token that lasts GATE_DAYS days; the page keeps it and the Worker can check it again later.
// What it is not: protection for the site's files. See worker/README.md, "What the gate does and does not protect".
//
// Secrets used (Worker secrets, never written in this repository):
//   SITE_PASSWORD  the shared password. Setting it switches the gate on; removing it switches the gate off.
//   GATE_SECRET    a long random string (32+ characters) used only to sign tokens. It is never sent to anyone.
// Optional plain setting:
//   GATE_DAYS      how long a token lasts, 1 to 365, default 30.

const encoder = new TextEncoder();

export const GATE_LIMITS = {
  minSecretChars: 32,
  maxPasswordChars: 200,
  defaultDays: 30,
  maxDays: 365,
  unlockMaxWrong: 10, // wrong passwords per visitor address in the window below
  unlockWindowMs: 10 * 60 * 1000,
  maxLimiterKeys: 2000,
};

const base64url = (bytes) => {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

// Compares two byte arrays in time that does not depend on where they first differ.
export function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Passwords are compared without leading or trailing spaces (a phone keyboard often adds one) and in one Unicode form.
export const cleanPassword = (value) => (typeof value === 'string' ? value.normalize('NFC').trim() : '');

export const gateEnabled = (env) => cleanPassword(env.SITE_PASSWORD) !== '';

export function gateDays(env) {
  const n = Number(env.GATE_DAYS);
  if (!Number.isFinite(n) || n < 1) return GATE_LIMITS.defaultDays;
  return Math.min(Math.floor(n), GATE_LIMITS.maxDays);
}

// The settings the gate cannot work without, when it is on. Returns the names of any that are missing or too weak.
export function gateConfigProblems(env) {
  if (!gateEnabled(env)) return [];
  const problems = [];
  if (typeof env.GATE_SECRET !== 'string' || env.GATE_SECRET.length < GATE_LIMITS.minSecretChars) problems.push('GATE_SECRET');
  if (!String(env.ALLOWED_ORIGINS || '').trim()) problems.push('ALLOWED_ORIGINS');
  return problems;
}

export async function passwordMatches(candidate, env) {
  const given = cleanPassword(candidate);
  if (given === '' || given.length > GATE_LIMITS.maxPasswordChars) return false;
  // Both sides are turned into fixed-length digests under the secret, so the comparison cannot reveal the password's length or content.
  const [a, b] = await Promise.all([hmac(env.GATE_SECRET, `cmp:${given}`), hmac(env.GATE_SECRET, `cmp:${cleanPassword(env.SITE_PASSWORD)}`)]);
  return sameBytes(a, b);
}

// A short fingerprint of the current password. Tokens carry it, so changing SITE_PASSWORD ends every earlier token.
// It is keyed with GATE_SECRET, so it cannot be used to guess the password offline.
async function passwordVersion(env) {
  return base64url((await hmac(env.GATE_SECRET, `pw:${cleanPassword(env.SITE_PASSWORD)}`)).slice(0, 8));
}

// Token layout: v1.<expiry in seconds>.<password fingerprint>.<signature>
export async function issueToken(env, nowSeconds) {
  const exp = Math.floor(nowSeconds) + gateDays(env) * 86400;
  const body = `v1.${exp}.${await passwordVersion(env)}`;
  const signature = base64url(await hmac(env.GATE_SECRET, body));
  return { token: `${body}.${signature}`, expiresAt: exp };
}

export async function verifyToken(token, env, nowSeconds) {
  if (typeof token !== 'string' || token.length > 300) return false;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1' || !/^\d{1,12}$/.test(parts[1])) return false;
  const exp = Number(parts[1]);
  if (!(exp > nowSeconds)) return false;
  const body = parts.slice(0, 3).join('.');
  const [want, version] = await Promise.all([hmac(env.GATE_SECRET, body), passwordVersion(env)]);
  let given;
  try { given = Uint8Array.from(atob(parts[3].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); } catch { return false; }
  return parts[2] === version && sameBytes(want, given);
}

// A small best-effort limiter kept in the memory of one running copy of the Worker. It counts WRONG passwords per visitor address, so
// a whole class behind one school network can still get in, while someone trying passwords one after another is slowed down.
// Cloudflare may run several copies, so a determined attacker is not stopped by it: the strength of SITE_PASSWORD is what counts
// (see worker/README.md).
export function createFailureLimiter({ max, windowMs, maxKeys = GATE_LIMITS.maxLimiterKeys, now = Date.now }) {
  const fails = new Map(); // key -> times of recent wrong tries, oldest first
  const recent = (key, t) => {
    const times = fails.get(key);
    if (!times) return null;
    while (times.length && t - times[0] >= windowMs) times.shift();
    if (times.length === 0) { fails.delete(key); return null; }
    return times;
  };
  const prune = (t) => { for (const key of [...fails.keys()]) recent(key, t); };
  return {
    // { blocked: false } while the address may try, or { blocked: true, retryAfterSeconds }.
    peek(key) {
      const t = now();
      const times = recent(key, t);
      if (times && times.length >= max) return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (t - times[0])) / 1000)) };
      return { blocked: false, retryAfterSeconds: 0 };
    },
    record(key) {
      const t = now();
      if (fails.size >= maxKeys) prune(t);
      if (fails.size >= maxKeys && !fails.has(key)) return; // memory is bounded: a flood of new addresses is not remembered
      const times = recent(key, t) || [];
      times.push(t);
      fails.set(key, times);
    },
  };
}
