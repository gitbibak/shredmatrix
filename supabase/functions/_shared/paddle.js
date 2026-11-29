// Pure Paddle Billing logic shared by paddle-webhook, paddle-portal, delete-account and
// admin-delete-user. Ported from the Subly (Hanory) implementation. No Deno globals: the
// Deno functions and the vitest suite (src/paddleBilling.test.js) import this file directly.
// Everything that touches the database or the network is injected (store / fetchImpl).

// Subscription statuses that keep Pro and block binding a different subscription.
// 'paused' is deliberately absent: a paused subscription is not being paid for.
export const LIVE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'];
// Statuses for which Paddle may still charge the customer later ('paused' can be resumed).
export const CANCELLABLE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due', 'paused'];
export const KNOWN_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due', 'paused', 'canceled'];

/** Events older or newer than this are refused, so a captured request cannot be replayed later. */
export const WEBHOOK_TOLERANCE_SECONDS = 300;
/** Paddle notifications are a few kilobytes; nothing larger is read into memory or hashed. */
export const MAX_WEBHOOK_BODY_BYTES = 1_000_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Allowed Pro price ids from PADDLE_PRO_PRICE_IDS ("pri_a,pri_b"). Unlike Subly there is no
 * hard-coded default: without the secret no price grants Pro.
 */
export function proPriceIds(value) {
  return String(value ?? '').split(',').map((entry) => entry.trim()).filter((entry) => /^pri_[A-Za-z0-9]+$/.test(entry));
}

/** Returns the first allowed Pro price on the subscription, or null when none is allowed. */
export function allowedProPrice(items, allowed) {
  for (const item of Array.isArray(items) ? items : []) {
    const id = item?.price?.id;
    if (id && allowed.includes(id)) return id;
  }
  return null;
}

export const isLiveStatus = (status) => LIVE_SUBSCRIPTION_STATUSES.includes(status ?? '');
export const isCancellableStatus = (status) => CANCELLABLE_SUBSCRIPTION_STATUSES.includes(status ?? '');

/** Whether a subscription event grants Pro right now. */
export function grantsPro(status, periodEnd, hasAllowedPrice, now = Date.now()) {
  if (!hasAllowedPrice) return false;
  if (isLiveStatus(status)) return true;
  return status === 'canceled' && periodEnd !== null && periodEnd !== undefined && new Date(periodEnd).getTime() > now;
}

/**
 * Pro access for an entitlement row (same rule as private.has_pro_access in SQL).
 * Founders always pass. A missing row is the free plan.
 */
export function hasProAccess(row, now = Date.now()) {
  if (!row) return false;
  if (row.plan === 'founder') return true;
  if (row.plan !== 'pro') return false;
  if (isLiveStatus(row.subscription_status)) return true;
  return row.subscription_status === 'canceled' && Boolean(row.current_period_ends_at) && new Date(row.current_period_ends_at).getTime() > now;
}

/**
 * An adjustment revokes Pro when it is an approved chargeback, or an approved full refund.
 * Refunds start as pending_approval and arrive again as adjustment.updated once Paddle approves;
 * chargebacks are created already approved. Partial refunds keep access.
 */
export function adjustmentRevokesPro(adjustment) {
  if (adjustment?.status !== 'approved') return false;
  if (adjustment.action === 'chargeback') return true;
  return adjustment.action === 'refund' && adjustment.type !== 'partial';
}

const toHex = (bytes) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const constantTimeEqual = (a, b) => {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
};

/** HMAC-SHA256 hex digest; used by the verifier and by tests to sign fixtures. */
export async function hmacHex(secret, message) {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

/**
 * Verifies a Paddle-Signature header ("ts=<unix seconds>;h1=<hex hmac>") against the RAW request
 * body: HMAC-SHA256(secret, "<ts>:<body>"). While a webhook secret is being rotated Paddle sends
 * more than one h1 value; the request is authentic when one of them matches.
 */
export async function verifyPaddleSignature(raw, header, secret, nowMs = Date.now()) {
  if (typeof raw !== 'string' || typeof header !== 'string' || !secret) return false;
  const fields = header.split(';').map((part) => part.trim().split('=', 2));
  const ts = fields.find(([name]) => name === 'ts')?.[1] ?? '';
  const signatures = fields
    .filter(([name, value]) => name === 'h1' && /^[0-9a-f]{64}$/i.test(value ?? ''))
    .map(([, value]) => value.toLowerCase());
  const timestamp = /^\d{1,12}$/.test(ts) ? Number(ts) : 0;
  if (!timestamp || signatures.length === 0 || Math.abs(nowMs / 1000 - timestamp) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const digest = await hmacHex(secret, `${ts}:${raw}`);
  // Compare against every candidate (no early exit).
  return signatures.map((signature) => constantTimeEqual(digest, signature)).includes(true);
}

export function paddleApiBase(environment) {
  return environment === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
}

/** Printable ASCII without spaces: the only characters a bearer token may contain. */
const HEADER_SAFE = /^[\x21-\x7e]+$/;

/** PADDLE_API_KEY and similar bearer tokens: { ok, value } or { ok: false, problem }. Never logs the value. */
export function checkBearerSecret(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return { ok: false, problem: 'missing' };
  return trimmed.length <= 512 && HEADER_SAFE.test(trimmed) ? { ok: true, value: trimmed } : { ok: false, problem: 'invalid' };
}

/**
 * Cancels a subscription immediately. A refused cancel is re-checked with GET: when Paddle already
 * reports the subscription as canceled, the goal is met and the call counts as successful.
 */
export async function cancelSubscriptionImmediately(fetchImpl, base, apiKey, subscriptionId) {
  const headers = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' };
  const path = `${base}/subscriptions/${encodeURIComponent(subscriptionId)}`;
  try {
    const response = await fetchImpl(`${path}/cancel`, { method: 'POST', headers, body: JSON.stringify({ effective_from: 'immediately' }) });
    if (response.ok) return { ok: true };
    const check = await fetchImpl(path, { method: 'GET', headers }).catch(() => null);
    if (check?.ok) {
      const body = await check.json().catch(() => null);
      if (body?.data?.status === 'canceled') return { ok: true };
    }
    return { ok: false, retryable: response.status === 429 || response.status >= 500, status: response.status };
  } catch {
    return { ok: false, retryable: true };
  }
}

/** Reads a Paddle customer's email address (GET /customers/{id}); lower-cased and trimmed. */
export async function fetchCustomerEmail(fetchImpl, base, apiKey, customerId) {
  try {
    const response = await fetchImpl(`${base}/customers/${encodeURIComponent(customerId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    });
    if (response.status === 403) return { status: 'forbidden' };
    if (!response.ok) return { status: 'error' };
    const body = await response.json();
    const email = typeof body?.data?.email === 'string' ? body.data.email.trim().toLowerCase() : '';
    return email ? { status: 'ok', email } : { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

/**
 * Paddle identifies customers by the email typed into the checkout, which nobody verifies. The
 * portal is only opened when the signed-in member's CONFIRMED email is the customer's email.
 */
export function ownsPaddleCustomer(userEmail, emailConfirmed, customerEmail) {
  const mine = String(userEmail ?? '').trim().toLowerCase();
  return Boolean(emailConfirmed) && mine.length > 0 && mine === String(customerEmail ?? '').trim().toLowerCase();
}

/** Creates an authenticated customer portal session (POST /customers/{id}/portal-sessions). */
export async function createPortalSession(fetchImpl, base, apiKey, customerId, subscriptionId) {
  try {
    const response = await fetchImpl(`${base}/customers/${encodeURIComponent(customerId)}/portal-sessions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(subscriptionId ? { subscription_ids: [subscriptionId] } : {}),
    });
    if (!response.ok) return null;
    const body = await response.json();
    const urls = body?.data?.urls;
    const overview = urls?.general?.overview;
    if (!overview) return null;
    const subscription = urls?.subscriptions?.find((item) => item.id === subscriptionId) ?? urls?.subscriptions?.[0];
    return {
      overview,
      cancel_subscription: subscription?.cancel_subscription ?? null,
      update_payment_method: subscription?.update_subscription_payment_method ?? null,
    };
  } catch {
    return null;
  }
}

export function parsePaddleEvent(raw) {
  try {
    const event = JSON.parse(raw);
    return event?.event_id && event.event_type && event.occurred_at && event.data && typeof event.data === 'object' ? event : null;
  } catch {
    return null;
  }
}

const ok = (body = {}) => ({ body: { received: true, ...body }, status: 200 });

/*
 * Store interface (implemented with the service-role client in paddle-webhook/index.ts and in
 * memory by the tests). Every method throws on a database error; "not found" is null.
 *   findBy(column, value)                    -> entitlement row | null
 *     column: 'paddle_subscription_id' | 'paddle_customer_id' | 'user_id'
 *   eventOccurredAt(eventId)                 -> ISO string | null
 *   clearCustomer(userId, customerId)        -> void
 *   upsertEntitlement(row)                   -> { error: null | { code } }
 *   revokeEntitlement(userId, subId, patch)  -> void
 *   recordEvent({ event_id, event_type, occurred_at }) -> 'inserted' | 'duplicate'
 *   releaseEvent(eventId)                    -> void
 */

async function isStale(store, current, event) {
  if (!current.last_paddle_event_id) return false;
  const lastOccurred = await store.eventOccurredAt(current.last_paddle_event_id);
  return Boolean(lastOccurred && new Date(event.occurred_at).getTime() < new Date(lastOccurred).getTime());
}

/** Applies a subscription.* event. Returns { body, status }. */
export async function handleSubscriptionEvent(store, event, { allowedPriceIds, log = console, now = Date.now() } = {}) {
  const data = event.data ?? {};
  const claimedUserId = data.custom_data?.supabase_user_id;
  const validClaim = typeof claimedUserId === 'string' && UUID.test(claimedUserId) ? claimedUserId : null;

  // An already bound subscription always wins. After that, server-side customer bindings win over
  // checkout custom_data (which the browser controls), except for subscription.created, where the
  // account that opened the checkout is the intended owner.
  const bySubscription = await store.findBy('paddle_subscription_id', data.id);
  let current = bySubscription;
  let bindCustomer = true;
  if (!current) {
    const byCustomer = await store.findBy('paddle_customer_id', data.customer_id);
    // Full Balance difference: free members have no entitlement row, so a valid claim without a
    // row still names a target account. The foreign key on user_id rejects deleted accounts.
    const claimed = validClaim ? (await store.findBy('user_id', validClaim)) ?? { user_id: validClaim, plan: 'free', isNew: true } : null;
    if (event.event_type === 'subscription.created' && claimed) {
      current = claimed;
      if (byCustomer && byCustomer.user_id !== claimed.user_id) {
        log.warn?.('paddle-webhook: Paddle customer is bound to a different account', data.customer_id, data.id);
        if (isLiveStatus(byCustomer.subscription_status)) {
          // paddle_customer_id is unique: keep it on the account with the live subscription.
          bindCustomer = false;
        } else {
          await store.clearCustomer(byCustomer.user_id, data.customer_id ?? '');
        }
      }
    } else {
      current = byCustomer ?? claimed;
    }
  }
  if (!current) return { body: { error: 'missing_user_reference' }, status: 422 };

  // Never let a different subscription overwrite one that is still live for this account.
  if (current.paddle_subscription_id && current.paddle_subscription_id !== data.id && isLiveStatus(current.subscription_status)) {
    log.warn?.('paddle-webhook: account already has another live subscription', current.paddle_subscription_id, data.id);
    return ok({ ignored: 'other_live_subscription' });
  }

  // Paddle does not guarantee delivery order; drop events older than the one already applied.
  if (current.paddle_subscription_id === data.id && await isStale(store, current, event)) return ok({ ignored: 'stale_event' });

  // Only the Pro prices grant Pro. A subscription without one is ignored unless it is the bound
  // subscription (e.g. its items changed), which then loses Pro.
  const proPrice = allowedProPrice(data.items, allowedPriceIds ?? []);
  if (!proPrice && !bySubscription) {
    log.warn?.('paddle-webhook: subscription has no allowed Pro price', data.id);
    return ok({ ignored: 'not_pro_price' });
  }

  const status = KNOWN_SUBSCRIPTION_STATUSES.includes(data.status) ? data.status : 'canceled';
  const periodEnd = data.current_billing_period?.ends_at ?? data.next_billed_at ?? null;
  // past_due keeps access while Paddle retries the payment; a failed dunning ends in subscription.canceled.
  const paidAccess = grantsPro(status, periodEnd, proPrice !== null, now);
  // Founding members keep 'founder' whatever happens to a subscription they bought anyway.
  const plan = current.plan === 'founder' ? 'founder' : paidAccess ? 'pro' : 'free';
  const { error } = await store.upsertEntitlement({
    user_id: current.user_id,
    plan,
    ...(bindCustomer ? { paddle_customer_id: data.customer_id ?? null } : {}),
    paddle_subscription_id: data.id ?? null,
    paddle_price_id: proPrice ?? data.items?.[0]?.price?.id ?? null,
    subscription_status: status,
    current_period_ends_at: periodEnd,
    cancel_at_period_end: data.scheduled_change?.action === 'cancel',
    last_paddle_event_id: event.event_id,
  });
  if (error?.code === '23503') return ok({ ignored: 'unknown_user' });
  if (error?.code === '23505') {
    // A unique Paddle id is bound to another account; retrying cannot fix it. Needs a manual look.
    log.error?.('paddle-webhook: Paddle id already bound to another account', data.customer_id, data.id);
    return ok({ ignored: 'binding_conflict' });
  }
  if (error) throw new Error('entitlement_update_failed');
  return ok({ plan });
}

/** Refunds and chargebacks end Pro immediately and stop future renewals. */
export async function handleAdjustmentEvent(store, event, { cancelSubscription, log = console, now = Date.now() } = {}) {
  const adjustment = event.data ?? {};
  if (!adjustmentRevokesPro(adjustment)) return ok();
  if (!adjustment.subscription_id) return ok({ ignored: 'no_subscription' });
  const current = await store.findBy('paddle_subscription_id', adjustment.subscription_id);
  if (!current) return ok({ ignored: 'unknown_subscription' });

  if (isCancellableStatus(current.subscription_status)) {
    const result = cancelSubscription ? await cancelSubscription(adjustment.subscription_id) : { ok: false, retryable: false, missingKey: true };
    if (result.missingKey) log.warn?.('paddle-webhook: PADDLE_API_KEY is not set (or not usable); cancel the refunded subscription manually', adjustment.subscription_id);
    else if (!result.ok && result.retryable) throw new Error('paddle_cancel_failed');
    else if (!result.ok) log.error?.('paddle-webhook: Paddle refused to cancel subscription', adjustment.subscription_id, result.status);
  }

  await store.revokeEntitlement(current.user_id, adjustment.subscription_id, {
    plan: current.plan === 'founder' ? 'founder' : 'free',
    subscription_status: 'canceled',
    current_period_ends_at: new Date(now).toISOString(),
    cancel_at_period_end: false,
    last_paddle_event_id: event.event_id,
  });
  return ok({ revoked: adjustment.action ?? 'adjustment' });
}

/**
 * Full webhook pipeline: signature -> parse -> ledger (dedupe) -> handler, with the ledger row
 * released whenever the event was not fully applied, so Paddle's retry is processed again.
 */
export async function processPaddleWebhook({ method, raw, signatureHeader, secret, store, allowedPriceIds, cancelSubscription, log = console, now = Date.now() }) {
  if (method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  if (!secret) return { status: 500, body: { error: 'server_configuration' } };
  if (typeof raw !== 'string' || raw.length > MAX_WEBHOOK_BODY_BYTES) return { status: 413, body: { error: 'payload_too_large' } };
  if (!await verifyPaddleSignature(raw, signatureHeader ?? '', secret, now)) return { status: 401, body: { error: 'invalid_signature' } };
  const event = parsePaddleEvent(raw);
  if (!event) return { status: 400, body: { error: 'invalid_payload' } };

  let recorded;
  try {
    recorded = await store.recordEvent({ event_id: event.event_id, event_type: event.event_type, occurred_at: event.occurred_at });
  } catch {
    return { status: 500, body: { error: 'ledger_failed' } };
  }
  if (recorded === 'duplicate') return { status: 200, body: { received: true, duplicate: true } };

  const isAdjustment = event.event_type === 'adjustment.created' || event.event_type === 'adjustment.updated';
  if (!event.event_type.startsWith('subscription.') && !isAdjustment) return { status: 200, body: { received: true } };

  const release = async () => {
    try { await store.releaseEvent(event.event_id); } catch { log.error?.('paddle-webhook: releasing ledger row failed', event.event_id); }
  };
  try {
    const outcome = isAdjustment
      ? await handleAdjustmentEvent(store, event, { cancelSubscription, log, now })
      : await handleSubscriptionEvent(store, event, { allowedPriceIds, log, now });
    if (outcome.status >= 400) await release();
    return outcome;
  } catch (error) {
    log.error?.('paddle-webhook: processing failed', event.event_type, error instanceof Error ? error.message : String(error));
    await release();
    return { status: 500, body: { error: 'processing_failed' } };
  }
}

/**
 * Account deletion: a live Paddle subscription would keep charging a deleted account. Cancel it
 * first; when that is impossible the deletion is refused (409) so the member can cancel themselves.
 * Returns { ok: true } or { ok: false, code, status }.
 */
export async function cancelBeforeDeletion(entitlement, { apiKey, environment, fetchImpl }) {
  if (!entitlement?.paddle_subscription_id || !isCancellableStatus(entitlement.subscription_status)) return { ok: true };
  const key = checkBearerSecret(apiKey);
  if (!key.ok) return { ok: false, code: 'subscription_cancel_failed', status: 409 };
  const result = await cancelSubscriptionImmediately(fetchImpl, paddleApiBase(environment), key.value, entitlement.paddle_subscription_id);
  return result.ok ? { ok: true } : { ok: false, code: 'subscription_cancel_failed', status: 409 };
}
