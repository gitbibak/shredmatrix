import { useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { getProfile, updateProfileStrict } from '../lib/dataService';
import { trackEvent } from '../lib/analytics';
import { emailReminderCopy } from '../i18n/emailReminderCopy';

// Profile switch for the opt-in reminder emails; hidden before the migration.
export default function EmailReminderToggle() {
  const { lang } = useTranslation();
  const c = emailReminderCopy[lang] || emailReminderCopy.en;
  const [enabled, setEnabled] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    getProfile().then((profile) => {
      if (active && profile && 'email_reminders' in profile) setEnabled(profile.email_reminders === true);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  if (enabled === null) return null;

  const toggle = async () => {
    if (busy) return;
    const next = !enabled;
    setBusy(true);
    setError(false);
    try {
      await updateProfileStrict({ email_reminders: next, email_reminders_at: new Date().toISOString() });
      setEnabled(next);
      trackEvent('email_reminder_choice', { language: lang, result: next ? 'on' : 'off' });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-300">
          <Mail size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">{c.toggle}</p>
          <p className="text-xs text-slate-400">{c.toggleDesc}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={c.toggle}
          disabled={busy}
          onClick={toggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${enabled ? 'bg-cyan-600' : 'bg-slate-700'}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${enabled ? 'left-6' : 'left-1'}`} />
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-amber-300">{c.error}</p>}
    </div>
  );
}
