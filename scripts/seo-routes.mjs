import { blogArticles } from '../src/data/blogArticles.js';
import { getArticlePath } from '../src/data/blogLocale.js';
import { reviewPages } from '../src/data/reviewPages.js';
import { internationalSeoPages } from '../src/data/internationalSeoPages.js';
import { alternativePages } from '../src/data/alternativePages.js';
import { turkishSeoPages } from '../src/data/turkishSeoPages.js';
import { EXERCISE_LIBRARY, LIBRARY_PATH } from '../src/data/exerciseLibrary.js';

// Last meaningful content change per Turkish page; new pages default to today.
const turkishPageLastmod = {
  'ucretsiz-fitness-uygulamasi': '2026-09-01', 'kalori-makro-takibi': '2026-09-02', 'antrenman-programi': '2026-09-01',
  'ilerleme-takibi': '2026-09-01', 'su-uyku-kilo-takibi': '2026-09-01', 'yoga-pilates-reformer': '2026-09-01',
  'excel-rapor-disari-aktarma': '2026-09-01', 'kas-gelisimi-programi': '2026-09-01', 'yag-yakimi-programi': '2026-09-01',
  'ucretsiz-beslenme-programi': '2026-09-01', 'protein-ihtiyaci-hesaplama': '2026-09-01', 'bmi-hesaplama': '2026-09-01',
  'alerjiye-gore-beslenme-programi': '2026-09-01', 'yoga-uygulamasi': '2026-09-01', 'pilates-programi': '2026-09-01',
  'reformer-pilates-programi': '2026-09-01', 'meditasyon-uygulamasi': '2026-09-01', 'evde-spor-programi': '2026-09-01',
  'evde-dambil-antrenman-programi': '2026-09-01', 'evde-kas-gelistirme-hareketleri': '2026-09-01', 'baslangic-pilates-programi': '2026-10-15',
};

// Pages whose title, description or copy changed in the 29 November 2026 audit.
const TURKISH_UPDATED_2026_11_29 = new Set(["28-gunluk-challenge", "30-gunluk-evde-spor-programi", "40-yas-ustu-evde-spor-programi", "baslangic-pilates-programi", "bazal-metabolizma-hesaplama", "direnc-bandi-antrenman-programi", "evde-dambil-antrenman-programi", "evde-kas-gelistirme-hareketleri", "fotografla-kalori-hesaplama", "gunluk-kalori-ihtiyaci-hesaplama", "kadinlar-icin-evde-spor-programi", "kalori-makro-takibi", "pilates-mi-yoga-mi", "ucretsiz-fitness-uygulamasi", "uyku-meditasyonu", "yoga-uygulamasi"]);

// Pages changed on 18 December 2026: exercise names in the sample week link to
// the /hareketler library; the two below also got new titles and FAQs.
const TURKISH_UPDATED_2026_12_18 = new Set(['evde-kas-gelistirme-hareketleri', 'baslangic-pilates-programi', 'evde-spor-programi', 'evde-dambil-antrenman-programi', 'direnc-bandi-antrenman-programi', '30-gunluk-evde-spor-programi', 'kadinlar-icin-evde-spor-programi', '40-yas-ustu-evde-spor-programi', '28-gunluk-challenge', 'pilates-programi']);

export const BASE_URL = 'https://fullbalance.app';

export const publicPages = [
  ...reviewPages.map((page) => [page.path, '2026-09-20']),
  ['/', '2026-12-11'],
  ['/press', '2026-11-08'],
  ...alternativePages.map((page) => [page.path, page.checkedAt]),
  ['/editorial-policy', '2026-08-10'],
  ['/fiyatlandirma', '2026-12-11'],
  ['/en/pricing', '2026-12-11'],
  ['/es/precios', '2026-12-11'],
  ['/iade-politikasi', '2026-11-29'],
  ['/en/refund-policy', '2026-11-29'],
  ['/es/politica-de-reembolso', '2026-11-29'],
  ['/kurucu-tolga-deveci', '2026-08-24'],
  ['/en/founder-tolga-deveci', '2026-08-24'],
  ['/es/fundador-tolga-deveci', '2026-08-24'],
  ['/blog', '2026-10-10'],
  ['/en/blog', '2026-10-10'],
  ['/es/blog', '2026-10-10'],
  ...Object.keys(turkishSeoPages).map((slug) => [`/${slug}`, TURKISH_UPDATED_2026_12_18.has(slug) ? '2026-12-18' : TURKISH_UPDATED_2026_11_29.has(slug) ? '2026-11-29' : (turkishPageLastmod[slug] || '2026-09-02')]),
  ...blogArticles.map((article) => [getArticlePath(article), article.updatedAt]),
  // Every international landing changed in the 29 November 2026 audit (titles, copy, Pro plan wording).
  ...internationalSeoPages.map((page) => [page.path, '2026-12-11']),
  // Public exercise library (scripts/generate-exercise-pages.mjs).
  [LIBRARY_PATH, '2026-12-18'],
  ...EXERCISE_LIBRARY.map((item) => [item.path, '2026-12-18']),
];
