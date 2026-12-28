import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, bearerToken, buildMessages, checkOwner, configProblems, corsHeaders, createLimiter, originAllowed, parseOrigins, validateMarkRequest } from '../src/policy.js';

const good = { turns: [{ role: 'user', content: 'Mark this.' }], images: [{ media_type: 'image/png', data: 'iVBORw0KGgo=' }], tier: 'complex' };

test('owner check: nobody passes when no owner is configured', () => {
  assert.equal(checkOwner({ id: 'abc', email: 'a@b.c', email_confirmed_at: 'x' }, {}).ok, false);
  assert.equal(checkOwner({ id: 'abc' }, { OWNER_USER_ID: '  ' }).ok, false);
});

test('owner check: matches by user id, ignoring case and spaces', () => {
  const env = { OWNER_USER_ID: ' 1234-ABCD ' };
  assert.equal(checkOwner({ id: '1234-abcd' }, env).ok, true);
  assert.equal(checkOwner({ id: '1234-abce' }, env).ok, false);
  assert.equal(checkOwner({}, env).ok, false);
  assert.equal(checkOwner(null, env).ok, false);
  assert.equal(checkOwner({ id: 5 }, env).ok, false);
});

test('owner check: email needs to be confirmed, and both must match when both are set', () => {
  const user = { id: 'u1', email: 'Me@Example.com', email_confirmed_at: '2026-01-01' };
  assert.equal(checkOwner(user, { OWNER_EMAIL: 'me@example.com' }).ok, true);
  assert.equal(checkOwner({ ...user, email_confirmed_at: null }, { OWNER_EMAIL: 'me@example.com' }).ok, false);
  assert.equal(checkOwner(user, { OWNER_EMAIL: 'other@example.com' }).ok, false);
  assert.equal(checkOwner(user, { OWNER_USER_ID: 'u1', OWNER_EMAIL: 'me@example.com' }).ok, true);
  assert.equal(checkOwner(user, { OWNER_USER_ID: 'u2', OWNER_EMAIL: 'me@example.com' }).ok, false);
  assert.equal(checkOwner(user, { OWNER_USER_ID: 'u1', OWNER_EMAIL: 'other@example.com' }).ok, false);
});

test('bearer token: only a well formed header gives a token', () => {
  assert.equal(bearerToken('Bearer abc.def-ghi_jkl'), 'abc.def-ghi_jkl');
  assert.equal(bearerToken('bearer abc'), '');
  assert.equal(bearerToken('Basic abc'), '');
  assert.equal(bearerToken('Bearer a b'), '');
  assert.equal(bearerToken(''), '');
  assert.equal(bearerToken(null), '');
});

test('origins: parsed, trimmed, trailing slash removed, exact match only', () => {
  const list = parseOrigins(' https://a.example/ , https://b.example ,, ');
  assert.deepEqual(list, ['https://a.example', 'https://b.example']);
  assert.equal(originAllowed('https://a.example', list), true);
  assert.equal(originAllowed('https://a.example.evil.com', list), false);
  assert.equal(originAllowed('http://a.example', list), false);
  assert.equal(originAllowed('', list), false);
  assert.equal(originAllowed(null, list), false);
  assert.deepEqual(corsHeaders('https://evil.example', list), {});
  assert.equal(corsHeaders('https://b.example', list)['access-control-allow-origin'], 'https://b.example');
});

test('config problems lists every missing setting', () => {
  assert.deepEqual(configProblems({}).sort(), ['ALLOWED_ORIGINS', 'ANTHROPIC_API_KEY', 'OWNER_USER_ID', 'SUPABASE_ANON_KEY', 'SUPABASE_URL']);
  const ok = { ANTHROPIC_API_KEY: 'k', SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'a', OWNER_USER_ID: 'u', ALLOWED_ORIGINS: 'https://s.example' };
  assert.deepEqual(configProblems(ok), []);
  assert.deepEqual(configProblems({ ...ok, SUPABASE_URL: 'http://x.supabase.co' }), ['SUPABASE_URL']);
  assert.deepEqual(configProblems({ ...ok, OWNER_USER_ID: '', OWNER_EMAIL: 'me@example.com' }), []);
});

test('mark request: a good request passes and is copied', () => {
  const r = validateMarkRequest({ ...good, extra: 'ignored' });
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.value).sort(), ['images', 'tier', 'turns']);
});

test('mark request: a question to the tutor is marked as one, and an unknown task is refused', () => {
  assert.equal(validateMarkRequest({ turns: good.turns, task: 'tutor' }).value.task, 'tutor');
  assert.equal(validateMarkRequest({ turns: good.turns, task: 'mark' }).value.task, undefined);
  assert.equal(validateMarkRequest({ turns: good.turns, task: 'write my essay' }).error, 'bad_request');
});

test('mark request: turns must start with the user, alternate, and end with the user', () => {
  const t = (role, content = 'x') => ({ role, content });
  assert.equal(validateMarkRequest({ turns: [t('assistant')] }).ok, false);
  assert.equal(validateMarkRequest({ turns: [t('user'), t('user')] }).ok, false);
  assert.equal(validateMarkRequest({ turns: [t('user'), t('assistant')] }).ok, false);
  assert.equal(validateMarkRequest({ turns: [t('user'), t('assistant'), t('user')] }).ok, true);
  assert.equal(validateMarkRequest({ turns: [] }).ok, false);
  assert.equal(validateMarkRequest({ turns: [t('user', '')] }).ok, false);
  assert.equal(validateMarkRequest({ turns: [t('user', 5)] }).ok, false);
  assert.equal(validateMarkRequest({ turns: 'hi' }).ok, false);
  assert.equal(validateMarkRequest(null).ok, false);
  assert.equal(validateMarkRequest([]).ok, false);
});

test('mark request: size and type limits', () => {
  assert.equal(validateMarkRequest({ ...good, tier: 'cheap' }).ok, false);
  assert.equal(validateMarkRequest({ turns: [{ role: 'user', content: 'x'.repeat(LIMITS.maxTurnChars + 1) }] }).error, 'prompt_too_large');
  assert.equal(validateMarkRequest({ ...good, images: Array(LIMITS.maxImages + 1).fill(good.images[0]) }).error, 'too_long');
  assert.equal(validateMarkRequest({ ...good, images: [{ media_type: 'image/svg+xml', data: 'AAAA' }] }).ok, false);
  assert.equal(validateMarkRequest({ ...good, images: [{ media_type: 'image/png', data: 'not base64!' }] }).ok, false);
  assert.equal(validateMarkRequest({ ...good, images: [{ media_type: 'image/png', data: 'A'.repeat(LIMITS.maxImageBase64Chars + 1) }] }).error, 'image_rejected');
  assert.equal(validateMarkRequest({ ...good, images: [{ media_type: 'image/png', data: '' }] }).error, 'image_rejected');
  assert.equal(validateMarkRequest({ turns: good.turns }).ok, true);
});

test('messages: pictures come first in the first user turn only', () => {
  const v = validateMarkRequest({ turns: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }], images: good.images }).value;
  const m = buildMessages(v);
  assert.equal(m.length, 3);
  assert.equal(m[0].content[0].type, 'image');
  assert.equal(m[0].content[0].source.media_type, 'image/png');
  assert.deepEqual(m[0].content[1], { type: 'text', text: 'a' });
  assert.deepEqual(m[1], { role: 'assistant', content: 'b' });
  assert.deepEqual(m[2], { role: 'user', content: 'c' });
  assert.equal(buildMessages({ turns: v.turns, images: [] })[0].content, 'a');
});

test('limiter: allows max hits per window, then frees up', () => {
  let t = 0;
  const l = createLimiter({ max: 2, windowMs: 1000, now: () => t });
  assert.equal(l.take(), true);
  assert.equal(l.take(), true);
  assert.equal(l.take(), false);
  t = 999;
  assert.equal(l.take(), false);
  t = 1000;
  assert.equal(l.take(), true);
});
