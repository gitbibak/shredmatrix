import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, ShieldCheck } from 'lucide-react';
import { saveGuestAccount } from '../lib/dataService';
import { trackEvent } from '../lib/analytics';
import { isStrongPassword } from './PasswordRecoveryPrompt';

const COPY = {
  tr: {
    title: 'Planını kaybetme',
    body: 'Şu an misafir olarak kullanıyorsun. E-posta ve şifre ekle; planın, antrenmanların ve kayıtların her cihazda seninle olsun.',
    email: 'E-posta', password: 'Şifre (10+ karakter, büyük/küçük harf, rakam, sembol)', cta: 'Hesabımı kaydet', saving: 'Kaydediliyor…',
    done: 'Hesabın kaydedildi. Artık bu e-postayla her cihazdan girebilirsin.',
    errEmail: 'Geçerli bir e-posta yaz.', errPassword: 'Şifre en az 10 karakter olmalı; büyük ve küçük harf, rakam ve sembol içermeli.',
    errTaken: 'Bu e-postayla zaten bir hesap var.', login: 'O hesapla giriş yap', loginNote: 'Bu misafir plan bu cihazda kalmaz; kayıtlı hesabındaki planın açılır.', errGeneric: 'Kaydedilemedi. Lütfen tekrar dene.',
    note: 'Kredi kartı yok, ücret yok.',
  },
  en: {
    title: "Don't lose your plan",
    body: "You're using Full Balance as a guest. Add an email and password to keep your plan, workouts and logs on every device.",
    email: 'Email', password: 'Password (10+ characters, upper/lower case, number, symbol)', cta: 'Save my account', saving: 'Saving…',
    done: 'Your account is saved. You can now sign in with this email on any device.',
    errEmail: 'Enter a valid email.', errPassword: 'Use at least 10 characters with upper and lower case letters, a number and a symbol.',
    errTaken: 'An account already uses this email.', login: 'Sign in to that account', loginNote: 'This guest plan is not kept; your saved account opens instead.', errGeneric: "Couldn't save. Please try again.",
    note: 'No credit card, no cost.',
  },
  es: {
    title: 'No pierdas tu plan',
    body: 'Estás usando Full Balance como invitado. Añade un email y una contraseña para conservar tu plan, entrenamientos y registros en cualquier dispositivo.',
    email: 'Email', password: 'Contraseña (10+ caracteres, mayúscula/minúscula, número, símbolo)', cta: 'Guardar mi cuenta', saving: 'Guardando…',
    done: 'Tu cuenta está guardada. Ya puedes entrar con este email en cualquier dispositivo.',
    errEmail: 'Escribe un email válido.', errPassword: 'Usa al menos 10 caracteres con mayúsculas y minúsculas, un número y un símbolo.',
    errTaken: 'Ya existe una cuenta con este email.', login: 'Entrar en esa cuenta', loginNote: 'Este plan de invitado no se guarda; se abre tu cuenta guardada.', errGeneric: 'No se pudo guardar. Inténtalo de nuevo.',
    note: 'Sin tarjeta y sin coste.',
  },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SaveGuestCard({ lang = 'tr', name = '', surface = 'today', onSaved }) {
  const c = COPY[lang] || COPY.en;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  const [emailTaken, setEmailTaken] = useState(false);
  const navigate = useNavigate();

  const submit = async (event) => {
    event.preventDefault();
    if (state === 'saving') return;
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) { setError(c.errEmail); return; }
    if (!isStrongPassword(password)) { setError(c.errPassword); return; }
    setError('');
    setState('saving');
    try {
      const user = await saveGuestAccount({ email: cleanEmail, password, name: name.trim() || undefined });
      trackEvent('guest_saved', { language: lang, surface });
      setState('done');
      onSaved?.({ email: user?.email || cleanEmail, name: name.trim() });
    } catch (err) {
      const message = String(err?.message || '').toLowerCase();
      const taken = message.includes('already') || message.includes('registered') || message.includes('exists');
      trackEvent('guest_save_failed', { language: lang, reason: taken ? 'email_taken' : 'error' });
      setError(taken ? c.errTaken : c.errGeneric);
      setEmailTaken(taken);
      setState('idle');
    }
  };

  if (state === 'done') {
    return (
      <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
        <p className="flex items-start gap-2"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-300" />{c.done}</p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-orange-500/30 bg-slate-900 p-4 sm:p-5">
      <h2 className="font-outfit text-lg font-extrabold text-white">{c.title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-400">{c.body}</p>
      <form onSubmit={submit} className="mt-3 space-y-2.5" noValidate>
        <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3">
          <Mail size={16} className="shrink-0 text-slate-500" />
          <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder={c.email} aria-label={c.email} className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500" />
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3">
          <Lock size={16} className="shrink-0 text-slate-500" />
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder={c.password} aria-label={c.password} className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500" />
        </label>
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
        {emailTaken && (
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-400">
            <button type="button" onClick={() => navigate('/auth?mode=login')} className="font-semibold text-orange-400 underline underline-offset-2">{c.login}</button>
            <p className="mt-1">{c.loginNote}</p>
          </div>
        )}
        <button type="submit" disabled={state === 'saving'}
          className="min-h-12 w-full rounded-xl bg-orange-500 font-outfit text-sm font-extrabold text-white hover:bg-orange-400 disabled:opacity-60">
          {state === 'saving' ? c.saving : c.cta}
        </button>
        <p className="text-center text-[11px] text-slate-500">{c.note}</p>
      </form>
    </section>
  );
}
