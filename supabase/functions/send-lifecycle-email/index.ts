import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildEmail, dueStage, unsubscribePage } from './lifecycleEmail.js';

// Opt-in day-2 / day-7 reminder emails, plus the one-click unsubscribe link.
//   POST (cron, x-cron-secret)  -> send what is due
//   GET  ?t=<token>&l=<lang>     -> unsubscribe page
//   POST ?t=<token>              -> RFC 8058 one-click unsubscribe from the mail client

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || '';
const EMAIL_FROM = Deno.env.get('LIFECYCLE_EMAIL_FROM') || 'Tolga · Full Balance <tolga@fullbalance.app>';
const REPLY_TO = 'info@fullbalance.app';
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/send-lifecycle-email`;
const MAX_PER_RUN = 200;
const TOKEN_PATTERN = /^[0-9a-f-]{36}$/i;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

async function unsubscribe(supabase: ReturnType<typeof createClient>, token: string) {
  if (!TOKEN_PATTERN.test(token)) return false;
  const { data, error } = await supabase
    .from('profiles')
    .update({ email_reminders: false, email_reminders_at: new Date().toISOString() })
    .eq('email_unsub_token', token)
    .select('id');
  return !error && Array.isArray(data) && data.length === 1;
}

async function sendEmail(to: string, email: { subject: string; text: string; html: string }, unsubscribeUrl: string) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [to],
      reply_to: REPLY_TO,
      subject: email.subject,
      text: email.text,
      html: email.html,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>, <mailto:${REPLY_TO}?subject=unsubscribe>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
    signal: AbortSignal.timeout(10000),
  });
  return response.ok;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const token = url.searchParams.get('t') || '';
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  if (token) {
    const ok = await unsubscribe(supabase, token);
    if (req.method === 'POST') return json({ ok }, ok ? 200 : 404);
    const lang = ['tr', 'en', 'es'].includes(url.searchParams.get('l') || '') ? url.searchParams.get('l')! : 'en';
    return new Response(unsubscribePage(lang, ok), {
      status: ok ? 200 : 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const { data: authorized, error: authError } = await supabase.rpc('verify_push_cron_secret', {
    candidate: req.headers.get('x-cron-secret') || '',
  });
  if (authError || authorized !== true) return json({ error: 'Unauthorized' }, 401);
  if (!RESEND_API_KEY) return json({ error: 'RESEND_API_KEY is not set', sent: 0 }, 503);

  const since = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, name, email, app_language, created_at, email_reminders, email_unsub_token, email_lifecycle_sent')
    .eq('email_reminders', true)
    .gte('created_at', since)
    .limit(1000);
  if (error) return json({ error: 'Could not load profiles' }, 500);

  let sent = 0;
  let failed = 0;
  for (const profile of profiles || []) {
    if (sent >= MAX_PER_RUN) break;
    const stage = dueStage(profile);
    if (!stage) continue;
    const lang = ['tr', 'en', 'es'].includes(profile.app_language) ? profile.app_language : 'en';
    const unsubscribeUrl = `${FUNCTION_URL}?t=${profile.email_unsub_token}&l=${lang}`;
    const email = buildEmail(profile, stage, unsubscribeUrl);
    const ok = await sendEmail(profile.email, email, unsubscribeUrl).catch(() => false);
    if (!ok) { failed += 1; continue; }
    sent += 1;
    // Mark per stage so a retry never sends the same email twice.
    await supabase
      .from('profiles')
      .update({ email_lifecycle_sent: [...(profile.email_lifecycle_sent || []), stage] })
      .eq('id', profile.id);
  }

  return json({ sent, failed });
});
