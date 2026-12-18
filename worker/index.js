import { MEAL_JSON_SCHEMA, buildMealPrompt, normalizeMealAnalysis, sanitizeMealContext, sanitizeVocabulary } from './mealAnalysis.js';

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_CHARS = 3.6 * 1024 * 1024;
const ALLOWED_IMAGE = /^data:image\/(?:jpeg|png|webp);base64,/i;

// Default stays on the model that is verified in production. Override with the
// MEAL_MODEL variable (wrangler.toml [vars]) to switch to a stronger vision model
// such as @cf/meta/llama-3.2-11b-vision-instruct without a code change.
export const DEFAULT_MEAL_MODEL = '@cf/moondream/moondream3.1-9B-A2B';

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  },
});

function isAllowedOrigin(request, env) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    if (host === 'fullbalance.app' || host === 'www.fullbalance.app') return true;
    // Local development only; the production worker never accepts these.
    return env?.ALLOW_LOCAL_ORIGINS === 'true' && (host === 'localhost' || host === '127.0.0.1');
  } catch {
    return false;
  }
}

function clientKey(request) {
  return request.headers.get('cf-connecting-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'anonymous';
}

// Signed-in members are identified by their Supabase session so the limit
// follows the person, not the network. Visitors on the public photo-calorie
// pages keep the tool, under a tighter per-IP limit.
async function memberId(request, env) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.length > 4096 || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  try {
    const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const user = await response.json();
    // Guest (anonymous) accounts can be created by anyone, so they get the
    // visitor limit, not the member one.
    if (user?.is_anonymous === true) return null;
    return typeof user?.id === 'string' && /^[0-9a-f-]{36}$/i.test(user.id) ? user.id : null;
  } catch {
    return null;
  }
}

export const DEFAULT_FREE_MEAL_PHOTOS_PER_DAY = 3;

function freePhotoLimit(env) {
  const value = Number.parseInt(env?.FREE_MEAL_PHOTOS_PER_DAY, 10);
  return Number.isInteger(value) && value >= 1 && value <= 100 ? value : DEFAULT_FREE_MEAL_PHOTOS_PER_DAY;
}

// Full Balance Pro daily allowance, only when BILLING_ENABLED is "true". Runs with the member's
// own JWT: consume_meal_photo() is SECURITY DEFINER and counts for auth.uid(), so the worker
// never needs the service key. Pro and founding members come back unlimited. Fails closed.
async function consumeMealPhoto(request, env) {
  const token = (request.headers.get('authorization') || '').slice(7).trim();
  try {
    const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/consume_meal_photo`, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_limit: freePhotoLimit(env) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { error: true };
    const rows = await response.json();
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row || typeof row.allowed !== 'boolean') return { error: true };
    return { allowed: row.allowed, remaining: row.unlimited ? null : Math.max(0, Number(row.remaining) || 0) };
  } catch {
    return { error: true };
  }
}

// Fails closed: if the limiter itself errors, the request is refused rather
// than letting unmetered AI calls through.
async function withinLimit(limiter, key) {
  if (!limiter?.limit) return true;
  try {
    const { success } = await limiter.limit({ key });
    return Boolean(success);
  } catch (error) {
    console.warn('rate_limit_unavailable', error instanceof Error ? error.message : 'unknown');
    return false;
  }
}

// Content-Length can be missing or false on a chunked request; count the bytes.
async function readJsonBody(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY_BYTES) return { error: 'image_too_large' };
  if (!request.body) return { error: 'invalid_request' };
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return { error: 'image_too_large' };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    return { body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { error: 'invalid_request' };
  }
}

function pickModelText(result) {
  const choice = result?.choices?.[0] ?? result?.result?.choices?.[0];
  if (choice) {
    if (choice.finish_reason !== 'stop' || !choice.message?.content) throw new Error('incomplete_model_response');
    return choice.message.content;
  }
  return result?.result?.answer
    ?? result?.result?.response
    ?? result?.response
    ?? result?.answer
    ?? result?.result
    ?? result;
}

export async function runVisionModel(env, { image, prompt, model }) {
  if (model === '@cf/qwen/qwen3.8-27b') {
    const result = await env.AI.run(model, {
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: image } },
      ] }],
      chat_template_kwargs: { enable_thinking: false },
      response_format: { type: 'json_object' },
      max_completion_tokens: 2000,
      stream: false,
    });
    return pickModelText(result);
  }
  if (model.includes('moondream')) {
    const result = await env.AI.run(model, {
      task: 'query',
      image,
      question: prompt,
      reasoning: false,
      stream: false,
      temperature: 0.1,
      max_tokens: 1400,
    });
    return pickModelText(result);
  }

  const input = {
    messages: [
      { role: 'system', content: 'You analyze meal photos and answer only with valid JSON.' },
      { role: 'user', content: prompt },
    ],
    image,
    temperature: 0.1,
    max_tokens: 1400,
    stream: false,
  };
  // JSON mode is only documented for the Llama 3.2 vision model family.
  if (model.includes('llama-3.2-11b-vision')) {
    input.response_format = { type: 'json_schema', json_schema: MEAL_JSON_SCHEMA };
  }
  const result = await env.AI.run(model, input);
  return pickModelText(result);
}

async function analyzeMeal(request, env) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!isAllowedOrigin(request, env)) return json({ error: 'forbidden_origin' }, 403);

  const member = await memberId(request, env);
  const allowed = member
    ? await withinLimit(env.MEAL_RATE_LIMIT, `member:${member}`)
    : await withinLimit(env.MEAL_ANON_RATE_LIMIT || env.MEAL_RATE_LIMIT, clientKey(request));
  if (!allowed) return json({ error: 'rate_limited' }, 429);

  const parsed = await readJsonBody(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.error === 'image_too_large' ? 413 : 400);
  const { body } = parsed;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'invalid_request' }, 400);
  }
  const image = typeof body.image === 'string' ? body.image : '';
  const language = ['tr', 'en', 'es'].includes(body.language) ? body.language : 'en';
  if (!ALLOWED_IMAGE.test(image) || image.length > MAX_IMAGE_CHARS) {
    return json({ error: 'invalid_image' }, 400);
  }
  const vocabulary = sanitizeVocabulary(body.vocabulary);
  const model = typeof env.MEAL_MODEL === 'string' && env.MEAL_MODEL.startsWith('@cf/') ? env.MEAL_MODEL : DEFAULT_MEAL_MODEL;

  // Visitors without a session keep the per-IP limiter only; the daily allowance is per member.
  let photoRemaining;
  if (member && env.BILLING_ENABLED === 'true') {
    const usage = await consumeMealPhoto(request, env);
    if (usage.error) return json({ error: 'analysis_unavailable' }, 503);
    if (!usage.allowed) return json({ error: 'photo_limit_reached', remaining: 0 }, 402);
    photoRemaining = usage.remaining;
  }

  try {
    const modelOutput = await runVisionModel(env, { image, prompt: buildMealPrompt(language, vocabulary, sanitizeMealContext(body.context)), model });
    const analysis = normalizeMealAnalysis(modelOutput);
    return json({ ...analysis, model, ...(photoRemaining !== undefined ? { photoRemaining } : {}) });
  } catch (error) {
    console.error('meal_analysis_failed', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'analysis_unavailable' }, 503);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/analyze-meal') return analyzeMeal(request, env);
    // Search Console ownership file must answer at its exact .html path; the
    // asset layer would otherwise redirect it to the extensionless URL.
    if (url.pathname === '/google43d75fde738355cf.html') {
      return new Response('google-site-verification: google43d75fde738355cf.html', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    return env.ASSETS.fetch(request);
  },
};
