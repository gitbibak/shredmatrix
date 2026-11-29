import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LoaderCircle, ShieldCheck } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { getProCopy } from '../i18n/proCopy';
import { isBillingEnabled, loadPaddle, onCheckoutEvent } from '../lib/billing';
import { waitForPro } from '../lib/entitlement';

// Paddle's default payment link (set to https://fullbalance.app/pay in Paddle). Paddle appends
// ?_ptxn=<transaction id>; once Paddle.js is initialized on this page it opens that transaction's
// checkout by itself (renewal payment updates, links sent from the Paddle dashboard).
export default function PayPage() {
  const { lang } = useTranslation();
  const copy = getProCopy(lang);
  const { search } = useLocation();
  const hasTransaction = /^txn_[A-Za-z0-9]+$/.test(new URLSearchParams(search).get('_ptxn') || '');
  const [state, setState] = useState(isBillingEnabled() && hasTransaction ? 'opening' : 'unavailable');

  useEffect(() => {
    if (!isBillingEnabled() || !hasTransaction) return undefined;
    const stop = onCheckoutEvent((event) => {
      if (event?.name === 'checkout.loaded') setState('open');
      if (event?.name === 'checkout.completed') {
        setState('activating');
        waitForPro().then((active) => setState(active ? 'activated' : 'activating'));
      }
    });
    loadPaddle().catch(() => setState('error'));
    return stop;
  }, [hasTransaction]);

  const message = { opening: copy.payOpening, open: copy.payOpening, unavailable: copy.payUnavailable, error: copy.error, activating: copy.activating, activated: copy.activated }[state];
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
      <div className="w-full max-w-sm text-center">
        <ShieldCheck size={28} className="mx-auto text-emerald-400" aria-hidden="true" />
        <h1 className="mt-3 font-outfit text-2xl font-extrabold">{copy.payTitle}</h1>
        <p role="status" className="mt-3 flex items-center justify-center gap-2 text-sm text-slate-300">
          {state === 'opening' && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}{message}
        </p>
        <Link to="/" className="mt-6 inline-flex min-h-11 items-center text-sm text-emerald-300 hover:text-emerald-200">{copy.payHome}</Link>
      </div>
    </main>
  );
}
