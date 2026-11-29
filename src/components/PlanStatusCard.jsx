import { useState } from 'react';
import { Crown, ExternalLink, LoaderCircle } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { getProCopy } from '../i18n/proCopy';
import { describePlan, useEntitlement } from '../lib/entitlement';
import { openPortal } from '../lib/billingPortal';
import { UpgradeButton } from './UpgradeSheet';

const LOCALES = { tr: 'tr-TR', en: 'en-US', es: 'es-ES' };

/** Profile: Free / Pro (renews or ends on date) / Founding member, plus Manage subscription. */
export default function PlanStatusCard() {
  const { lang } = useTranslation();
  const entitlement = useEntitlement();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!entitlement.enabled || !entitlement.ready) return null;
  const copy = getProCopy(lang);
  const plan = describePlan(entitlement);
  const formatDate = (value) => (value ? new Date(value).toLocaleDateString(LOCALES[lang] || 'tr-TR') : '');
  const title = plan.kind === 'founder' ? copy.planFounder : plan.kind === 'free' ? copy.planFree : copy.planPro;
  const detail = {
    founder: copy.founderNote,
    renews: plan.date ? copy.renews(formatDate(plan.date)) : '',
    ending: plan.date ? copy.ends(formatDate(plan.date)) : '',
    past_due: copy.pastDue,
    paused: copy.paused,
    free: '',
  }[plan.kind];
  const manage = async () => {
    setBusy(true); setError(null);
    const result = await openPortal().catch(() => ({ ok: false, reason: 'failed' }));
    if (!result.ok) setError(result.reason === 'email_mismatch' ? copy.portalMismatch : copy.portalError);
    setBusy(false);
  };

  return (
    <section aria-labelledby="plan-status-title" className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-300/10 text-amber-300"><Crown size={16} aria-hidden="true" /></div>
        <div className="min-w-0 flex-1">
          <p id="plan-status-title" className="text-[10px] uppercase tracking-wider text-slate-500">{copy.planTitle}</p>
          <p className="text-sm font-bold text-white">{title}</p>
          {detail && <p className="mt-0.5 text-xs text-slate-400">{detail}</p>}
        </div>
      </div>
      {plan.kind === 'free' && <UpgradeButton className="mt-3 w-full" />}
      {entitlement.hasSubscription && ['active', 'trialing', 'past_due', 'paused'].includes(entitlement.status) && (
        <button type="button" onClick={manage} disabled={busy} aria-busy={busy} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60">
          {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <ExternalLink size={14} aria-hidden="true" />}{copy.manage}
          <span className="sr-only"> ({copy.newTab})</span>
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-red-300">{error}</p>}
    </section>
  );
}
