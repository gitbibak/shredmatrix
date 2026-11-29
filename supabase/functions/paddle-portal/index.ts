import { createClient } from 'npm:@supabase/supabase-js@2.108.1';
import { checkBearerSecret, createPortalSession, fetchCustomerEmail, ownsPaddleCustomer, paddleApiBase } from '../_shared/paddle.js';

// Returns short-lived, authenticated Paddle customer portal links for the signed-in member only:
// { overview, cancel_subscription, update_payment_method }. verify_jwt = true in config.toml, and
// the token is verified again here to find out who is asking.

const allowedOrigins = new Set([
  'https://fullbalance.app',
  'https://www.fullbalance.app',
  'http://localhost:5173',
  'http://localhost:4173',
]);

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && allowedOrigins.has(origin) ? origin : 'https://fullbalance.app',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
});

Deno.serve(async (request: Request) => {
  const headers = cors(request.headers.get('origin'));
  const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return reply({ error: 'unauthorized' }, 401);
  const url = Deno.env.get('SUPABASE_URL') || '', anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '', serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !anonKey || !serviceKey) return reply({ error: 'server_configuration' }, 500);

  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: userError } = await authClient.auth.getUser(authorization.slice('Bearer '.length));
  if (userError || !user) return reply({ error: 'unauthorized' }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.from('account_entitlements').select('paddle_customer_id, paddle_subscription_id').eq('user_id', user.id).maybeSingle();
  if (error) return reply({ error: 'portal_unavailable' }, 503);
  const entitlement = data as { paddle_customer_id: string | null; paddle_subscription_id: string | null } | null;
  if (!entitlement?.paddle_customer_id) return reply({ error: 'no_subscription' }, 404);

  const paddleKey = checkBearerSecret(Deno.env.get('PADDLE_API_KEY'));
  if (!paddleKey.ok) {
    console.warn(paddleKey.problem === 'missing' ? 'paddle-portal: PADDLE_API_KEY is not set' : 'paddle-portal: PADDLE_API_KEY cannot be sent in a header; set it again');
    return reply({ error: 'portal_unavailable' }, 503);
  }
  const base = paddleApiBase(Deno.env.get('PADDLE_ENVIRONMENT'));

  // Only open the portal for the person who provably owns the Paddle customer's email address.
  const customer = await fetchCustomerEmail(fetch, base, paddleKey.value, entitlement.paddle_customer_id);
  if (customer.status === 'error') {
    console.error('paddle-portal: reading the Paddle customer failed');
    return reply({ error: 'portal_unavailable' }, 503);
  }
  if (customer.status === 'forbidden') {
    console.error('paddle-portal: PADDLE_API_KEY may not read customers; the email ownership check was skipped. Add the Customers (read) permission to the key.');
  } else if (!ownsPaddleCustomer(user.email, Boolean(user.email_confirmed_at), customer.email)) {
    console.warn('paddle-portal: account email differs from the Paddle customer email; portal not opened', user.id);
    return reply({ error: 'portal_unavailable', reason: 'email_mismatch' }, 403);
  }

  const links = await createPortalSession(fetch, base, paddleKey.value, entitlement.paddle_customer_id, entitlement.paddle_subscription_id);
  if (!links) {
    console.error('paddle-portal: Paddle portal session failed');
    return reply({ error: 'portal_unavailable' }, 503);
  }
  return reply(links, 200);
});
