import { describe, expect, it, vi } from 'vitest';
import worker, { DEFAULT_MEAL_MODEL } from './index';

const analysisAnswer = JSON.stringify({
  is_food: true,
  confidence: 0.8,
  items: [{ name: 'Apple', estimated_grams: 150, calories: 78 }],
});

function mealRequest(body = { image: 'data:image/jpeg;base64,YQ==', language: 'en' }, origin = 'https://fullbalance.app', extraHeaders = {}) {
  return new Request('https://fullbalance.app/api/analyze-meal', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin, 'cf-connecting-ip': '203.0.113.5', ...extraHeaders },
    body: JSON.stringify(body),
  });
}

describe('meal analysis worker', () => {
  it('supports multimodal chat answers without treating a truncated answer as complete', async () => {
    const run = vi.fn().mockResolvedValue({ choices: [{ finish_reason: 'stop', message: { content: analysisAnswer } }] });
    const env = { AI: { run }, MEAL_MODEL: '@cf/qwen/qwen3.8-27b' };
    expect((await worker.fetch(mealRequest(), env)).status).toBe(200);
    expect(run.mock.calls[0][1].messages[0].content[1].image_url.url).toBe('data:image/jpeg;base64,YQ==');
    run.mockResolvedValue({ choices: [{ finish_reason: 'length', message: { content: analysisAnswer } }] });
    expect((await worker.fetch(mealRequest(), env)).status).toBe(503);
  });
  it.each([null, [], 'meal', 42, true])('rejects a non-object payload: %j', async (body) => {
    const run = vi.fn();
    const response = await worker.fetch(mealRequest(body), { AI: { run } });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_request' });
    expect(run).not.toHaveBeenCalled();
  });
  it('waits for the complete model answer before normalizing it', async () => {
    const run = vi.fn().mockResolvedValue({ result: { answer: analysisAnswer }, usage: {} });

    const response = await worker.fetch(mealRequest(), { AI: { run } });
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.isFood).toBe(true);
    expect(result.model).toBe(DEFAULT_MEAL_MODEL);
    expect(run).toHaveBeenCalledWith(DEFAULT_MEAL_MODEL, expect.objectContaining({ stream: false, task: 'query' }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('forwards the canonical vocabulary to the prompt', async () => {
    const run = vi.fn().mockResolvedValue({ result: { answer: analysisAnswer } });
    await worker.fetch(mealRequest({ image: 'data:image/jpeg;base64,YQ==', language: 'tr', vocabulary: ['Rice (Cooked)'] }), { AI: { run } });
    expect(run.mock.calls[0][1].question).toContain('Rice (Cooked)');
  });

  it('uses the chat format and JSON mode for Llama vision models', async () => {
    const run = vi.fn().mockResolvedValue({ response: analysisAnswer });
    const env = { AI: { run }, MEAL_MODEL: '@cf/meta/llama-3.2-11b-vision-instruct' };
    const response = await worker.fetch(mealRequest(), env);
    expect(response.status).toBe(200);
    const [model, input] = run.mock.calls[0];
    expect(model).toBe('@cf/meta/llama-3.2-11b-vision-instruct');
    expect(input.image).toBe('data:image/jpeg;base64,YQ==');
    expect(input.messages[1].content).toContain('meal');
    expect(input.response_format.type).toBe('json_schema');
  });

  it('rejects requests over the per-client rate limit', async () => {
    const run = vi.fn();
    const limit = vi.fn().mockResolvedValue({ success: false });
    const response = await worker.fetch(mealRequest(), { AI: { run }, MEAL_RATE_LIMIT: { limit } });
    expect(response.status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: '203.0.113.5' });
    expect(run).not.toHaveBeenCalled();
  });

  it('rejects foreign origins and invalid images', async () => {
    const run = vi.fn();
    expect((await worker.fetch(mealRequest(undefined, 'https://evil.example'), { AI: { run } })).status).toBe(403);
    expect((await worker.fetch(mealRequest({ image: 'data:text/plain;base64,YQ==', language: 'en' }), { AI: { run } })).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it('reports a service error when the model fails', async () => {
    const run = vi.fn().mockRejectedValue(new Error('boom'));
    const response = await worker.fetch(mealRequest(), { AI: { run } });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'analysis_unavailable' });
  });
});

it('sends sanitized recipe context to the model without exposing it in the response', async () => {
  const run = vi.fn().mockResolvedValue({ response: JSON.stringify({ is_food: true, items: [{ name: 'Churchill', estimated_grams: 250, calories: 8 }] }) });
  const response = await worker.fetch(mealRequest({ image: 'data:image/jpeg;base64,YQ==', language: 'tr', context: 'Churchill, no sugar' }), { AI: { run } });
  expect(response.status).toBe(200);
  expect(run.mock.calls[0][1].question).toContain('Churchill, no sugar');
  expect(await response.text()).not.toContain('context');
});

describe('meal photo access limits', () => {
  const memberId = '11111111-2222-3333-4444-555555555555';
  const okModel = () => vi.fn().mockResolvedValue({ result: { answer: analysisAnswer } });
  const authEnv = (extra) => ({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon', ...extra });

  it('keys a verified member by account and a visitor by IP on the tighter limiter', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ id: memberId })));
    const memberLimit = vi.fn().mockResolvedValue({ success: true });
    const anonLimit = vi.fn().mockResolvedValue({ success: true });
    const env = authEnv({ AI: { run: okModel() }, MEAL_RATE_LIMIT: { limit: memberLimit }, MEAL_ANON_RATE_LIMIT: { limit: anonLimit } });

    expect((await worker.fetch(mealRequest(undefined, undefined, { authorization: 'Bearer good' }), env)).status).toBe(200);
    expect(memberLimit).toHaveBeenCalledWith({ key: `member:${memberId}` });
    expect(fetchSpy.mock.calls[0][0]).toBe('https://project.supabase.co/auth/v1/user');

    expect((await worker.fetch(mealRequest(), env)).status).toBe(200);
    expect(anonLimit).toHaveBeenCalledWith({ key: '203.0.113.5' });
    fetchSpy.mockRestore();
  });

  it('gives a guest (anonymous) account the visitor limit', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ id: memberId, is_anonymous: true })));
    const memberLimit = vi.fn().mockResolvedValue({ success: true });
    const anonLimit = vi.fn().mockResolvedValue({ success: true });
    const env = authEnv({ AI: { run: okModel() }, MEAL_RATE_LIMIT: { limit: memberLimit }, MEAL_ANON_RATE_LIMIT: { limit: anonLimit } });
    expect((await worker.fetch(mealRequest(undefined, undefined, { authorization: 'Bearer guest' }), env)).status).toBe(200);
    expect(memberLimit).not.toHaveBeenCalled();
    expect(anonLimit).toHaveBeenCalledWith({ key: '203.0.113.5' });
    fetchSpy.mockRestore();
  });

  it('treats an invalid session as a visitor', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 401 }));
    const memberLimit = vi.fn().mockResolvedValue({ success: true });
    const anonLimit = vi.fn().mockResolvedValue({ success: false });
    const run = okModel();
    const env = authEnv({ AI: { run }, MEAL_RATE_LIMIT: { limit: memberLimit }, MEAL_ANON_RATE_LIMIT: { limit: anonLimit } });
    expect((await worker.fetch(mealRequest(undefined, undefined, { authorization: 'Bearer forged' }), env)).status).toBe(429);
    expect(memberLimit).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('refuses the request when the limiter itself fails', async () => {
    const run = okModel();
    const limit = vi.fn().mockRejectedValue(new Error('limiter down'));
    expect((await worker.fetch(mealRequest(), { AI: { run }, MEAL_ANON_RATE_LIMIT: { limit } })).status).toBe(429);
    expect(run).not.toHaveBeenCalled();
  });

  it('measures the real body size instead of trusting Content-Length', async () => {
    const run = okModel();
    const big = 'x'.repeat(4 * 1024 * 1024 + 10);
    const request = new Request('https://fullbalance.app/api/analyze-meal', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://fullbalance.app', 'content-length': '10' },
      body: JSON.stringify({ image: big }),
    });
    expect((await worker.fetch(request, { AI: { run } })).status).toBe(413);
    expect(run).not.toHaveBeenCalled();
  });

  it('accepts localhost only when local development is switched on', async () => {
    const run = okModel();
    expect((await worker.fetch(mealRequest(undefined, 'http://localhost:5173'), { AI: { run } })).status).toBe(403);
    expect((await worker.fetch(mealRequest(undefined, 'http://localhost:5173'), { AI: { run }, ALLOW_LOCAL_ORIGINS: 'true' })).status).toBe(200);
  });
});

describe('Full Balance Pro daily photo allowance', () => {
  const memberId = '11111111-2222-3333-4444-555555555555';
  const okModel = () => vi.fn().mockResolvedValue({ result: { answer: analysisAnswer } });
  const env = (extra) => ({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon', MEAL_RATE_LIMIT: { limit: vi.fn().mockResolvedValue({ success: true }) }, ...extra });
  const signedIn = () => mealRequest(undefined, undefined, { authorization: 'Bearer member-token' });
  function mockSupabase(rpcRow, rpcStatus = 200) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (
      String(url).endsWith('/auth/v1/user')
        ? new Response(JSON.stringify({ id: memberId }))
        : new Response(JSON.stringify(rpcRow === undefined ? [] : [rpcRow]), { status: rpcStatus })
    ));
  }

  it('allows a free member within the allowance and reports what is left', async () => {
    const fetchSpy = mockSupabase({ allowed: true, remaining: 2, unlimited: false });
    const run = okModel();
    const response = await worker.fetch(signedIn(), env({ AI: { run }, BILLING_ENABLED: 'true' }));
    expect(response.status).toBe(200);
    expect((await response.json()).photoRemaining).toBe(2);
    const [rpcUrl, rpcInit] = fetchSpy.mock.calls[1];
    expect(rpcUrl).toBe('https://project.supabase.co/rest/v1/rpc/consume_meal_photo');
    // The member's own token, never a service key.
    expect(rpcInit.headers.authorization).toBe('Bearer member-token');
    expect(JSON.parse(rpcInit.body)).toEqual({ p_limit: 3 });
    fetchSpy.mockRestore();
  });

  it('blocks with 402 once the free allowance is used up, before running the model', async () => {
    const fetchSpy = mockSupabase({ allowed: false, remaining: 0, unlimited: false });
    const run = okModel();
    const response = await worker.fetch(signedIn(), env({ AI: { run }, BILLING_ENABLED: 'true' }));
    expect(response.status).toBe(402);
    expect(await response.json()).toEqual({ error: 'photo_limit_reached', remaining: 0 });
    expect(run).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('lets Pro and founding members through without a remaining count', async () => {
    const fetchSpy = mockSupabase({ allowed: true, remaining: null, unlimited: true });
    const response = await worker.fetch(signedIn(), env({ AI: { run: okModel() }, BILLING_ENABLED: 'true' }));
    expect(response.status).toBe(200);
    expect((await response.json()).photoRemaining).toBeNull();
    fetchSpy.mockRestore();
  });

  it('fails closed when the allowance cannot be checked', async () => {
    const fetchSpy = mockSupabase(undefined, 500);
    const run = okModel();
    expect((await worker.fetch(signedIn(), env({ AI: { run }, BILLING_ENABLED: 'true' }))).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('has no gate at all while billing is disabled', async () => {
    const fetchSpy = mockSupabase({ allowed: false, remaining: 0, unlimited: false });
    for (const flag of [undefined, 'false']) {
      const response = await worker.fetch(signedIn(), env({ AI: { run: okModel() }, BILLING_ENABLED: flag }));
      expect(response.status).toBe(200);
      expect(await response.json()).not.toHaveProperty('photoRemaining');
    }
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('/rpc/'))).toBe(false);
    fetchSpy.mockRestore();
  });

  it('keeps visitors without a session on the per-IP limiter only', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const anonLimit = vi.fn().mockResolvedValue({ success: true });
    const response = await worker.fetch(mealRequest(), env({ AI: { run: okModel() }, BILLING_ENABLED: 'true', MEAL_ANON_RATE_LIMIT: { limit: anonLimit } }));
    expect(response.status).toBe(200);
    expect(anonLimit).toHaveBeenCalledWith({ key: '203.0.113.5' });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
