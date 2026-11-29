// Optional "buy me a protein shake" support. Turned off on 2026-11-29: Paddle
// does not accept domains that take donations, and Full Balance Pro is the paid
// option now. Every support card, link and founder-note button stays hidden while
// SUPPORT_URL is empty. Do not re-enable without checking Paddle's policy first.
export const SUPPORT_URL = '';

export function isSupportEnabled(url = SUPPORT_URL) {
  return /^https:\/\/[^\s]+$/.test(url);
}

export const supportCopy = {
  tr: {
    title: 'Full Balance\'a destek ol',
    short: 'Full Balance ücretsiz ve reklamsız. Beğendiysen bir protein shake ısmarlayarak gelişimine destek olabilirsin 🥤',
    afterWorkout: 'Antrenmanı bitirdin! Full Balance ücretsiz kalsın diye bir protein shake ısmarlar mısın? 🥤',
    afterReview: 'Güzel sözlerin için çok teşekkürler 🙏 Full Balance\'ın ücretsiz kalmasına katkı vermek istersen bir protein shake ısmarlayabilirsin.',
    cta: 'Bir protein shake ısmarla',
    why: 'Neden destek?',
    footer: 'Destek ol 🥤',
    howFreeTitle: 'Nasıl ücretsiz kalıyor?',
    howFree: 'Verilerin satılmaz ve reklam amacıyla paylaşılmaz. Full Balance, isteyen kullanıcıların küçük destekleriyle ayakta kalıyor.',
    howFreeLink: 'Destek ol 🥤',
    long: [
      'Merhaba, ben Tolga 👋',
      'Full Balance\'ı, herkesin kişisel antrenman ve beslenme planına ücretsiz ulaşabilmesi için geliştiriyorum. Çekirdek plan ücretsiz, reklam yok; Pro isteğe bağlı.',
      'Uygulamanın sunucuları, yapay zekâ araçları ve sürekli geliştirilmesi bir maliyet ve emek gerektiriyor. Verdiğin destek; Full Balance\'ın ayakta kalmasına, yeni özelliklerin eklenmesine, bu işe zaman ayırıp hayatımı sürdürebilmeme ve yeni projeler geliştirebilmeme yardımcı oluyor.',
      'Destek olmak tamamen isteğe bağlı; çekirdek plan herkes için ücretsiz kalacak. Bir protein shake ısmarlarsan çok mutlu olurum 🥤 Kullandığın ve paylaştığın için de ayrıca teşekkür ederim.',
    ],
  },
  en: {
    title: 'Support Full Balance',
    short: 'Full Balance is free and ad-free. If it helps you, you can support its development with a protein shake 🥤',
    afterWorkout: 'Workout done! Want to keep Full Balance free by buying me a protein shake? 🥤',
    afterReview: 'Thank you so much for the kind words 🙏 If you\'d like to help keep Full Balance free, you can buy me a protein shake.',
    cta: 'Buy me a protein shake',
    why: 'Why support?',
    footer: 'Support 🥤',
    howFreeTitle: 'How does it stay free?',
    howFree: 'Your data is never sold or shared for advertising. Full Balance is kept running by small, optional support from people who use it.',
    howFreeLink: 'Support 🥤',
    long: [
      'Hi, I\'m Tolga 👋',
      'I build Full Balance so anyone can get a personal training and nutrition plan for free. The core plan is free, there are no ads, and Pro is optional.',
      'Servers, AI tools and ongoing development take time and money. Your support keeps Full Balance running, funds new features, and helps me keep doing this work, make a living and build new projects.',
      'Supporting is completely optional; the core plan stays free for everyone. If you\'d like to buy me a protein shake, I\'d be really grateful 🥤 And thank you for using and sharing the app.',
    ],
  },
  es: {
    title: 'Apoya a Full Balance',
    short: 'Full Balance es gratis y sin anuncios. Si te ayuda, puedes apoyar su desarrollo invitándome a un batido de proteínas 🥤',
    afterWorkout: '¡Entreno terminado! ¿Me invitas a un batido de proteínas para que Full Balance siga siendo gratis? 🥤',
    afterReview: 'Muchas gracias por tus palabras 🙏 Si quieres ayudar a que Full Balance siga siendo gratis, puedes invitarme a un batido de proteínas.',
    cta: 'Invítame a un batido de proteínas',
    why: '¿Por qué apoyar?',
    footer: 'Apoyar 🥤',
    howFreeTitle: '¿Cómo sigue siendo gratis?',
    howFree: 'Tus datos no se venden ni se comparten con fines publicitarios. Full Balance se mantiene gracias al apoyo voluntario de quienes la usan.',
    howFreeLink: 'Apoyar 🥤',
    long: [
      'Hola, soy Tolga 👋',
      'Desarrollo Full Balance para que cualquiera pueda tener un plan personal de entrenamiento y nutrición gratis. El plan básico es gratis, no hay anuncios y Pro es opcional.',
      'Los servidores, las herramientas de IA y el desarrollo continuo requieren tiempo y dinero. Tu apoyo mantiene Full Balance en marcha, financia nuevas funciones y me ayuda a seguir dedicándome a esto, ganarme la vida y crear nuevos proyectos.',
      'Apoyar es totalmente opcional; el plan básico seguirá siendo gratuito para todos. Si quieres invitarme a un batido de proteínas, te lo agradeceré mucho 🥤 Y gracias por usar y compartir la app.',
    ],
  },
};

export function supportText(lang) {
  return supportCopy[lang] || supportCopy.en;
}
