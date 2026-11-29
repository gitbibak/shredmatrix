import { useEffect, useRef, useState } from 'react';
import { Check, Crown, LoaderCircle, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../i18n/LanguageContext';
import { PRO_PRICES, getProCopy, refundPaths } from '../i18n/proCopy';
import { isBillingEnabled, onCheckoutEvent, openProCheckout } from '../lib/billing';
import { getCurrentMember, waitForPro } from '../lib/entitlement';

/**
 * The one upgrade sheet. Renders nothing while billing is disabled, so no upgrade button or
 * Paddle script can appear before Paddle is configured.
 */
export default function UpgradeSheet({ open, onClose, language }) {
  const { lang: contextLang } = useTranslation();
  const lang = language || contextLang;
  const copy = getProCopy(lang);
  const [cycle, setCycle] = useState('yearly');
  const [state, setState] = useState('idle'); // idle | opening | error | signin | activating | activated
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setState('idle');
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = [...dialogRef.current.querySelectorAll('button, a[href], input')].filter((element) => !element.disabled);
        if (focusable.length === 0) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const stop = onCheckoutEvent((event) => {
      if (event?.name !== 'checkout.completed') return;
      setState('activating');
      waitForPro().then((active) => setState(active ? 'activated' : 'activating'));
    });
    return () => { document.removeEventListener('keydown', onKey); stop(); };
  }, [open]);

  if (!open || !isBillingEnabled()) return null;

  const buy = async () => {
    setState('opening');
    const member = await getCurrentMember();
    if (!member) { setState('signin'); return; }
    try {
      await openProCheckout(cycle, member, lang);
      setState('idle');
    } catch {
      setState('error');
    }
  };

  const price = cycle === 'yearly' ? `${PRO_PRICES.yearly}${copy.perYear}` : `${PRO_PRICES.monthly}${copy.perMonth}`;
  const status = { error: copy.error, signin: copy.signIn, activating: copy.activating, activated: copy.activated }[state];

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="upgrade-sheet-title" className="w-full max-w-md rounded-t-3xl border border-slate-700 bg-slate-950 p-5 text-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="upgrade-sheet-title" className="flex items-center gap-2 font-outfit text-xl font-extrabold"><Crown size={20} className="text-amber-300" aria-hidden="true" />{copy.title}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={copy.close} className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:text-white"><X size={18} aria-hidden="true" /></button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-300">{copy.intro}</p>
        <ul className="mt-3 space-y-2">
          {copy.benefits.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2 text-sm text-white"><Check size={16} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />{benefit}</li>
          ))}
        </ul>
        <div role="radiogroup" aria-label={copy.title} className="mt-5 grid grid-cols-2 gap-2">
          {['monthly', 'yearly'].map((option) => (
            <button key={option} type="button" role="radio" aria-checked={cycle === option} onClick={() => setCycle(option)} className={`min-h-14 rounded-2xl border px-3 py-2 text-left ${cycle === option ? 'border-amber-300 bg-amber-300/10' : 'border-slate-700 bg-slate-900'}`}>
              <span className="block text-xs font-bold text-slate-300">{copy[option]}</span>
              <span className="block font-outfit text-base font-extrabold">{PRO_PRICES[option]}<span className="text-xs font-semibold text-slate-400">{option === 'yearly' ? copy.perYear : copy.perMonth}</span></span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-5 text-slate-400">{copy.currencyNote}</p>
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-emerald-300"><span>{copy.cancelAnytime}</span><span>{copy.coreFree}</span></p>
        <button type="button" onClick={buy} disabled={state === 'opening' || state === 'activating'} aria-busy={state === 'opening'} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-300 px-4 font-outfit text-sm font-extrabold text-slate-950 hover:bg-amber-200 disabled:opacity-60">
          {state === 'opening' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <ShieldCheck size={16} aria-hidden="true" />}
          {state === 'opening' ? copy.opening : `${copy.cta} · ${price}`}
        </button>
        {status && <p role="status" className="mt-3 text-sm text-slate-200">{status}</p>}
        <p className="mt-3 text-[11px] leading-5 text-slate-500">{copy.paddleNote}</p>
        <p className="mt-1 flex gap-4 text-xs">
          <Link to={refundPaths[lang] || refundPaths.tr} onClick={onClose} className="text-slate-400 underline hover:text-white">{copy.refund}</Link>
          <Link to="/terms" onClick={onClose} className="text-slate-400 underline hover:text-white">{copy.terms}</Link>
        </p>
      </div>
    </div>
  );
}

/** Small inline upgrade button that opens the sheet; renders nothing while billing is off. */
export function UpgradeButton({ language, className = '' }) {
  const { lang: contextLang } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!isBillingEnabled()) return null;
  const copy = getProCopy(language || contextLang);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-300 px-4 text-xs font-extrabold text-slate-950 hover:bg-amber-200 ${className}`}>
        <Crown size={14} aria-hidden="true" />{copy.upgrade}
      </button>
      <UpgradeSheet open={open} onClose={() => setOpen(false)} language={language} />
    </>
  );
}
