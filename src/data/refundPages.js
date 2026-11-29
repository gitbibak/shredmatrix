// Refund policy for Full Balance Pro, in three languages. Public before Paddle's domain review,
// so it is not behind the billing flag. Rendered by src/components/RefundPolicy.jsx and
// statically by scripts/generate-static-seo.mjs.

export const refundAlternates = { tr: '/iade-politikasi', en: '/en/refund-policy', es: '/es/politica-de-reembolso' };
export const REFUND_UPDATED = '2026-11-29';
export const REFUND_WINDOW_DAYS = 14;
export const SUPPORT_EMAIL = 'info@fullbalance.app';

export const refundPages = [
  {
    lang: 'tr', locale: 'tr-TR', path: refundAlternates.tr, home: 'Ana sayfa',
    title: 'İade Politikası | Full Balance Pro',
    description: 'Full Balance Pro aboneliği için iade ve iptal koşulları: Paddle yetkili satıcıdır, ilk satın alımda 14 gün içinde iade, dönem sonuna kadar erişim.',
    heading: 'İade politikası',
    updatedLabel: 'Son güncelleme',
    sections: [
      ['Kim satıyor?', 'Full Balance Pro aboneliğinin satışı, ödemesi ve iadeleri, yetkili satıcı (merchant of record) olan Paddle.com tarafından yapılır. Faturan ve makbuzun Paddle tarafından gönderilir; kart bilgilerini Full Balance hiçbir zaman görmez.'],
      ['14 günlük iade hakkı', `Aylık veya yıllık Full Balance Pro aboneliğini ilk kez satın aldıysan, satın alma tarihinden itibaren ${REFUND_WINDOW_DAYS} gün içinde gerekçe göstermeden tam iade isteyebilirsin. Sonraki yenilemeler için iade, yürürlükteki tüketici mevzuatının gerektirdiği durumlarda yapılır.`],
      ['İade nasıl istenir?', `Paddle makbuz e-postandaki bağlantıdan veya ${SUPPORT_EMAIL} adresine hesabının e-postasıyla yazarak iade isteyebilirsin. İade Paddle tarafından, ödemede kullandığın yönteme yapılır; bankana göre yansıması birkaç gün sürebilir. İade edilen abonelikte Pro erişimi hemen sona erer.`],
      ['Nasıl iptal edilir?', 'Profil → Aboneliği yönet adımıyla Paddle müşteri portalını açıp aboneliğini iptal edebilirsin. Paddle makbuz e-postandaki bağlantı da aynı işi görür. İptal, bir sonraki yenilemeyi durdurur.'],
      ['İptalden sonra ne olur?', 'İptal ettiğinde Pro erişimin ödenmiş dönemin sonuna kadar devam eder; sonra hesabın ücretsiz plana döner. Verilerin silinmez ve çekirdek özellikler ücretsiz kalır.'],
      ['Kurucu üyeler', 'Pro lansmanından önce açılan hesaplar Pro özelliklerini ücretsiz kullanır; bu hesaplardan ödeme alınmaz.'],
      ['İletişim', `Sorular için: ${SUPPORT_EMAIL}`],
    ],
    links: { pricing: ['Fiyatlandırma', '/fiyatlandirma'], terms: ['Kullanım koşulları', '/terms'], privacy: ['Gizlilik politikası', '/privacy'] },
  },
  {
    lang: 'en', locale: 'en-US', path: refundAlternates.en, home: 'Home',
    title: 'Refund Policy | Full Balance Pro',
    description: 'Refund and cancellation terms for Full Balance Pro: Paddle is the merchant of record, 14-day refund on your first purchase, access until the period ends.',
    heading: 'Refund policy',
    updatedLabel: 'Last updated',
    sections: [
      ['Who sells Full Balance Pro?', 'Full Balance Pro subscriptions are sold, charged and refunded by Paddle.com, our merchant of record. Paddle sends your invoice and receipt; Full Balance never sees your card details.'],
      ['14-day refund', `If you bought a monthly or yearly Full Balance Pro subscription for the first time, you can ask for a full refund within ${REFUND_WINDOW_DAYS} days of the purchase, no questions asked. Refunds for later renewals are given where consumer law requires it.`],
      ['How to ask for a refund', `Use the link in your Paddle receipt email, or write to ${SUPPORT_EMAIL} from your account email. Paddle refunds the payment method you used; depending on your bank it can take a few days to appear. Pro access ends as soon as a subscription is refunded.`],
      ['How to cancel', 'Open Profile → Manage subscription to reach the Paddle customer portal and cancel there. The link in your Paddle receipt email works too. Cancelling stops the next renewal.'],
      ['What happens after cancelling', 'After you cancel, Pro stays active until the end of the period you paid for; then your account returns to the free plan. Your data is kept and core features stay free.'],
      ['Founding members', 'Accounts created before the Pro launch use Pro features for free and are never charged.'],
      ['Contact', `Questions: ${SUPPORT_EMAIL}`],
    ],
    links: { pricing: ['Pricing', '/en/pricing'], terms: ['Terms of service', '/terms'], privacy: ['Privacy policy', '/privacy'] },
  },
  {
    lang: 'es', locale: 'es-ES', path: refundAlternates.es, home: 'Inicio',
    title: 'Política de reembolso | Full Balance Pro',
    description: 'Condiciones de reembolso y cancelación de Full Balance Pro: Paddle es el vendedor oficial, reembolso en 14 días en tu primera compra, acceso hasta fin de periodo.',
    heading: 'Política de reembolso',
    updatedLabel: 'Última actualización',
    sections: [
      ['¿Quién vende Full Balance Pro?', 'Las suscripciones a Full Balance Pro las vende, cobra y reembolsa Paddle.com, nuestro vendedor oficial (merchant of record). Paddle te envía la factura y el recibo; Full Balance nunca ve los datos de tu tarjeta.'],
      ['Reembolso en 14 días', `Si compraste por primera vez una suscripción mensual o anual a Full Balance Pro, puedes pedir el reembolso completo en los ${REFUND_WINDOW_DAYS} días siguientes a la compra, sin dar explicaciones. Las renovaciones posteriores se reembolsan cuando lo exige la ley de consumo.`],
      ['Cómo pedir un reembolso', `Usa el enlace del recibo de Paddle o escribe a ${SUPPORT_EMAIL} desde el correo de tu cuenta. Paddle devuelve el importe al método de pago que usaste; según tu banco puede tardar unos días. El acceso a Pro termina en cuanto se reembolsa la suscripción.`],
      ['Cómo cancelar', 'Abre Perfil → Gestionar suscripción para ir al portal de cliente de Paddle y cancela allí. El enlace del recibo de Paddle también sirve. La cancelación detiene la próxima renovación.'],
      ['Qué pasa al cancelar', 'Tras cancelar, Pro sigue activo hasta el final del periodo pagado; después tu cuenta vuelve al plan gratis. Tus datos se conservan y las funciones básicas siguen gratis.'],
      ['Miembros fundadores', 'Las cuentas creadas antes del lanzamiento de Pro usan las funciones Pro gratis y nunca se les cobra.'],
      ['Contacto', `Preguntas: ${SUPPORT_EMAIL}`],
    ],
    links: { pricing: ['Precios', '/es/precios'], terms: ['Términos del servicio', '/terms'], privacy: ['Política de privacidad', '/privacy'] },
  },
];

export function getRefundPage(pathname) {
  return refundPages.find((page) => page.path === pathname) || refundPages[0];
}
