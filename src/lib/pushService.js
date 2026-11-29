// ══════════════════════════════════════════════
// Full Balance — Push Notification Service
// Web Push API + Supabase subscription storage
// ══════════════════════════════════════════════

import { supabase, isSupabaseReady } from './supabase';

// VAPID public key (safe to hardcode — this is a PUBLIC key, like SSH public keys)
const VAPID_PUBLIC_KEY = 'BJVmYnFzWEc13jZMmuuRvE8EcjSfJ-5km9zgkEqqKE-K3v9wkwFg5JLsAmEePDfJYMta6M6Ne_qSDCBBftpK8wo';

const PUSH_PREF_KEY = 'fb_push_permission';
const PUSH_SUB_KEY = 'fb_push_subscription';

/**
 * Detect iOS and its version
 */
function getIOSVersion() {
  const match = navigator.userAgent.match(/OS (\d+)_(\d+)/);
  if (!match) return null;
  return { major: parseInt(match[1]), minor: parseInt(match[2]) };
}

/**
 * Check if running as standalone PWA (home screen app)
 */
export function isStandalone() {
  return (
    ('standalone' in navigator && navigator.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

/**
 * Check if push notifications are supported on this device
 */
export function isPushSupported() {
  // Basic feature detection
  if (!('serviceWorker' in navigator)) return false;
  if (!('PushManager' in window)) return false;
  if (!('Notification' in window)) return false;

  // iOS version check: need 16.4+ and must be standalone PWA
  const ios = getIOSVersion();
  if (ios) {
    // iOS < 16.4 doesn't support web push at all
    if (ios.major < 16 || (ios.major === 16 && ios.minor < 4)) return false;
    // iOS requires standalone mode (added to home screen) for push
    if (!isStandalone()) return false;
  }

  return true;
}

/**
 * Get reason why push is not supported (for UI messaging)
 */
export function getPushUnsupportedReason() {
  if (!('serviceWorker' in navigator)) return 'no-sw';
  if (!('PushManager' in window)) return 'no-push-api';
  if (!('Notification' in window)) return 'no-notification-api';

  const ios = getIOSVersion();
  if (ios) {
    if (ios.major < 16 || (ios.major === 16 && ios.minor < 4)) return 'ios-old';
    if (!isStandalone()) return 'ios-not-standalone';
  }

  return 'unknown';
}

/**
 * iPhone/iPad on iOS 16.4+ in a Safari tab: push only works after "Add to
 * Home Screen", so the app should explain that instead of asking.
 */
export function needsHomeScreenForPush() {
  const ios = getIOSVersion();
  if (!ios) return false;
  if (ios.major < 16 || (ios.major === 16 && ios.minor < 4)) return false;
  return !isStandalone();
}

/**
 * Get current notification permission status
 */
export function getPermissionStatus() {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission; // 'default', 'granted', 'denied'
}

/**
 * Check if user has dismissed the push prompt recently (14-day cooldown)
 */
export function wasRecentlyDismissed() {
  try {
    const dismissed = localStorage.getItem(PUSH_PREF_KEY);
    if (!dismissed) return false;
    return (Date.now() - parseInt(dismissed)) < 14 * 24 * 60 * 60 * 1000;
  } catch { return false; }
}

/**
 * Mark push prompt as dismissed
 */
export function dismissPushPrompt() {
  try { localStorage.setItem(PUSH_PREF_KEY, String(Date.now())); } catch {}
}

/**
 * Convert URL-safe base64 to Uint8Array for VAPID key
 */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Subscribe to push notifications
 * Returns { success: true, subscription } or { success: false, reason: string }
 */
export async function subscribeToPush({ language = 'en' } = {}) {
  // Pre-flight checks
  if (!VAPID_PUBLIC_KEY) {
    return { success: false, reason: 'vapid-missing' };
  }

  if (!isPushSupported()) {
    return { success: false, reason: getPushUnsupportedReason() };
  }

  try {
    // Step 1: Request permission (must be triggered by user gesture on iOS)
    let permission;
    try {
      permission = await Notification.requestPermission();
    } catch (permErr) {
      // Some browsers need callback style
      permission = await new Promise((resolve) => {
        Notification.requestPermission(resolve);
      });
    }

    if (permission !== 'granted') {
      return { success: false, reason: permission === 'denied' ? 'denied' : 'dismissed' };
    }

    // Step 2: Get service worker registration
    let registration;
    try {
      registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(() => reject(new Error('SW timeout')), 10000)),
      ]);
    } catch (swErr) {
      return { success: false, reason: 'sw-not-ready' };
    }

    // Step 3: Subscribe to push
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      try {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
      } catch (subErr) {
        return { success: false, reason: 'subscribe-failed', detail: subErr?.message };
      }
    }

    // Step 4: Save to Supabase
    await saveSubscription(subscription, language);

    // Step 5: Cache locally
    try {
      localStorage.setItem(PUSH_SUB_KEY, JSON.stringify(subscription.toJSON()));
    } catch {}

    // Step 6: Send welcome notification
    try {
      const welcome = {
        tr: { title: 'Hatırlatmalar açıldı', body: 'Antrenman ve su saatlerini hatırlatıcı ayarlarından seçebilirsin.' },
        en: { title: 'Reminders are on', body: 'Choose workout and water times in your reminder settings.' },
        es: { title: 'Recordatorios activados', body: 'Elige las horas de entrenamiento y agua en los ajustes.' },
      }[language] || { title: 'Reminders are on', body: 'Choose your times in reminder settings.' };
      await registration.showNotification(welcome.title, {
        body: welcome.body,
        icon: '/icon-192.png',
        badge: '/favicon-32.png',
        tag: 'fb-welcome',
        vibrate: [100, 50, 100],
      });
    } catch {}

    return { success: true, subscription };
  } catch (err) {
    return { success: false, reason: 'unknown', detail: err?.message };
  }
}

/**
 * Save push subscription to Supabase
 */
async function saveSubscription(subscription, language = 'en') {
  if (!isSupabaseReady()) throw new Error('not-connected');

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('not-signed-in');

    const sub = subscription.toJSON();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    // A new device starts with the reminder times the member already chose.
    const { data: existing } = await supabase
      .from('push_subscriptions')
      .select('endpoint, reminder_settings, notification_hour')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const row = {
      user_id: user.id,
      endpoint: sub.endpoint,
      p256dh: sub.keys?.p256dh || '',
      auth: sub.keys?.auth || '',
      language: ['tr', 'en', 'es'].includes(language) ? language : 'en',
      timezone,
      updated_at: new Date().toISOString(),
    };
    if (existing && existing.endpoint !== sub.endpoint) {
      if (existing.reminder_settings) row.reminder_settings = existing.reminder_settings;
      if (existing.notification_hour) row.notification_hour = existing.notification_hour;
    }
    const { error } = await supabase.from('push_subscriptions').upsert(row, {
      onConflict: 'user_id,endpoint',
    });
    if (error) throw error;
  } catch (err) {
    console.warn('[Push] Save subscription failed:', err?.message || err);
    throw err;
  }
}

/**
 * Unsubscribe from push notifications
 */
export async function unsubscribeFromPush() {
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    const endpoint = subscription?.endpoint;
    if (subscription) {
      await subscription.unsubscribe();
    }

    // Remove only this device; the member's other devices keep their reminders.
    if (isSupabaseReady() && endpoint) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', endpoint);
      }
    }

    localStorage.removeItem(PUSH_SUB_KEY);
  } catch (err) {
    console.warn('[Push] Unsubscribe failed:', err?.message || err);
  }
}

/**
 * Send a local notification (for testing / instant feedback)
 */
export async function sendLocalNotification(title, body, tag = 'fb-local', url = '/dashboard') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  try {
    const registration = await navigator.serviceWorker.ready;
    registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag,
      vibrate: [100, 50, 100],
      data: { url },
    });
  } catch (err) {
    console.warn('[Push] Local notification failed:', err?.message || err);
  }
}

const PUSH_SYNC_KEY = 'fb_push_synced';

/**
 * Members who already allowed notifications can lose the subscription itself
 * (browser reset, a new phone, an expired endpoint the server removed). Without
 * this they would never be asked again, because permission is no longer
 * "default". Re-subscribes silently, at most once a day per member.
 */
export async function ensurePushSubscription({ userId, language = 'en' } = {}) {
  if (!userId || !isSupabaseReady() || !isPushSupported()) return 'skipped';
  if (Notification.permission !== 'granted') return 'skipped';
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(PUSH_SYNC_KEY) === `${userId}:${today}`) return 'skipped';
  } catch { /* Storage is optional. */ }
  try {
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error('SW timeout')), 10000)),
    ]);
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }
    await saveSubscription(subscription, language);
    try { localStorage.setItem(PUSH_SYNC_KEY, `${userId}:${today}`); } catch { /* Optional. */ }
    return 'synced';
  } catch (err) {
    console.warn('[Push] Background sync failed:', err?.message || err);
    return 'failed';
  }
}

/** On sign-out, stop this device's reminders without touching other devices. */
export async function removeThisDeviceSubscription() {
  if (!isSupabaseReady() || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (user) await supabase.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', subscription.endpoint);
    try { localStorage.removeItem(PUSH_SYNC_KEY); } catch { /* Optional. */ }
  } catch (err) {
    console.warn('[Push] Sign-out cleanup failed:', err?.message || err);
  }
}
