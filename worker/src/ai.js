// The free way to mark: Cloudflare Workers AI instead of Claude. Nothing here touches the network; test/ai.test.mjs checks every function.
//
// Workers AI is a model that runs on Cloudflare, called through the `AI` binding in wrangler.toml (no key and no sign-up). On the free Workers
// plan Cloudflare gives a daily allowance of "neurons" and, when it is used up, further calls fail until the allowance resets (00:00 UTC): they
// are not billed. The cost of a call depends on the model and on how much is sent and returned; see the Cloudflare page "Workers AI pricing".
//
// The model is much smaller than Claude. Its marking of handwriting and of working is a rough guide, and it will sometimes read something wrong.

export const DEFAULT_AI_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
export const AI_LIMITS = {
  maxImages: 4, // the pictures sent along; the rest of a longer working is left out and the text says so
  maxOutputTokens: 1800,
};

// 'claude' (the default) or 'workers-ai'. Anything else is treated as 'claude', so a typo can never switch on the free model by accident or,
// worse, switch off the owner check: the owner check runs before either one.
export function markerProvider(env) {
  return String(env && env.MARKER_PROVIDER || '').trim().toLowerCase() === 'workers-ai' ? 'workers-ai' : 'claude';
}

export const aiModel = (env) => String(env && env.MARKER_AI_MODEL || '').trim() || DEFAULT_AI_MODEL;

// What must be set for the free provider to work: the AI binding. (The owner settings are checked by configProblems in policy.js.)
export function aiProblems(env) {
  return env && env.AI && typeof env.AI.run === 'function' ? [] : ['AI (the Workers AI binding in wrangler.toml)'];
}

const SYSTEM = 'You are a careful maths and physics marker looking at a student\'s handwritten working. Follow the marking instructions you are given. '
  + 'Only say what you can actually read. If a line is unclear, say that it is unclear instead of guessing, and never invent marks, steps or numbers. '
  + 'Keep the feedback short and in plain language.';

// For the questions asked on the Tutor page. Claude gets it too (index.js).
export const TUTOR_SYSTEM = 'You are a patient tutor for the Scottish (SQA) Advanced Higher courses. Answer the student\'s question about the lesson you are given. '
  + 'Use simple words and short sentences, explain why as well as how, and check your arithmetic before you give a number. '
  + 'Stay with what the course needs. If something is not in the course, or you are not sure, say so instead of guessing. Never invent past paper questions, marks or years.';

// The chat messages for Workers AI from a validated request ({ turns, images }, see policy.js): a short system message, then the turns, with the
// pictures (as data addresses) in front of the text of the first user turn. Returns { messages, dropped }, dropped being how many pictures
// did not fit.
export function aiMessages({ turns, images, task }) {
  const kept = images.slice(0, AI_LIMITS.maxImages);
  const dropped = images.length - kept.length;
  const messages = [{ role: 'system', content: task === 'tutor' ? TUTOR_SYSTEM : SYSTEM }];
  turns.forEach((t, i) => {
    if (i === 0 && kept.length > 0) {
      const note = dropped > 0 ? `\n\n(Only the first ${kept.length} of ${images.length} pictures could be sent. Say so if the working seems to stop early.)` : '';
      messages.push({
        role: 'user',
        content: [
          ...kept.map((img) => ({ type: 'image_url', image_url: { url: `data:${img.media_type};base64,${img.data}` } })),
          { type: 'text', text: t.content + note },
        ],
      });
    } else messages.push({ role: t.role, content: t.content });
  });
  return { messages, dropped };
}

// The text that one server-sent event of Workers AI carries, or '' for none. Models answer in one of two shapes: {"response":"..."} or the
// OpenAI shape {"choices":[{"delta":{"content":"..."}}]}. Returns { text, finish } ; finish is the reason the model stopped, when it says.
export function aiEventText(data) {
  let ev;
  try { ev = JSON.parse(data); } catch { return { text: '', finish: '' }; }
  if (!ev || typeof ev !== 'object') return { text: '', finish: '' };
  if (typeof ev.response === 'string') return { text: ev.response, finish: '' };
  const choice = Array.isArray(ev.choices) ? ev.choices[0] : null;
  if (choice && typeof choice === 'object') {
    const delta = choice.delta && typeof choice.delta.content === 'string' ? choice.delta.content : (typeof choice.text === 'string' ? choice.text : '');
    return { text: delta, finish: typeof choice.finish_reason === 'string' ? choice.finish_reason : '' };
  }
  return { text: '', finish: '' };
}

// Reads the stream Workers AI returns for { stream: true } and calls onText(delta) for every piece of text. Resolves { truncated }.
// Also accepts a plain object ({ response } or an OpenAI-shaped answer), which some models return instead of a stream.
export async function readAiStream(result, onText) {
  if (result && typeof result.getReader !== 'function') {
    const text = typeof result === 'string' ? result : aiEventText(JSON.stringify(result)).text || (result && typeof result.response === 'string' ? result.response : '');
    if (text) onText(text);
    return { truncated: false };
  }
  if (!result) return { truncated: false };
  const reader = result.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let truncated = false;
  const handle = (line) => {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (data === '' || data === '[DONE]') return;
    const { text, finish } = aiEventText(data);
    if (text) onText(text);
    if (finish === 'length') truncated = true;
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    for (let nl = buffer.indexOf('\n'); nl >= 0; nl = buffer.indexOf('\n')) {
      handle(buffer.slice(0, nl).trim());
      buffer = buffer.slice(nl + 1);
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) handle(buffer.trim());
  return { truncated };
}

// The code the page has words for, from what a failed Workers AI call threw. The free allowance running out is the one worth naming.
export function aiErrorCode(err) {
  const said = `${err && err.message ? err.message : ''} ${err && err.code ? err.code : ''}`.toLowerCase();
  if (said.includes('4006') || said.includes('neurons') || said.includes('daily free allocation') || said.includes('free allocation')) return 'quota_used';
  if (said.includes('429') || said.includes('rate limit') || said.includes('too many requests')) return 'rate_limited';
  if (said.includes('too large') || said.includes('too long') || said.includes('context length') || said.includes('maximum context')) return 'too_long';
  return 'service_error';
}
