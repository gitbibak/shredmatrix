// Opens the Paddle customer portal for the signed-in member. The session is created server-side
// by the paddle-portal edge function (JWT required), never in the browser.

export function isPortalUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && /(^|\.)paddle\.com$/.test(url.hostname);
  } catch {
    return false;
  }
}

/** Maps a failed paddle-portal response to a user-facing reason. */
export function portalFailure(status, body) {
  if (body?.reason === 'email_mismatch') return 'email_mismatch';
  if (status === 404 || body?.error === 'no_subscription') return 'no_subscription';
  return 'failed';
}

async function errorDetails(error) {
  const context = error?.context;
  if (!(context instanceof Response)) return {};
  const body = await context.clone().json().catch(() => undefined);
  return { status: context.status, body };
}

export async function fetchPortalLink() {
  const { supabase } = await import('./supabase');
  if (!supabase) return { ok: false, reason: 'failed' };
  try {
    const { data, error } = await supabase.functions.invoke('paddle-portal', { method: 'POST' });
    if (error) {
      const { status, body } = await errorDetails(error);
      return { ok: false, reason: portalFailure(status, body) };
    }
    return isPortalUrl(data?.overview) ? { ok: true, url: data.overview } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** Opens the tab synchronously (popup blockers), then points it at the portal or closes it. */
export async function openPortal() {
  const tab = window.open('', '_blank');
  if (tab) tab.opener = null;
  const result = await fetchPortalLink();
  if (!result.ok) {
    tab?.close();
    return result;
  }
  if (tab) tab.location.href = result.url;
  else window.location.assign(result.url);
  return result;
}
