// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  adjustmentRevokesPro,
  cancelBeforeDeletion,
  checkBearerSecret,
  grantsPro,
  hasProAccess,
  hmacHex,
  ownsPaddleCustomer,
  processPaddleWebhook,
  proPriceIds,
  verifyPaddleSignature,
} from '../supabase/functions/_shared/paddle.js';

const SECRET = 'pdl_ntfset_test_secret';
const NOW = Date.parse('2026-12-01T10:00:00Z');
const USER = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';
const PRICES = ['pri_monthly01', 'pri_yearly01'];
const silent = { warn: () => {}, error: () => {} };

async function sign(raw, ts = Math.floor(NOW / 1000), secret = SECRET) {
  return `ts=${ts};h1=${await hmacHex(secret, `${ts}:${raw}`)}`;
}

function memoryStore(rows = [], events = {}) {
  const entitlements = new Map(rows.map((row) => [row.user_id, { ...row }]));
  const ledger = new Map(Object.entries(events));
  const knownUsers = new Set([USER, OTHER]);
  return {
    entitlements,
    ledger,
    async findBy(column, value) {
      if (!value) return null;
      return [...entitlements.values()].find((row) => row[column] === value) ?? null;
    },
    async eventOccurredAt(id) { return ledger.get(id) ?? null; },
    async clearCustomer(userId) { entitlements.get(userId).paddle_customer_id = null; },
    async upsertEntitlement(row) {
      if (!knownUsers.has(row.user_id)) return { error: { code: '23503' } };
      entitlements.set(row.user_id, { ...(entitlements.get(row.user_id) ?? {}), ...row });
      return { error: null };
    },
    async revokeEntitlement(userId, subscriptionId, patch) {
      const row = entitlements.get(userId);
      if (row?.paddle_subscription_id === subscriptionId) Object.assign(row, patch);
    },
    async recordEvent({ event_id, occurred_at }) {
      if (ledger.has(event_id)) return 'duplicate';
      ledger.set(event_id, occurred_at);
      return 'inserted';
    },
    async releaseEvent(id) { ledger.delete(id); },
  };
}

function subscriptionEvent(type, data = {}, meta = {}) {
  return {
    event_id: meta.id ?? `evt_${Math.random().toString(36).slice(2)}`,
    event_type: type,
    occurred_at: meta.occurredAt ?? '2026-12-01T09:59:00Z',
    data: {
      id: 'sub_01',
      status: 'active',
      customer_id: 'ctm_01',
      custom_data: { supabase_user_id: USER },
      current_billing_period: { ends_at: '2027-01-01T00:00:00Z' },
      items: [{ price: { id: 'pri_monthly01' } }],
      ...data,
    },
  };
}

async function deliver(store, event, options = {}) {
  const raw = JSON.stringify(event);
  return processPaddleWebhook({ method: 'POST', raw, signatureHeader: await sign(raw), secret: SECRET, store, allowedPriceIds: PRICES, log: silent, now: NOW, ...options });
}

describe('Paddle signature verification', () => {
  it('accepts a valid signature, also among several h1 values during rotation', async () => {
    const raw = '{"a":1}';
    const header = await sign(raw);
    expect(await verifyPaddleSignature(raw, header, SECRET, NOW)).toBe(true);
    const rotated = `${header};h1=${'0'.repeat(64)}`;
    expect(await verifyPaddleSignature(raw, rotated, SECRET, NOW)).toBe(true);
  });

  it('rejects a wrong secret, a modified body, an expired timestamp and malformed headers', async () => {
    const raw = '{"a":1}';
    expect(await verifyPaddleSignature(raw, await sign(raw, undefined, 'wrong'), SECRET, NOW)).toBe(false);
    expect(await verifyPaddleSignature('{"a":2}', await sign(raw), SECRET, NOW)).toBe(false);
    expect(await verifyPaddleSignature(raw, await sign(raw, Math.floor(NOW / 1000) - 301), SECRET, NOW)).toBe(false);
    expect(await verifyPaddleSignature(raw, await sign(raw, Math.floor(NOW / 1000) + 301), SECRET, NOW)).toBe(false);
    for (const header of ['', 'garbage', 'ts=abc;h1=xyz', `h1=${'a'.repeat(64)}`, `ts=${Math.floor(NOW / 1000)}`, `ts=${Math.floor(NOW / 1000)};h1=nothex`]) {
      expect(await verifyPaddleSignature(raw, header, SECRET, NOW)).toBe(false);
    }
    expect(await verifyPaddleSignature(raw, await sign(raw), '', NOW)).toBe(false);
  });

  it('refuses unsigned requests before touching the store', async () => {
    const store = memoryStore();
    const spy = vi.spyOn(store, 'recordEvent');
    const raw = JSON.stringify(subscriptionEvent('subscription.created'));
    const outcome = await processPaddleWebhook({ method: 'POST', raw, signatureHeader: 'ts=1;h1=00', secret: SECRET, store, allowedPriceIds: PRICES, log: silent, now: NOW });
    expect(outcome.status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('Paddle webhook decisions', () => {
  it('subscription.created binds the checkout account and grants Pro (new row for a free member)', async () => {
    const store = memoryStore();
    const outcome = await deliver(store, subscriptionEvent('subscription.created'));
    expect(outcome).toEqual({ status: 200, body: { received: true, plan: 'pro' } });
    expect(store.entitlements.get(USER)).toMatchObject({ plan: 'pro', paddle_subscription_id: 'sub_01', paddle_customer_id: 'ctm_01', subscription_status: 'active', paddle_price_id: 'pri_monthly01' });
  });

  it('dedupes repeated events through the ledger', async () => {
    const store = memoryStore();
    const event = subscriptionEvent('subscription.created', {}, { id: 'evt_same' });
    await deliver(store, event);
    expect((await deliver(store, event)).body).toEqual({ received: true, duplicate: true });
  });

  it('updated with a scheduled cancel keeps Pro and records cancel_at_period_end', async () => {
    const store = memoryStore();
    await deliver(store, subscriptionEvent('subscription.created', {}, { occurredAt: '2026-12-01T09:00:00Z' }));
    await deliver(store, subscriptionEvent('subscription.updated', { scheduled_change: { action: 'cancel' } }));
    expect(store.entitlements.get(USER)).toMatchObject({ plan: 'pro', cancel_at_period_end: true });
  });

  it('canceled after the period ends removes Pro; past_due keeps it; paused removes it', async () => {
    const store = memoryStore();
    await deliver(store, subscriptionEvent('subscription.created', {}, { occurredAt: '2026-12-01T09:00:00Z' }));
    await deliver(store, subscriptionEvent('subscription.past_due', { status: 'past_due' }, { occurredAt: '2026-12-01T09:10:00Z' }));
    expect(store.entitlements.get(USER).plan).toBe('pro');
    await deliver(store, subscriptionEvent('subscription.paused', { status: 'paused' }, { occurredAt: '2026-12-01T09:20:00Z' }));
    expect(store.entitlements.get(USER).plan).toBe('free');
    await deliver(store, subscriptionEvent('subscription.canceled', { status: 'canceled', current_billing_period: { ends_at: '2026-11-30T00:00:00Z' } }, { occurredAt: '2026-12-01T09:30:00Z' }));
    expect(store.entitlements.get(USER)).toMatchObject({ plan: 'free', subscription_status: 'canceled' });
  });

  it('canceled with time left in the paid period keeps Pro until it ends', () => {
    expect(grantsPro('canceled', '2026-12-15T00:00:00Z', true, NOW)).toBe(true);
    expect(grantsPro('canceled', '2026-11-15T00:00:00Z', true, NOW)).toBe(false);
    expect(grantsPro('active', null, false, NOW)).toBe(false);
  });

  it('drops a stale event that is older than the one already applied', async () => {
    const store = memoryStore();
    await deliver(store, subscriptionEvent('subscription.updated', { status: 'canceled', current_billing_period: { ends_at: '2026-11-01T00:00:00Z' } }, { occurredAt: '2026-12-01T09:50:00Z' }));
    const outcome = await deliver(store, subscriptionEvent('subscription.updated', { status: 'active' }, { occurredAt: '2026-12-01T09:00:00Z' }));
    expect(outcome.body.ignored).toBe('stale_event');
    expect(store.entitlements.get(USER).plan).toBe('free');
  });

  it('never overwrites another live subscription on the same account', async () => {
    const store = memoryStore([{ user_id: USER, plan: 'pro', paddle_subscription_id: 'sub_old', paddle_customer_id: 'ctm_01', subscription_status: 'active' }]);
    const outcome = await deliver(store, subscriptionEvent('subscription.created', { id: 'sub_new' }));
    expect(outcome.body.ignored).toBe('other_live_subscription');
    expect(store.entitlements.get(USER).paddle_subscription_id).toBe('sub_old');
  });

  it('ignores prices that are not the Pro prices', async () => {
    const store = memoryStore();
    const outcome = await deliver(store, subscriptionEvent('subscription.created', { items: [{ price: { id: 'pri_other' } }] }));
    expect(outcome.body.ignored).toBe('not_pro_price');
    expect(store.entitlements.size).toBe(0);
    expect(proPriceIds('pri_a, pri_b,,bad')).toEqual(['pri_a', 'pri_b']);
    expect(proPriceIds(undefined)).toEqual([]);
  });

  it('an existing binding beats browser custom_data outside subscription.created', async () => {
    const store = memoryStore([{ user_id: USER, plan: 'pro', paddle_subscription_id: 'sub_01', paddle_customer_id: 'ctm_01', subscription_status: 'active' }]);
    await deliver(store, subscriptionEvent('subscription.updated', { custom_data: { supabase_user_id: OTHER } }));
    expect(store.entitlements.has(OTHER)).toBe(false);
    expect(store.entitlements.get(USER).last_paddle_event_id).toBeTruthy();
  });

  it('answers 422 and releases the ledger row when no account can be found', async () => {
    const store = memoryStore();
    const event = subscriptionEvent('subscription.updated', { custom_data: null });
    const outcome = await deliver(store, event);
    expect(outcome.status).toBe(422);
    expect(store.ledger.has(event.event_id)).toBe(false);
  });

  it('ignores a deleted account (foreign key) with 200 so Paddle stops retrying', async () => {
    const store = memoryStore();
    const outcome = await deliver(store, subscriptionEvent('subscription.created', { custom_data: { supabase_user_id: '00000000-0000-4000-8000-000000000000' } }));
    expect(outcome.body.ignored).toBe('unknown_user');
  });

  it('releases the ledger row when processing fails so the retry is applied', async () => {
    const store = memoryStore();
    store.findBy = async () => { throw new Error('db down'); };
    const event = subscriptionEvent('subscription.created');
    expect((await deliver(store, event)).status).toBe(500);
    expect(store.ledger.has(event.event_id)).toBe(false);
  });

  it('an approved full refund or chargeback revokes Pro and cancels the subscription', async () => {
    const store = memoryStore([{ user_id: USER, plan: 'pro', paddle_subscription_id: 'sub_01', paddle_customer_id: 'ctm_01', subscription_status: 'active' }]);
    const cancelSubscription = vi.fn().mockResolvedValue({ ok: true });
    const refund = { event_id: 'evt_refund', event_type: 'adjustment.updated', occurred_at: '2026-12-01T09:59:30Z', data: { action: 'refund', status: 'approved', type: 'full', subscription_id: 'sub_01' } };
    const outcome = await deliver(store, refund, { cancelSubscription });
    expect(outcome.body.revoked).toBe('refund');
    expect(cancelSubscription).toHaveBeenCalledWith('sub_01');
    expect(store.entitlements.get(USER)).toMatchObject({ plan: 'free', subscription_status: 'canceled' });
    expect(adjustmentRevokesPro({ action: 'chargeback', status: 'approved' })).toBe(true);
    expect(adjustmentRevokesPro({ action: 'refund', status: 'pending_approval' })).toBe(false);
    expect(adjustmentRevokesPro({ action: 'refund', status: 'approved', type: 'partial' })).toBe(false);
  });

  it('a retryable cancel failure on refund fails the event so Paddle retries', async () => {
    const store = memoryStore([{ user_id: USER, plan: 'pro', paddle_subscription_id: 'sub_01', subscription_status: 'active' }]);
    const refund = { event_id: 'evt_r2', event_type: 'adjustment.created', occurred_at: '2026-12-01T09:59:30Z', data: { action: 'chargeback', status: 'approved', subscription_id: 'sub_01' } };
    const outcome = await deliver(store, refund, { cancelSubscription: async () => ({ ok: false, retryable: true }) });
    expect(outcome.status).toBe(500);
    expect(store.ledger.has('evt_r2')).toBe(false);
  });
});

describe('founding members', () => {
  it('founders always have Pro access and are never downgraded by a subscription or refund', async () => {
    expect(hasProAccess({ plan: 'founder' }, NOW)).toBe(true);
    expect(hasProAccess(null, NOW)).toBe(false);
    expect(hasProAccess({ plan: 'pro', subscription_status: 'paused' }, NOW)).toBe(false);
    const store = memoryStore([{ user_id: USER, plan: 'founder' }]);
    await deliver(store, subscriptionEvent('subscription.created', {}, { occurredAt: '2026-12-01T09:00:00Z' }));
    await deliver(store, subscriptionEvent('subscription.canceled', { status: 'canceled', current_billing_period: { ends_at: '2026-11-01T00:00:00Z' } }));
    expect(store.entitlements.get(USER).plan).toBe('founder');
    await deliver(store, { event_id: 'evt_f', event_type: 'adjustment.created', occurred_at: '2026-12-01T09:59:59Z', data: { action: 'refund', status: 'approved', subscription_id: 'sub_01' } }, { cancelSubscription: async () => ({ ok: true }) });
    expect(store.entitlements.get(USER).plan).toBe('founder');
  });
});

describe('portal and deletion helpers', () => {
  it('opens the portal only for the confirmed owner of the Paddle email', () => {
    expect(ownsPaddleCustomer('A@Example.com', true, 'a@example.com')).toBe(true);
    expect(ownsPaddleCustomer('a@example.com', false, 'a@example.com')).toBe(false);
    expect(ownsPaddleCustomer('b@example.com', true, 'a@example.com')).toBe(false);
  });

  it('cancels a live subscription before deletion and refuses when that is impossible', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    expect(await cancelBeforeDeletion(null, { apiKey: '', fetchImpl })).toEqual({ ok: true });
    expect(await cancelBeforeDeletion({ paddle_subscription_id: 'sub_1', subscription_status: 'canceled' }, { apiKey: '', fetchImpl })).toEqual({ ok: true });
    expect(await cancelBeforeDeletion({ paddle_subscription_id: 'sub_1', subscription_status: 'active' }, { apiKey: 'key', environment: 'production', fetchImpl })).toEqual({ ok: true });
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.paddle.com/subscriptions/sub_1/cancel');
    expect((await cancelBeforeDeletion({ paddle_subscription_id: 'sub_1', subscription_status: 'active' }, { apiKey: '', fetchImpl })).status).toBe(409);
    expect(checkBearerSecret('bad key with spaces').ok).toBe(false);
  });
});

describe('edge function wiring', () => {
  const read = (path) => readFileSync(resolve(path), 'utf8');
  it('webhook is signature-authenticated without a JWT; portal requires one', () => {
    const config = read('supabase/config.toml');
    expect(config).toMatch(/\[functions\.paddle-webhook\][\s\S]*?verify_jwt = false/);
    expect(config).toMatch(/\[functions\.paddle-portal\]\s*\nenabled = true\s*\nverify_jwt = true/);
  });
  it('both account deletion paths cancel Paddle first', () => {
    for (const path of ['supabase/functions/delete-account/index.ts', 'supabase/functions/admin-delete-user/index.ts']) {
      const source = read(path);
      expect(source.indexOf('cancelBeforeDeletion(')).toBeGreaterThan(0);
      expect(source.indexOf('cancelBeforeDeletion(')).toBeLessThan(source.indexOf('auth.admin.deleteUser'));
    }
  });
  it('the portal session is created server-side for the signed-in member only', () => {
    const source = read('supabase/functions/paddle-portal/index.ts');
    expect(source).toContain("eq('user_id', user.id)");
    expect(source).toContain('ownsPaddleCustomer(');
  });
});
