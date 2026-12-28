// The free provider's helpers (src/ai.js): which provider is chosen, the messages sent to Workers AI, reading its streamed answer, and what
// its errors turn into. Nothing here touches the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_LIMITS, DEFAULT_AI_MODEL, aiErrorCode, aiEventText, aiMessages, aiModel, aiProblems, markerProvider, readAiStream } from '../src/ai.js';
import { configProblems } from '../src/policy.js';

const enc = new TextEncoder();
const streamOf = (chunks) => new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(enc.encode(x)); c.close(); } });
const collect = async (result) => { const parts = []; const r = await readAiStream(result, (d) => parts.push(d)); return { text: parts.join(''), parts, ...r }; };

test('provider: only the exact word workers-ai switches the free model on; anything else is Claude', () => {
  assert.equal(markerProvider({}), 'claude');
  assert.equal(markerProvider({ MARKER_PROVIDER: 'workers-ai' }), 'workers-ai');
  assert.equal(markerProvider({ MARKER_PROVIDER: ' Workers-AI ' }), 'workers-ai');
  for (const v of ['', 'claude', 'workers', 'free', 'off', undefined, null, 'workers-ai!']) assert.equal(markerProvider({ MARKER_PROVIDER: v }), 'claude', String(v));
  assert.equal(markerProvider(undefined), 'claude');
});

test('model: the default, or the one named in MARKER_AI_MODEL', () => {
  assert.equal(aiModel({}), DEFAULT_AI_MODEL);
  assert.equal(aiModel({ MARKER_AI_MODEL: '  @cf/mistralai/mistral-small-3.1-24b-instruct ' }), '@cf/mistralai/mistral-small-3.1-24b-instruct');
  assert.match(DEFAULT_AI_MODEL, /^@cf\//);
});

test('settings: the free provider needs the AI binding and no Claude key; Claude needs its key and no binding', () => {
  const base = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_ANON_KEY: 'k', ALLOWED_ORIGINS: 'https://site.example', OWNER_USER_ID: 'x' };
  assert.deepEqual(configProblems({ ...base, ANTHROPIC_API_KEY: 'k' }), []);
  assert.deepEqual(configProblems({ ...base }), ['ANTHROPIC_API_KEY']);
  assert.deepEqual(configProblems({ ...base, MARKER_PROVIDER: 'workers-ai', AI: { run() {} } }), []);
  assert.equal(configProblems({ ...base, MARKER_PROVIDER: 'workers-ai' }).length, 1, 'the binding is missing');
  assert.match(configProblems({ ...base, MARKER_PROVIDER: 'workers-ai' })[0], /^AI/);
  assert.deepEqual(aiProblems({ AI: {} }).length, 1);
  assert.deepEqual(configProblems({ ...base, MARKER_PROVIDER: 'workers-ai', AI: { run() {} }, OWNER_USER_ID: '' }), ['OWNER_USER_ID'], 'the owner is still required');
});

test('messages: a short system message, then the turns, with the pictures in front of the first turn', () => {
  const { messages, dropped } = aiMessages({
    turns: [{ role: 'user', content: 'Mark this.' }, { role: 'assistant', content: 'Feedback.' }, { role: 'user', content: 'And now?' }],
    images: [{ media_type: 'image/png', data: 'AAAA' }, { media_type: 'image/jpeg', data: 'BBBB' }],
  });
  assert.equal(dropped, 0);
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /never invent/i);
  assert.deepEqual(messages[1], { role: 'user', content: [
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,BBBB' } },
    { type: 'text', text: 'Mark this.' }] });
  assert.deepEqual(messages.slice(2), [{ role: 'assistant', content: 'Feedback.' }, { role: 'user', content: 'And now?' }]);
});

test('messages: a question to the tutor gets the tutor\'s instructions, not the marker\'s', () => {
  const turns = [{ role: 'user', content: 'Why?' }];
  assert.match(aiMessages({ turns, images: [], task: 'tutor' }).messages[0].content, /patient tutor/);
  assert.doesNotMatch(aiMessages({ turns, images: [] }).messages[0].content, /tutor/);
});

test('messages: with no pictures the first turn stays plain text; too many pictures are cut and the text says so', () => {
  assert.deepEqual(aiMessages({ turns: [{ role: 'user', content: 'Hi' }], images: [] }).messages[1], { role: 'user', content: 'Hi' });
  const many = Array.from({ length: AI_LIMITS.maxImages + 3 }, (_, i) => ({ media_type: 'image/png', data: `D${i}` }));
  const { messages, dropped } = aiMessages({ turns: [{ role: 'user', content: 'Mark.' }], images: many });
  assert.equal(dropped, 3);
  const parts = messages[1].content;
  assert.equal(parts.filter((p) => p.type === 'image_url').length, AI_LIMITS.maxImages);
  assert.match(parts.at(-1).text, new RegExp(`Only the first ${AI_LIMITS.maxImages} of ${many.length} pictures`));
});

test('events: both answer shapes give their text; noise gives none', () => {
  assert.deepEqual(aiEventText('{"response":"Hel"}'), { text: 'Hel', finish: '' });
  assert.deepEqual(aiEventText('{"choices":[{"delta":{"content":"lo"},"finish_reason":null}]}'), { text: 'lo', finish: '' });
  assert.deepEqual(aiEventText('{"choices":[{"delta":{},"finish_reason":"length"}]}'), { text: '', finish: 'length' });
  assert.deepEqual(aiEventText('{"usage":{"total_tokens":5}}'), { text: '', finish: '' });
  assert.deepEqual(aiEventText('not json'), { text: '', finish: '' });
  assert.deepEqual(aiEventText('null'), { text: '', finish: '' });
});

test('stream: text comes out in order even when the network cuts an event in two, and [DONE] ends it', async () => {
  const out = await collect(streamOf(['data: {"response":"Step ', '1 is "}\n\ndata: {"resp', 'onse":"right."}\n\n', 'data: [DONE]\n\n']));
  assert.equal(out.text, 'Step 1 is right.');
  assert.equal(out.truncated, false);
});

test('stream: the OpenAI shape works too, and a length stop is reported as truncated', async () => {
  const out = await collect(streamOf(['data: {"choices":[{"delta":{"content":"Part one"}}]}\n\ndata: {"choices":[{"delta":{"content":" and two"},"finish_reason":"length"}]}\n\ndata: [DONE]\n']));
  assert.equal(out.text, 'Part one and two');
  assert.equal(out.truncated, true);
});

test('stream: an event with no newline at the very end is still read; comments, blanks and unknown lines are ignored', async () => {
  const out = await collect(streamOf([': keep-alive\n\nevent: x\ndata: {"response":"A"}\n\n\ndata: {"response":"B"}']));
  assert.equal(out.text, 'AB');
});

test('stream: a plain object or a string answer (a model that does not stream) is sent as one piece', async () => {
  assert.equal((await collect({ response: 'All at once.' })).text, 'All at once.');
  assert.equal((await collect('Just text')).text, 'Just text');
  assert.equal((await collect({ choices: [{ delta: { content: 'x' } }] })).text, 'x');
  assert.equal((await collect({ nothing: 1 })).text, '');
  assert.equal((await collect(null)).text, '');
});

test('errors: the free allowance running out has its own code; other failures are told apart', () => {
  assert.equal(aiErrorCode(new Error('4006: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare\'s Workers Paid plan')), 'quota_used');
  assert.equal(aiErrorCode({ message: 'AiError: neurons exhausted' }), 'quota_used');
  assert.equal(aiErrorCode(new Error('429 Too Many Requests')), 'rate_limited');
  assert.equal(aiErrorCode(new Error('input is too large for the context length')), 'too_long');
  assert.equal(aiErrorCode(new Error('boom')), 'service_error');
  assert.equal(aiErrorCode(undefined), 'service_error');
});
