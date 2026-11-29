import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let existingRow = null;

function query(table) {
  const record = { table, ops: [] };
  calls.push(record);
  const chain = {
    select: (...args) => { record.ops.push(['select', ...args]); return chain; },
    eq: (...args) => { record.ops.push(['eq', ...args]); return chain; },
    order: () => chain,
    limit: () => chain,
    maybeSingle: () => Promise.resolve({ data: existingRow, error: null }),
    upsert: (row, options) => { record.ops.push(['upsert', row, options]); return Promise.resolve({ error: null }); },
    delete: () => { record.ops.push(['delete']); return chain; },
    then: (resolve) => resolve({ error: null }),
  };
  return chain;
}

vi.mock('./supabase', () => ({
  isSupabaseReady: () => true,
  supabase: {
    from: (table) => query(table),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
  },
}));

const subscription = (endpoint) => ({
  endpoint,
  toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
});

function installBrowser({ permission = 'granted', current = null } = {}) {
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(current),
    subscribe: vi.fn().mockResolvedValue(subscription('https://fcm.googleapis.com/fcm/send/new-device')),
  };
  const registration = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { ready: Promise.resolve(registration), getRegistration: () => Promise.resolve(registration) },
  });
  window.PushManager = function PushManager() {};
  window.Notification = { permission };
  return pushManager;
}

describe('push subscriptions per device', () => {
  beforeEach(() => {
    calls.length = 0;
    existingRow = null;
    localStorage.clear();
    vi.resetModules();
  });

  it('re-subscribes silently when permission was granted but the subscription is gone', async () => {
    const pushManager = installBrowser({ current: null });
    existingRow = { endpoint: 'https://web.push.apple.com/old-phone', reminder_settings: { workout: { enabled: true } }, notification_hour: 18 };
    const { ensurePushSubscription } = await import('./pushService');

    expect(await ensurePushSubscription({ userId: 'user-1', language: 'tr' })).toBe('synced');
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    const upsert = calls.flatMap((c) => c.ops).find(([op]) => op === 'upsert');
    expect(upsert[2]).toEqual({ onConflict: 'user_id,endpoint' });
    // The new device inherits the reminder times chosen on the old one.
    expect(upsert[1]).toMatchObject({ endpoint: 'https://fcm.googleapis.com/fcm/send/new-device', notification_hour: 18, reminder_settings: { workout: { enabled: true } } });

    // At most once a day.
    expect(await ensurePushSubscription({ userId: 'user-1', language: 'tr' })).toBe('skipped');
  });

  it('never prompts or subscribes without an existing grant', async () => {
    const pushManager = installBrowser({ permission: 'default' });
    const { ensurePushSubscription } = await import('./pushService');
    expect(await ensurePushSubscription({ userId: 'user-1' })).toBe('skipped');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('removes only this device on sign-out', async () => {
    installBrowser({ current: subscription('https://fcm.googleapis.com/fcm/send/this-phone') });
    const { removeThisDeviceSubscription } = await import('./pushService');
    await removeThisDeviceSubscription();
    const ops = calls.find((c) => c.ops.some(([op]) => op === 'delete')).ops;
    expect(ops).toContainEqual(['eq', 'user_id', 'user-1']);
    expect(ops).toContainEqual(['eq', 'endpoint', 'https://fcm.googleapis.com/fcm/send/this-phone']);
  });
});
