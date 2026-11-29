import { useEffect, useState } from 'react';
import { Check, Mail } from 'lucide-react';
import { getProfile, updateProfileStrict } from '../lib/dataService';
import { trackEvent } from '../lib/analytics';
import { emailReminderCopy } from '../i18n/emailReminderCopy';

// One-time, opt-in question shown to new members in their first week. Nothing
// is sent unless they say yes. Hidden until the profile is loaded and the
// email_reminders column exists, so it stays invisible before the migration.
const FIRST_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export default function EmailReminderCard({ userId, lang = 'tr' }) {
  const c = emailReminderCopy[lang] || emailReminderCopy.en;
  const [state, setState] = useState('hidden');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    if (!userId) return undefined;
    getProfile().then((profile) => {
      if (!active || !profile || !('email_reminders' in profile)) return;
      const age = Date.now() - new Date(profile.created_at).getTime();
      if (profile.email_reminders === null && age >= 0 && age < FIRST_WEEK_MS) {
        setState('ask');
        trackEvent('email_reminder_prompt_view', { language: lang });
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [userId, lang]);

  const answer = async (value) => {
    if (state === 'saving') return;
    setState('saving');
    setError(false);
    try {
      await updateProfileStrict({ email_reminders: value, email_reminders_at: new Date().toISOString() });
      trackEvent('email_reminder_choice', { language: lang, result: value ? 'on' : 'off' });
      setState(value ? 'on' : 'hidden');
    } catch {
      setError(true);
      setState('ask');
    }
  };

  if (state === 'hidden') return null;
  if (state === 'on') {
    return (
      <section role="status" className="flex items-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-sm font-semibold text-emerald-200">
        <Check size={16} aria-hidden="true" /> {c.on}
      </section>
    );
  }

  return (
    <section aria-labelledby="email-reminder-title" className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <Mail size={18} className="mt-0.5 shrink-0 text-cyan-300" aria-hidden="true" />
        <div className="min-w-0">
          <h3 id="email-reminder-title" className="font-outfit text-sm font-bold text-white">{c.title}</h3>
          <p className="mt-0.5 text-xs leading-5 text-slate-400">{c.desc}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={state === 'saving'} onClick={() => answer(true)} className="min-h-10 rounded-lg bg-cyan-600 px-4 text-xs font-bold text-white disabled:opacity-50">
          {c.yes}
        </button>
        <button type="button" disabled={state === 'saving'} onClick={() => answer(false)} className="min-h-10 px-3 text-xs font-semibold text-slate-400 disabled:opacity-50">
          {c.no}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-amber-300">{c.error}</p>}
    </section>
  );
}
