import { useEffect, useState } from 'react';
import { isBillingEnabled } from './billing';

// The signed-in member's Full Balance Pro entitlement, read once per session from
// account_entitlements (RLS: own row only; members cannot write it). No row = free plan.
// `unlocked` is what gates use: it is always true while billing is disabled.

export const ENTITLEMENT_COLUMNS = 'plan, subscription_status, current_period_ends_at, cancel_at_period_end, paddle_subscription_id';
const LIVE = ['active', 'trialing', 'past_due'];

/** Pure: maps a row (or null) to the shape the UI uses. Mirrors private.has_pro_access(). */
export function toEntitlement(row, enabled = isBillingEnabled(), now = Date.now()) {
  const plan = ['pro', 'founder'].includes(row?.plan) ? row.plan : 'free';
  const status = row?.subscription_status || null;
  const periodEnd = row?.current_period_ends_at || null;
  const isFounder = plan === 'founder';
  const isPro = isFounder || (plan === 'pro' && (LIVE.includes(status)
    || (status === 'canceled' && Boolean(periodEnd) && new Date(periodEnd).getTime() > now)));
  return {
    enabled,
    plan,
    isPro,
    isFounder,
    status,
    periodEnd,
    cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end),
    hasSubscription: Boolean(row?.paddle_subscription_id),
    unlocked: !enabled || isPro,
  };
}

/** Plan line for Profile: free | founder | pro (renews / ends / past_due / paused). */
export function describePlan(entitlement) {
  if (entitlement.isFounder) return { kind: 'founder' };
  if (entitlement.plan !== 'pro') return { kind: 'free' };
  if (entitlement.status === 'past_due') return { kind: 'past_due' };
  if (entitlement.status === 'paused') return { kind: 'paused' };
  if (entitlement.cancelAtPeriodEnd || entitlement.status === 'canceled') return { kind: 'ending', date: entitlement.periodEnd };
  return { kind: 'renews', date: entitlement.periodEnd };
}

const FREE = toEntitlement(null);
let cache = { userId: null, value: FREE, promise: null };
const listeners = new Set();
const publish = () => listeners.forEach((listener) => listener(cache.value));

async function currentSession() {
  const { supabase } = await import('./supabase');
  if (!supabase) return { supabase: null, user: null };
  const { data } = await supabase.auth.getSession();
  return { supabase, user: data?.session?.user || null };
}

/** The signed-in member ({ id, email }) or null. */
export async function getCurrentMember() {
  try {
    const { user } = await currentSession();
    return user ? { id: user.id, email: user.email || '' } : null;
  } catch {
    return null;
  }
}

let watchingAuth = false;

async function fetchEntitlement() {
  const { supabase, user } = await currentSession();
  if (!supabase || !user) return { userId: null, value: FREE };
  if (!watchingAuth) {
    watchingAuth = true;
    // A different member on the same device must never inherit the cached plan.
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (session?.user?.id && cache.userId && session.user.id !== cache.userId)) {
        resetEntitlement();
        if (session?.user) loadEntitlement();
      }
    });
  }
  const { data, error } = await supabase.from('account_entitlements').select(ENTITLEMENT_COLUMNS).eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return { userId: user.id, value: toEntitlement(data) };
}

/** Reads the entitlement once per session (and again with force). Never throws. */
export function loadEntitlement({ force = false } = {}) {
  if (!isBillingEnabled()) return Promise.resolve(FREE);
  if (cache.promise && !force) return cache.promise;
  cache.promise = fetchEntitlement()
    .then(({ userId, value }) => {
      cache = { ...cache, userId, value };
      publish();
      return value;
    })
    .catch(() => {
      // Unknown state: keep whatever was known; a failed read must never lock a founder out,
      // so the first failure is treated as unlocked and retried on the next load.
      cache.promise = null;
      return cache.value.unlocked ? cache.value : { ...cache.value, unlocked: true, unknown: true };
    });
  return cache.promise;
}

export function resetEntitlement() {
  cache = { userId: null, value: FREE, promise: null };
  publish();
}

/** After checkout: poll until the webhook has granted Pro (or give up). */
export async function waitForPro({ attempts = 15, intervalMs = 2000, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const value = await loadEntitlement({ force: true });
    if (value.isPro) return true;
    await sleep(intervalMs);
  }
  return false;
}

/** React hook: { ...entitlement, ready }. While billing is disabled it is static and unlocked. */
export function useEntitlement() {
  const enabled = isBillingEnabled();
  const [state, setState] = useState(() => ({ ...cache.value, ready: !enabled || Boolean(cache.userId) }));
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const listener = (value) => { if (active) setState({ ...value, ready: true }); };
    listeners.add(listener);
    loadEntitlement().then((value) => { if (active) setState({ ...value, ready: true }); });
    return () => { active = false; listeners.delete(listener); };
  }, [enabled]);
  // Until the row is known, gates stay open so founders never see a lock flash.
  return state.ready ? state : { ...state, unlocked: true };
}
