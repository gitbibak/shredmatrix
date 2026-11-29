import { createClient } from 'npm:@supabase/supabase-js@2.108.1';
import {
  MAX_WEBHOOK_BODY_BYTES,
  cancelSubscriptionImmediately,
  checkBearerSecret,
  paddleApiBase,
  processPaddleWebhook,
  proPriceIds,
} from '../_shared/paddle.js';

// Paddle Billing webhook. verify_jwt = false in config.toml: requests are authenticated by the
// Paddle-Signature HMAC (5-minute tolerance, constant-time compare) before anything touches the
// database. All decisions live in ../_shared/paddle.js (tested by src/paddleBilling.test.js).
// Secrets: PADDLE_WEBHOOK_SECRET, PADDLE_API_KEY (refund cancels), PADDLE_ENVIRONMENT,
// PADDLE_PRO_PRICE_IDS (comma list of the monthly and yearly Pro price ids).

const ENTITLEMENT_COLUMNS = 'user_id, plan, paddle_customer_id, paddle_subscription_id, subscription_status, last_paddle_event_id';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const secret = Deno.env.get('PADDLE_WEBHOOK_SECRET') || '';
  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!secret || !url || !serviceKey) return json({ error: 'server_configuration' }, 500);
  if (Number(request.headers.get('content-length') ?? '0') > MAX_WEBHOOK_BODY_BYTES) return json({ error: 'payload_too_large' }, 413);
  const raw = await request.text();

  // The service-role client is created lazily, so it is only used after the signature check
  // inside processPaddleWebhook has passed.
  let adminClient: ReturnType<typeof createClient> | null = null;
  const admin = () => (adminClient ??= createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }));

  const store = {
    async findBy(column: string, value?: string | null) {
      if (!value) return null;
      const { data, error } = await admin().from('account_entitlements').select(ENTITLEMENT_COLUMNS).eq(column, value).maybeSingle();
      if (error) throw new Error(`entitlement_lookup_failed:${column}`);
      return data;
    },
    async eventOccurredAt(eventId: string) {
      const { data, error } = await admin().from('paddle_webhook_events').select('occurred_at').eq('event_id', eventId).maybeSingle();
      if (error) throw new Error('ledger_lookup_failed');
      return (data as { occurred_at?: string } | null)?.occurred_at ?? null;
    },
    async clearCustomer(userId: string, customerId: string) {
      const { error } = await admin().from('account_entitlements').update({ paddle_customer_id: null }).eq('user_id', userId).eq('paddle_customer_id', customerId);
      if (error) throw new Error('customer_rebind_failed');
    },
    async upsertEntitlement(row: Record<string, unknown>) {
      const { error } = await admin().from('account_entitlements').upsert(row, { onConflict: 'user_id' });
      return { error: error ? { code: error.code } : null };
    },
    async revokeEntitlement(userId: string, subscriptionId: string, patch: Record<string, unknown>) {
      const { error } = await admin().from('account_entitlements').update(patch).eq('user_id', userId).eq('paddle_subscription_id', subscriptionId);
      if (error) throw new Error('entitlement_update_failed');
    },
    async recordEvent(row: Record<string, unknown>) {
      const { error } = await admin().from('paddle_webhook_events').insert(row);
      if (error?.code === '23505') return 'duplicate';
      if (error) throw new Error('ledger_failed');
      return 'inserted';
    },
    async releaseEvent(eventId: string) {
      const { error } = await admin().from('paddle_webhook_events').delete().eq('event_id', eventId);
      if (error) throw new Error('ledger_release_failed');
    },
  };

  const cancelSubscription = async (subscriptionId: string) => {
    const key = checkBearerSecret(Deno.env.get('PADDLE_API_KEY'));
    if (!key.ok) return { ok: false, retryable: false, missingKey: true };
    return cancelSubscriptionImmediately(fetch, paddleApiBase(Deno.env.get('PADDLE_ENVIRONMENT')), key.value, subscriptionId);
  };

  const outcome = await processPaddleWebhook({
    method: request.method,
    raw,
    signatureHeader: request.headers.get('Paddle-Signature') ?? '',
    secret,
    store,
    allowedPriceIds: proPriceIds(Deno.env.get('PADDLE_PRO_PRICE_IDS')),
    cancelSubscription,
  });
  return json(outcome.body, outcome.status);
});
