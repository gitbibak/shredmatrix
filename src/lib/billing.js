// Full Balance Pro checkout (Paddle Billing, Paddle.js v2 overlay).
// Feature flag: billing is enabled only when all four VITE_PADDLE_* variables are set at build
// time. When it is off nothing here loads a script, and every gate in the app stays open.

export const PADDLE_SCRIPT_URL = 'https://cdn.paddle.com/paddle/v2/paddle.js';

export function readBillingConfig(env = import.meta.env) {
  const token = String(env?.VITE_PADDLE_CLIENT_TOKEN || '').trim();
  const environment = String(env?.VITE_PADDLE_ENVIRONMENT || '').trim();
  const monthly = String(env?.VITE_PADDLE_PRO_MONTHLY_PRICE_ID || '').trim();
  const yearly = String(env?.VITE_PADDLE_PRO_YEARLY_PRICE_ID || '').trim();
  const enabled = Boolean(token && ['sandbox', 'production'].includes(environment) && monthly && yearly);
  return { enabled, token, environment, priceIds: { monthly, yearly } };
}

const config = readBillingConfig();

export function isBillingEnabled() {
  return config.enabled;
}

const checkoutListeners = new Set();

/** Subscribe to Paddle checkout events ({ name, data }); returns an unsubscribe function. */
export function onCheckoutEvent(listener) {
  checkoutListeners.add(listener);
  return () => checkoutListeners.delete(listener);
}

let paddlePromise = null;

function injectScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && window.Paddle) { resolve(); return; }
    const script = existing || document.createElement('script');
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('billing_unavailable')), { once: true });
    if (!existing) {
      script.src = src;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

/** Loads and initializes Paddle.js once, only when a member actually opens checkout or /pay. */
export function loadPaddle() {
  if (!config.enabled) return Promise.reject(new Error('billing_not_configured'));
  paddlePromise ??= injectScript(PADDLE_SCRIPT_URL).then(() => {
    const Paddle = window.Paddle;
    if (!Paddle) throw new Error('billing_unavailable');
    if (config.environment === 'sandbox') Paddle.Environment.set('sandbox');
    Paddle.Initialize({
      token: config.token,
      eventCallback: (event) => checkoutListeners.forEach((listener) => {
        try { listener(event); } catch { /* a listener must not break checkout */ }
      }),
    });
    return Paddle;
  }).catch((error) => {
    paddlePromise = null;
    throw error;
  });
  return paddlePromise;
}

const PADDLE_LOCALES = { tr: 'tr', en: 'en', es: 'es' };

/** Options passed to Paddle.Checkout.open (exported for tests). */
export function buildCheckoutOptions(cycle, member, lang = 'tr', priceIds = config.priceIds) {
  const priceId = priceIds[cycle];
  if (!priceId) throw new Error('billing_not_configured');
  if (!member?.id) throw new Error('not_signed_in');
  return {
    items: [{ priceId, quantity: 1 }],
    ...(member.email ? { customer: { email: member.email } } : {}),
    customData: { supabase_user_id: member.id },
    settings: { displayMode: 'overlay', theme: 'dark', locale: PADDLE_LOCALES[lang] || 'en' },
  };
}

export async function openProCheckout(cycle, member, lang) {
  const options = buildCheckoutOptions(cycle, member, lang);
  const Paddle = await loadPaddle();
  Paddle.Checkout.open(options);
}
