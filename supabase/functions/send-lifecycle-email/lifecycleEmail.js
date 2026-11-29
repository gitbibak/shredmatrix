// Pure helpers for the opt-in day-2 / day-7 reminder emails. Kept free of Deno
// and network code so the selection and the copy are unit tested from src/.

const DAY_MS = 24 * 60 * 60 * 1000;
const SITE = 'https://fullbalance.app';

// Each stage is sent once, inside a two-day window so a missed cron run
// still delivers it, and never for an account older than the window.
export const STAGES = [
  { key: 'd2', fromDay: 2, toDay: 4 },
  { key: 'd7', fromDay: 7, toDay: 9 },
];

export function dueStage(profile, now = Date.now()) {
  if (!profile || profile.email_reminders !== true || !profile.email) return null;
  const created = new Date(profile.created_at).getTime();
  if (!Number.isFinite(created)) return null;
  const age = (now - created) / DAY_MS;
  const sent = Array.isArray(profile.email_lifecycle_sent) ? profile.email_lifecycle_sent : [];
  return STAGES.find((stage) => age >= stage.fromDay && age < stage.toDay && !sent.includes(stage.key))?.key || null;
}

const COPY = {
  tr: {
    d2: {
      subject: 'İlk antrenmanın 10 dakika',
      preheader: 'Planın hazır, ilk adım kısa.',
      body: [
        'Merhaba {name},',
        'Full Balance planın hazır. İlk antrenmanın bilerek kısa tutuldu: 3 hareket, ikişer set, yaklaşık 10 dakika. Her hareketin videosu ve dinlenme sayacı uygulamada.',
        'Bugün sadece bunu yapman yeterli.',
      ],
      cta: 'İlk antrenmanı başlat',
    },
    d7: {
      subject: 'Bir haftan doldu: planın seni bekliyor',
      preheader: 'Kaldığın yerden devam et.',
      body: [
        'Merhaba {name},',
        'Full Balance\'a katılalı bir hafta oldu. Planın, kalori ve makro hedeflerin ve 7 günlük yemek planın hesabında duruyor.',
        'Bu hafta tek bir antrenman bile fark eder. Uygulama sıradaki antrenmanını hazır tutuyor.',
      ],
      cta: 'Sıradaki antrenmanı aç',
    },
    signoff: 'Tolga · Full Balance',
    why: 'Bu e-postayı Full Balance\'ta e-posta hatırlatmalarını açtığın için alıyorsun.',
    unsubscribe: 'Hatırlatmaları kapat',
  },
  en: {
    d2: {
      subject: 'Your first workout takes 10 minutes',
      preheader: 'Your plan is ready and the first step is short.',
      body: [
        'Hi {name},',
        'Your Full Balance plan is ready. The first workout is short on purpose: 3 moves, two sets each, about 10 minutes. Every move has a video and a rest timer in the app.',
        'That is all you need to do today.',
      ],
      cta: 'Start your first workout',
    },
    d7: {
      subject: 'One week in: your plan is waiting',
      preheader: 'Pick up where you left off.',
      body: [
        'Hi {name},',
        'It has been a week since you joined Full Balance. Your plan, calorie and macro targets and 7-day meal plan are still in your account.',
        'One workout this week makes a difference. The app keeps your next one ready.',
      ],
      cta: 'Open your next workout',
    },
    signoff: 'Tolga · Full Balance',
    why: 'You are receiving this because you turned on email reminders in Full Balance.',
    unsubscribe: 'Turn off reminders',
  },
  es: {
    d2: {
      subject: 'Tu primer entreno dura 10 minutos',
      preheader: 'Tu plan está listo y el primer paso es corto.',
      body: [
        'Hola, {name}:',
        'Tu plan de Full Balance está listo. El primer entreno es corto a propósito: 3 ejercicios, dos series cada uno, unos 10 minutos. Cada ejercicio tiene vídeo y temporizador de descanso en la app.',
        'Hoy solo necesitas hacer eso.',
      ],
      cta: 'Empezar mi primer entreno',
    },
    d7: {
      subject: 'Una semana: tu plan te espera',
      preheader: 'Sigue donde lo dejaste.',
      body: [
        'Hola, {name}:',
        'Ha pasado una semana desde que te uniste a Full Balance. Tu plan, tus objetivos de calorías y macros y tu plan de comidas de 7 días siguen en tu cuenta.',
        'Un solo entreno esta semana ya marca la diferencia. La app tiene el siguiente preparado.',
      ],
      cta: 'Abrir mi siguiente entreno',
    },
    signoff: 'Tolga · Full Balance',
    why: 'Recibes este correo porque activaste los recordatorios por correo en Full Balance.',
    unsubscribe: 'Desactivar recordatorios',
  },
};

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function firstName(name, lang) {
  const first = String(name || '').trim().split(/\s+/)[0].slice(0, 40);
  if (first) return first;
  return { tr: 'dostum', en: 'there', es: 'amigo' }[lang];
}

export function buildEmail(profile, stage, unsubscribeUrl) {
  const lang = ['tr', 'en', 'es'].includes(profile.app_language) ? profile.app_language : 'en';
  const copy = COPY[lang];
  const stageCopy = copy[stage];
  if (!stageCopy) throw new Error(`unknown stage ${stage}`);
  const name = firstName(profile.name, lang);
  const lines = stageCopy.body.map((line) => line.replace('{name}', name));
  const link = `${SITE}/dashboard?utm_source=email&utm_medium=lifecycle&utm_campaign=${stage}`;

  const text = [
    ...lines,
    '',
    `${stageCopy.cta}: ${link}`,
    '',
    copy.signoff,
    '',
    `${copy.why} ${copy.unsubscribe}: ${unsubscribeUrl}`,
  ].join('\n');

  const html = `<!doctype html><html lang="${lang}"><body style="margin:0;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0f172a">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(stageCopy.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;padding:28px">
<tr><td style="font-size:15px;line-height:1.6">
${lines.map((line) => `<p style="margin:0 0 14px">${escapeHtml(line)}</p>`).join('')}
<p style="margin:22px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#f97316;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${escapeHtml(stageCopy.cta)}</a></p>
<p style="margin:0;color:#475569">${escapeHtml(copy.signoff)}</p>
</td></tr></table>
<p style="max-width:520px;margin:14px auto 0;font-size:12px;line-height:1.5;color:#64748b">${escapeHtml(copy.why)} <a href="${escapeHtml(unsubscribeUrl)}" style="color:#64748b">${escapeHtml(copy.unsubscribe)}</a></p>
</td></tr></table></body></html>`;

  return { subject: stageCopy.subject, text, html, lang };
}

export const UNSUBSCRIBE_PAGE = {
  tr: { title: 'Hatırlatmalar kapatıldı', body: 'Artık Full Balance hatırlatma e-postası almayacaksın. İstediğin zaman uygulamada Profil bölümünden tekrar açabilirsin.', back: 'Full Balance\'a dön' },
  en: { title: 'Reminders turned off', body: 'You will not receive Full Balance reminder emails anymore. You can turn them back on any time from your Profile in the app.', back: 'Back to Full Balance' },
  es: { title: 'Recordatorios desactivados', body: 'Ya no recibirás correos de recordatorio de Full Balance. Puedes volver a activarlos cuando quieras desde tu Perfil en la app.', back: 'Volver a Full Balance' },
};

export function unsubscribePage(lang, ok) {
  const copy = UNSUBSCRIBE_PAGE[lang] || UNSUBSCRIBE_PAGE.en;
  const title = ok ? copy.title : 'Full Balance';
  const body = ok ? copy.body : { tr: 'Bu bağlantı geçersiz ya da süresi dolmuş.', en: 'This link is invalid or has expired.', es: 'Este enlace no es válido o ha caducado.' }[lang] || 'This link is invalid or has expired.';
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#07081a;color:#e2e8f0;font:16px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif"><main style="max-width:480px;margin:0 auto;padding:64px 20px">
<h1 style="color:#fff;font-size:24px">${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p><p><a href="${SITE}" style="color:#38bdf8">${escapeHtml(copy.back)}</a></p></main></body></html>`;
}
