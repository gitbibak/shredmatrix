import { coachMarketing } from '../src/data/coachMarketing.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blogArticles } from '../src/data/blogArticles.js';
import { brandedTitle, getArticleLanguage, getArticlePath, getBlogPath, getBlogCopy } from '../src/data/blogLocale.js';
import { getLandingBlogArticles } from '../src/data/blogRelated.js';
import { reviewPages } from '../src/data/reviewPages.js';
import { loadPublishedReviews } from './published-reviews.mjs';
import { PRO_PRICE_USD, pricingAlternates, pricingPages } from '../src/data/pricingPages.js';
import { REFUND_UPDATED, refundAlternates, refundPages } from '../src/data/refundPages.js';
import { storePrices } from '../src/data/storePrices.js';
import { alternativePages } from '../src/data/alternativePages.js';
import { BASE_URL } from './seo-routes.mjs';
import { seoLandingPages } from './seo-static-pages.mjs';
import { SEO_LAST_REVIEWED, formatReviewedDate, internationalSeoPages, getAlternatesForTurkishPath, getInternationalRelatedPages } from '../src/data/internationalSeoPages.js';

import { formatSampleExercise, getFourWeekPlan, getSampleWeek } from '../src/data/sampleWeekMap.js';
import { findLibraryItem } from '../src/data/exerciseLibrary.js';

// Blog photos have WebP variants (scripts/optimize-images.mjs); the JPG stays as fallback.
function blogPicture(article) {
  const img = `<img src="${escapeHtml(article.image)}" alt="${escapeHtml(article.imageAlt)}" width="1600" height="900">`;
  if (!/^\/images\/.+\.jpe?g$/i.test(article.image || '')) return img;
  const base = article.image.replace(/\.jpe?g$/i, '');
  return `<picture><source type="image/webp" srcset="${escapeHtml(base)}-960.webp 960w, ${escapeHtml(base)}.webp 1600w" sizes="(min-width: 960px) 960px, 100vw">${img}</picture>`;
}

// Turkish pages link each exercise that has a page in the /hareketler library.
function sampleExerciseHtml(exercise, copy, lang) {
  const text = formatSampleExercise(exercise, copy);
  const item = lang === 'tr' ? findLibraryItem(exercise.name) : null;
  if (!item || !text.startsWith(exercise.name)) return escapeHtml(text);
  return `<a href="${item.path}">${escapeHtml(exercise.name)}</a>${escapeHtml(text.slice(exercise.name.length))}`;
}

function sampleWeekHtml(path, lang) {
  const sample = getSampleWeek(path, lang);
  if (!sample) return '';
  const { days, copy } = sample;
  const rows = days.map((day) => `<tr><th scope="row">${escapeHtml(day.day)}</th><td>${escapeHtml(day.rest ? copy.restDay : day.focus)}</td><td>${day.rest ? '' : `<ul>${day.exercises.map((exercise) => `<li>${sampleExerciseHtml(exercise, copy, lang)}</li>`).join('')}</ul>`}</td></tr>`).join('');
  const fourWeek = getFourWeekPlan(path, lang);
  const fourWeekHtml = fourWeek
    ? `<h3>${escapeHtml(fourWeek.title)}</h3><p>${escapeHtml(fourWeek.intro)}</p><table><thead><tr>${fourWeek.columns.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join('')}</tr></thead><tbody>${fourWeek.rows.map((row) => `<tr><th scope="row">${escapeHtml(row[0])}</th>${row.slice(1).map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : '';
  return `<section><h2>${escapeHtml(copy.title)}</h2><p>${escapeHtml(copy.intro)}</p><table><thead><tr><th scope="col">${escapeHtml(copy.day)}</th><th scope="col">${escapeHtml(copy.focus)}</th><th scope="col">${escapeHtml(copy.exercises)}</th></tr></thead><tbody>${rows}</tbody></table><p>${escapeHtml(copy.progression)}</p>${fourWeekHtml}</section>`;
}

const REVIEW_LABEL = { tr: 'Son güncelleme', en: 'Last reviewed', es: 'Última revisión' };
const SHORT_ANSWER_LABEL = { tr: 'Kısa cevap', en: 'Short answer', es: 'Respuesta breve' };
const OG_LOCALES = { tr: 'tr_TR', en: 'en_US', es: 'es_ES' };
const OG_IMAGE_ALT = {
  tr: 'Full Balance: tamamen ücretsiz kişisel antrenman ve beslenme uygulaması',
  en: 'Full Balance: a completely free personal workout and nutrition app',
  es: 'Full Balance: app gratuita de entrenamiento y nutrición personal',
};

function leadAnswerBlock(faqs, lang) {
  const first = Array.isArray(faqs) ? faqs[0] : null;
  if (!first) return '';
  return `<section><p>${escapeHtml(SHORT_ANSWER_LABEL[lang] || SHORT_ANSWER_LABEL.en)}</p><h2>${escapeHtml(first[0])}</h2><p>${escapeHtml(first[1])}</p><p>${escapeHtml(REVIEW_LABEL[lang] || REVIEW_LABEL.en)}: <time datetime="${SEO_LAST_REVIEWED}">${escapeHtml(formatReviewedDate(lang))}</time></p></section>`;
}

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const distDir = join(rootDir, 'dist');
const template = (await readFile(join(distDir, 'index.html'), 'utf8')).replace('<footer data-coach-placeholder></footer>', coachMarketingHtml('tr'));
await writeFile(join(distDir, 'index.html'), template);

// Studio credit: Full Balance is built by Deveci Labs.
const DEVECI_LABS = { '@type': 'Organization', name: 'Deveci Labs', url: 'https://devecilabs.com' };

function studioLinkHtml(lang) {
  return lang === 'tr'
    ? '<a href="https://devecilabs.com/tr/">Deveci Labs ürünü</a>'
    : '<a href="https://devecilabs.com">Made by Deveci Labs</a>';
}

function coachMarketingHtml(lang) {
  const c = coachMarketing[lang];
  return '<footer id="for-trainers"><a href="/coach">'+escapeHtml(c.nav)+'</a> · '+studioLinkHtml(lang)+'</footer>';
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeJson(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

function replaceMeta(html, attribute, key, content) {
  const pattern = new RegExp(`(<meta[^>]+${attribute}="${key}"[^>]+content=")[^"]*("[^>]*>)`, 'i');
  return pattern.test(html)
    ? html.replace(pattern, `$1${escapeHtml(content)}$2`)
    : html.replace('</head>', `    <meta ${attribute}="${key}" content="${escapeHtml(content)}" />\n  </head>`);
}

function buildDocument({ title, description, canonical, image, type = 'website', schema, body, lang = 'tr', alternates = null, ogAlternates = null }) {
  let html = template
    .replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeHtml(canonical)}" />`)
    .replace(/\s*<link rel="alternate"[^>]*>/gi, '')
    .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/i, '')
    // Static pages already contain a complete localized body. Remove every
    // template fallback so crawlers do not see Turkish copy on EN/ES pages.
    .replace(/<noscript>[\s\S]*?<\/noscript>/gi, '')
    // The static block sits beside #root, not inside it, so React's first
    // commit cannot wipe it; the app removes it once the real page has mounted.
    .replace(/<div id="seo-static"[\s\S]*?<\/div>\s*<div id="root"><\/div>/, '<div id="root"></div>')
    .replace('<div id="root"></div>', `<div id="seo-static">${body}</div><div id="root"></div>`);

  html = html.replace(/<html lang="[^"]*">/i, `<html lang="${escapeHtml(lang)}">`);
  if (alternates) {
    const alternateTags = Object.entries(alternates)
      .map(([alternateLang, path]) => `<link rel="alternate" hreflang="${escapeHtml(alternateLang)}" href="${BASE_URL}${escapeHtml(path)}" />`)
      .concat(`<link rel="alternate" hreflang="x-default" href="${BASE_URL}${escapeHtml(alternates.en || alternates.tr || Object.values(alternates)[0])}" />`)
      .join('\n    ');
    html = html.replace('</head>', `    ${alternateTags}\n  </head>`);
  }

  html = replaceMeta(html, 'name', 'description', description);
  html = replaceMeta(html, 'name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1');
  html = replaceMeta(html, 'property', 'og:type', type);
  html = replaceMeta(html, 'property', 'og:title', title);
  html = replaceMeta(html, 'property', 'og:description', description);
  html = replaceMeta(html, 'property', 'og:url', canonical);
  html = replaceMeta(html, 'property', 'og:image', image);
  html = replaceMeta(html, 'property', 'og:image:secure_url', image);
  html = replaceMeta(html, 'property', 'og:image:type', /\.png(\?|$)/i.test(image) ? 'image/png' : 'image/jpeg');
  // The template is the Turkish home page: do not leak its image alt or keywords into other languages.
  html = replaceMeta(html, 'property', 'og:image:alt', OG_IMAGE_ALT[lang] || OG_IMAGE_ALT.en);
  html = replaceMeta(html, 'name', 'twitter:image:alt', OG_IMAGE_ALT[lang] || OG_IMAGE_ALT.en);
  if (lang !== 'tr') html = html.replace(/\s*<meta name="keywords"[^>]*>/i, '');
  html = html.replace(/\s*<meta property="og:locale(?::alternate)?"[^>]*>/gi, '');
  const ogLocale = OG_LOCALES[lang] || OG_LOCALES.en;
  const ogLocaleTags = [
    `<meta property="og:locale" content="${ogLocale}" />`,
    ...Object.entries(OG_LOCALES)
      .filter(([alternateLang]) => alternateLang !== lang && (!ogAlternates || ogAlternates[alternateLang]))
      .map(([, locale]) => `<meta property="og:locale:alternate" content="${locale}" />`),
  ].join('\n    ');
  html = html.replace('</head>', `    ${ogLocaleTags}\n  </head>`);
  html = replaceMeta(html, 'name', 'twitter:card', 'summary_large_image');
  html = replaceMeta(html, 'name', 'twitter:title', title);
  html = replaceMeta(html, 'name', 'twitter:description', description);
  html = replaceMeta(html, 'name', 'twitter:image', image);

  const staticStyles = `<style id="static-seo-styles">
    .static-seo{max-width:960px;margin:0 auto;padding:40px 20px 72px;color:#e2e8f0;background:#020617;font-family:Inter,system-ui,sans-serif;line-height:1.75}.static-seo h1{font-size:clamp(2rem,6vw,4rem);line-height:1.08;color:#fff}.static-seo h2{margin-top:2rem;font-size:1.5rem;line-height:1.3;color:#fff}.static-seo p{margin-top:1rem}.static-seo a{color:#34d399}.static-seo img{display:block;width:100%;height:auto;margin:2rem 0}.static-seo nav,.static-seo footer{margin-top:2rem;padding-top:1.25rem;border-top:1px solid #1e293b}.static-seo ul{padding-left:1.25rem}
  </style>`;
  return html.replace('</head>', `    ${staticStyles}\n    <script type="application/ld+json" data-static-seo="true">${safeJson(schema)}</script>\n  </head>`);
}

const BLOG_STATIC_COPY = {
  tr: { indexTitle: 'Sağlıklı yaşamı karmaşıklaştırmadan anlayın', indexDescription: 'Antrenman, beslenme, uyku, mobilite ve longevity hakkında uygulanabilir, kaynaklı ve ücretsiz Full Balance rehberleri.', indexMetaTitle: 'Sağlıklı Yaşam ve Longevity Rehberleri | Full Balance', indexName: 'Full Balance Rehber', all: 'Tüm rehberler', related: 'İlgili rehberler', tools: 'İlgili araçlar ve programlar', published: 'Yayın', updated: 'Güncelleme', author: 'Full Balance Editör Ekibi', disclaimer: 'Bu içerik genel bilgilendirme amaçlıdır; tıbbi tanı veya tedavi önerisi değildir.', editorial: 'Yayın ilkelerimizi incele', sources: 'Kaynaklar', start: "Full Balance'a ücretsiz başla" },
  en: { indexTitle: 'Practical guides to healthier living', indexDescription: 'Evidence-informed Full Balance guides to fitness, nutrition, sleep, mobility and healthy aging.', indexMetaTitle: 'Fitness and Healthy Living Guides | Full Balance', indexName: 'Full Balance Guides', all: 'All guides', related: 'Related guides', tools: 'Related tools and plans', published: 'Published', updated: 'Updated', author: 'Full Balance Editorial Team', disclaimer: 'This article is for general information and does not provide medical diagnosis or treatment advice.', editorial: 'Editorial policy', sources: 'Sources', start: 'Start Full Balance for free' },
  es: { indexTitle: 'Guías prácticas para una vida más saludable', indexDescription: 'Guías de Full Balance con fuentes sobre ejercicio, nutrición, sueño, movilidad y envejecimiento saludable.', indexMetaTitle: 'Guías de ejercicio y vida saludable | Full Balance', indexName: 'Guías de Full Balance', all: 'Todas las guías', related: 'Guías relacionadas', tools: 'Herramientas y planes relacionados', published: 'Publicado', updated: 'Actualizado', author: 'Equipo editorial de Full Balance', disclaimer: 'Este artículo ofrece información general y no sustituye el diagnóstico ni el tratamiento médico.', editorial: 'Política editorial', sources: 'Fuentes', start: 'Empieza gratis con Full Balance' },
};
const blogLang = getArticleLanguage;
const blogCopy = (lang) => {
  const c = getBlogCopy(lang);
  return { ...BLOG_STATIC_COPY[lang], ...c, indexTitle: c.heading, indexMetaTitle: c.indexTitle, indexName: c.schemaName, all: c.allGuides, tools: c.relatedTools, editorial: c.editorialLink, start: c.ctaLabel };
};
const languageTag = { tr: 'tr-TR', en: 'en-US', es: 'es-ES' };
const blogArticlesFor = (lang) => blogArticles.filter((article) => blogLang(article) === lang);
const articleAlternates = (article) => {
  if (!article.translationKey) return null;
  const translations = blogArticles.filter((item) => item.translationKey === article.translationKey);
  return translations.length > 1 ? Object.fromEntries(translations.map((item) => [blogLang(item), getArticlePath(item)])) : null;
};

function sectionTable(table) {
  if (!table) return '';
  const head = table.head.map((cell) => `<th scope="col">${escapeHtml(cell)}</th>`).join('');
  const rows = table.rows.map((row) => `<tr>${row.map((cell, index) => (index === 0 ? `<th scope="row">${escapeHtml(cell)}</th>` : `<td>${escapeHtml(cell)}</td>`)).join('')}</tr>`).join('');
  return `<table>${table.caption ? `<caption>${escapeHtml(table.caption)}</caption>` : ''}<thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function articleBody(article) {
  const lang = blogLang(article);
  const copy = blogCopy(lang);
  const sections = article.sections.map((section) => `<section><h2>${escapeHtml(section.heading)}</h2>${section.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}${sectionTable(section.table)}${section.download ? `<p><a href="${escapeHtml(section.download.href)}">${escapeHtml(section.download.label)}</a></p>` : ''}</section>`).join('');
  const sources = article.sources.map(([label, href]) => `<li><a href="${escapeHtml(href)}" rel="noreferrer">${escapeHtml(label)}</a></li>`).join('');
  const localLinks = article.internalLinks?.filter(([href]) => lang === 'tr' || href.startsWith(`/${lang}/`)) || [];
  const internalLinks = localLinks.length ? `<nav aria-label="${escapeHtml(copy.tools)}"><h2>${escapeHtml(copy.tools)}</h2><ul>${localLinks.map(([href, label]) => `<li><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></li>`).join('')}</ul></nav>` : '';
  const related = blogArticlesFor(lang).filter((item) => item !== article).slice(0, 3).map((item) => `<li><a href="${escapeHtml(getArticlePath(item))}">${escapeHtml(item.title)}</a></li>`).join('');
  const author = lang === 'tr' ? `<a href="/editorial-policy">${escapeHtml(copy.author)}</a>` : escapeHtml(copy.author);
  const editorial = lang === 'tr' ? `<a href="/editorial-policy">${escapeHtml(copy.editorial)}</a>` : '';
  const cta = article.cta || { href: `/auth?mode=register${lang === 'tr' ? '' : `&lang=${lang}`}`, label: copy.start };
  return `<main class="static-seo"><a href="${getBlogPath(lang)}">${escapeHtml(copy.all)}</a><article><header><p>${escapeHtml(article.category)} · ${escapeHtml(article.readTime)}</p><h1>${escapeHtml(article.title)}</h1><p>${escapeHtml(article.intro)}</p><p>${escapeHtml(copy.published)}: <time datetime="${article.publishedAt}">${escapeHtml(article.publishedAt)}</time> · ${escapeHtml(copy.updated)}: <time datetime="${article.updatedAt}">${escapeHtml(article.updatedAt)}</time> · ${author}</p></header>${blogPicture(article)}${sections}${internalLinks}<aside><p>${escapeHtml(copy.disclaimer)}</p>${editorial}</aside><section><h2>${escapeHtml(copy.sources)}</h2><ul>${sources}</ul></section></article>${related ? `<nav aria-label="${escapeHtml(copy.related)}"><h2>${escapeHtml(copy.related)}</h2><ul>${related}</ul></nav>` : ''}<footer>${cta.title ? `<h2>${escapeHtml(cta.title)}</h2>` : ''}${cta.description ? `<p>${escapeHtml(cta.description)}</p>` : ''}<a href="${escapeHtml(cta.href)}">${escapeHtml(cta.label)}</a></footer></main>`;
}

function articleSchema(article) {
  const lang = blogLang(article);
  const copy = blogCopy(lang);
  const url = `${BASE_URL}${getArticlePath(article)}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: article.title,
        description: article.description,
        image: [`${BASE_URL}${article.image}`],
        datePublished: `${article.publishedAt}T09:00:00+03:00`,
        dateModified: `${article.updatedAt}T09:00:00+03:00`,
        mainEntityOfPage: url,
        inLanguage: languageTag[lang],
        author: { '@type': 'Organization', name: copy.author, ...(lang === 'tr' ? { url: `${BASE_URL}/editorial-policy` } : {}) },
        publisher: { '@type': 'Organization', name: 'Full Balance', url: BASE_URL, logo: { '@type': 'ImageObject', url: `${BASE_URL}/icon-512.png` } },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Full Balance', item: `${BASE_URL}${lang === 'tr' ? '' : `/${lang}`}` },
          { '@type': 'ListItem', position: 2, name: copy.all, item: `${BASE_URL}${getBlogPath(lang)}` },
          { '@type': 'ListItem', position: 3, name: article.title, item: url },
        ],
      },
    ],
  };
}

function landingBlogLinks(path, lang) {
  const articles = getLandingBlogArticles(path, lang);
  if (!articles.length) return '';
  const heading = lang === 'tr' ? 'İlgili rehberler' : getBlogCopy(lang).related;
  return `<nav aria-label="${escapeHtml(heading)}"><h2>${escapeHtml(heading)}</h2><ul>${articles.map((article) => `<li><a href="${escapeHtml(getArticlePath(article))}">${escapeHtml(article.title)}</a></li>`).join('')}</ul></nav>`;
}

async function writeRoute(route, html) {
  const file = join(distDir, route.replace(/^\//, ''), 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

function blogIndex(lang) {
  const copy = blogCopy(lang);
  const path = getBlogPath(lang);
  const articles = blogArticlesFor(lang);
  const body = `<main class="static-seo"><header><a href="${lang === 'tr' ? '/' : `/${lang}`}">Full Balance</a><h1>${escapeHtml(copy.indexTitle)}</h1><p>${escapeHtml(copy.indexDescription)}</p></header><section><h2>${escapeHtml(copy.all)}</h2>${articles.map((article) => `<article><h2><a href="${escapeHtml(getArticlePath(article))}">${escapeHtml(article.title)}</a></h2><p>${escapeHtml(article.description)}</p></article>`).join('')}</section><footer><a href="/auth?mode=register${lang === 'tr' ? '' : `&lang=${lang}`}">${escapeHtml(copy.start)}</a>${lang === 'tr' ? ` · <a href="/editorial-policy">${escapeHtml(copy.editorial)}</a>` : ''}</footer></main>`;
  const schema = { '@context': 'https://schema.org', '@type': 'Blog', name: copy.indexName, url: `${BASE_URL}${path}`, description: copy.indexDescription, inLanguage: languageTag[lang], publisher: { '@type': 'Organization', name: 'Full Balance', url: BASE_URL }, blogPost: articles.map((article) => ({ '@type': 'BlogPosting', headline: article.title, image: `${BASE_URL}${article.image}`, url: `${BASE_URL}${getArticlePath(article)}`, datePublished: article.publishedAt, dateModified: article.updatedAt, inLanguage: languageTag[lang] })) };
  return { title: copy.indexMetaTitle, description: copy.indexDescription, canonical: `${BASE_URL}${path}`, image: `${BASE_URL}/images/blog/longevity-habits.jpg`, schema, body, lang, alternates: Object.fromEntries(['tr', 'en', 'es'].map((language) => [language, getBlogPath(language)])) };
}

for (const page of seoLandingPages) {
  const canonical = `${BASE_URL}/${page.slug}`;
  const alternates = getAlternatesForTurkishPath(`/${page.slug}`);
  const faqBody = page.faqs.length ? `<section><h2>Sık sorulan sorular</h2>${page.faqs.map(([question, answer]) => `<h2>${escapeHtml(question)}</h2><p>${escapeHtml(answer)}</p>`).join('')}</section>` : '';
  const body = `<main class="static-seo"><a href="/">Full Balance</a><article><header><p>Tamamen ücretsiz · Kredi kartı gerekmez</p><h1>${escapeHtml(page.title)}</h1><p>${escapeHtml(page.description)}</p></header>${leadAnswerBlock(page.faqs, 'tr')}${sampleWeekHtml(`/${page.slug}`, 'tr')}<section><h2>Neler sunar?</h2><ul>${page.benefits.map((benefit) => `<li>${escapeHtml(benefit)}</li>`).join('')}</ul></section><section><h2>Full Balance ile kişisel plan</h2><p>Hedef, deneyim ve günlük bilgilere göre oluşturulan plan; antrenman, beslenme, su, uyku ve ilerleme takibini aynı mobil deneyimde birleştirir.</p></section>${faqBody}</article><nav aria-label="İlgili programlar"><a href="/evde-spor-programi">Ekipmansız evde spor</a> · <a href="/evde-dambil-antrenman-programi">Evde dambıl programı</a> · <a href="/evde-kas-gelistirme-hareketleri">Evde kas geliştirme</a> · <a href="/baslangic-pilates-programi">Başlangıç pilatesi</a> · <a href="/kalori-makro-takibi">Kalori hesabı</a> · <a href="/yoga-uygulamasi">Yoga</a> · <a href="/meditasyon-uygulamasi">Meditasyon</a></nav>${landingBlogLinks(`/${page.slug}`, 'tr')}<footer><a href="/auth?mode=register">Ücretsiz hesabını oluştur</a></footer></main>`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', name: page.title, description: page.description, url: canonical, inLanguage: 'tr-TR', dateModified: SEO_LAST_REVIEWED },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: BASE_URL },
        { '@type': 'ListItem', position: 2, name: page.title, item: canonical },
      ] },
      ...(page.faqs.length ? [{ '@type': 'FAQPage', mainEntity: page.faqs.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })) }] : []),
    ],
  };
  await writeRoute(`/${page.slug}`, buildDocument({ title: page.metaTitle || `${page.title} | Full Balance`, description: page.description, canonical, image: `${BASE_URL}/og/full-balance-og-tr.png?v=2`, schema, body, alternates }));
}

for (const lang of ['tr', 'en', 'es']) {
  await writeRoute(getBlogPath(lang), buildDocument(blogIndex(lang)));
}

for (const article of blogArticles) {
  const lang = blogLang(article);
  const path = getArticlePath(article);
  const alternates = articleAlternates(article);
  let document = buildDocument({ title: brandedTitle(article.title), description: article.description, canonical: `${BASE_URL}${path}`, image: `${BASE_URL}${article.image}`, type: 'article', schema: articleSchema(article), body: articleBody(article), lang, alternates, ogAlternates: alternates || {} });
  document = replaceMeta(document, 'name', 'author', blogCopy(lang).author);
  document = replaceMeta(document, 'property', 'og:image:alt', article.imageAlt);
  document = replaceMeta(document, 'name', 'twitter:image:alt', article.imageAlt);
  document = replaceMeta(document, 'property', 'article:published_time', `${article.publishedAt}T09:00:00+03:00`);
  document = replaceMeta(document, 'property', 'article:modified_time', `${article.updatedAt}T09:00:00+03:00`);
  await writeRoute(path, document);
}

const editorialDescription = 'Full Balance sağlık ve wellness rehberlerinin kaynak seçimi, hazırlama, güncelleme ve düzeltme ilkeleri.';
const editorialBody = `<main class="static-seo"><a href="/blog">Rehbere dön</a><h1>Yayın ilkelerimiz</h1><p>Full Balance rehberleri sağlıklı yaşam konularını sade ve uygulanabilir biçimde açıklamak için hazırlanır.</p><section><h2>Kaynak seçimi</h2><p>Önceliğimiz Dünya Sağlık Örgütü, ulusal sağlık kurumları, hakemli araştırmalar ve yetkili meslek kuruluşları gibi birincil ve kurumsal kaynaklardır.</p><h2>Tıbbi sınırlar</h2><p>İçerikler genel bilgilendirme içindir. Tanı, tedavi, kişiye özel tıbbi öneri veya sonuç garantisi verilmez.</p><h2>Hazırlama ve güncelleme</h2><p>Kaynaklar yazı sonunda gösterilir; önemli değişikliklerde içerik yeniden değerlendirilir ve güncelleme tarihi değiştirilir.</p></section><footer><a href="mailto:info@fullbalance.app">Düzeltme bildir</a> · <a href="/kurucu-tolga-deveci">Kurucu ve geliştirici: Tolga Deveci</a></footer></main>`;
const editorialSchema = { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Yayın İlkeleri ve İçerik Süreci', url: `${BASE_URL}/editorial-policy`, description: editorialDescription, inLanguage: 'tr-TR', publisher: { '@type': 'Organization', name: 'Full Balance', url: BASE_URL } };
await writeRoute('/editorial-policy', buildDocument({ title: 'Yayın İlkeleri ve İçerik Süreci | Full Balance', description: editorialDescription, canonical: `${BASE_URL}/editorial-policy`, image: `${BASE_URL}/images/blog/longevity-habits.jpg`, schema: editorialSchema, body: editorialBody }));

const founderAlternates = {
  tr: '/kurucu-tolga-deveci',
  en: '/en/founder-tolga-deveci',
  es: '/es/fundador-tolga-deveci',
};

const founderPages = [
  {
    lang: 'tr', locale: 'tr-TR', path: founderAlternates.tr,
    title: 'Tolga Deveci — Full Balance Kurucusu ve Geliştiricisi',
    description: 'Tolga Deveci, tamamen ücretsiz kişisel fitness, beslenme ve wellness uygulaması Full Balance’ın kurucusu ve yazılım geliştiricisidir.',
    heading: 'Tolga Deveci', eyebrow: 'Full Balance kurucusu ve geliştiricisi',
    intro: 'Full Balance, Tolga Deveci tarafından kurulan ve geliştirilen bağımsız, tamamen ücretsiz bir kişisel fitness ve wellness uygulamasıdır.',
    summaryTitle: 'Full Balance’ı kim geliştirdi?',
    summary: 'Full Balance’ın kurucusu ve yazılım geliştiricisi Tolga Deveci’dir. Ürünün planlama, kullanıcı deneyimi, yazılım geliştirme ve sürekli iyileştirme süreçlerini yürütür.',
    roleTitle: 'Tolga Deveci’nin projedeki rolü',
    role: 'Ürün fikrinin uygulamaya dönüşmesi, mobil ve web deneyimi, kişiselleştirme altyapısı, veri güvenliği, performans ve kullanıcı geri bildirimlerine göre yapılan iyileştirmeler ürün geliştirme sorumluluğunun parçalarıdır.',
    productTitle: 'Full Balance ne sunuyor?',
    product: 'Full Balance; kas gelişimi, yağ yakımı, yoga, meditasyon, reformer ve pilates için hedef odaklı planları beslenme, su, uyku, ilerleme ve longevity alışkanlık takibiyle birleştirir. Evde ekipmansız, temel ekipmanlı veya salonda kullanılabilir.',
    identityTitle: 'Hangi Full Balance?',
    identity: 'Bu profil, fullbalance.app adresindeki Full Balance Fitness & Wellness uygulamasına aittir. Aynı veya benzer adı kullanan tabanlık, finans, e-ticaret ya da diğer kuruluşlarla bağlantısı yoktur.',
    socialProfile: 'Tolga Deveci’nin X profili',
    boundaryTitle: 'Ürün ve sağlık uzmanlığı ayrımı',
    boundary: 'Tolga Deveci ürünün kurucusu ve yazılım geliştiricisidir; sağlık uzmanı olarak tanıtılmaz. Full Balance tıbbi tanı veya tedavi aracı değildir. Sağlık içerikleri kaynaklı genel bilgilendirme olarak sunulur.',
    contact: 'Full Balance, ürün geliştirme veya basın konularında info@fullbalance.app adresinden iletişime geçebilirsiniz.',
    cta: 'Full Balance’ı ücretsiz kullan', policy: 'Yayın ilkeleri', home: 'Ana sayfa',
  },
  {
    lang: 'en', locale: 'en-US', path: founderAlternates.en,
    title: 'Tolga Deveci — Founder and Developer of Full Balance',
    description: 'Tolga Deveci is the founder and software developer of Full Balance, a completely free personal fitness, nutrition and wellness application.',
    heading: 'Tolga Deveci', eyebrow: 'Founder and developer of Full Balance',
    intro: 'Full Balance is an independent, completely free personal fitness and wellness application founded and developed by Tolga Deveci.',
    summaryTitle: 'Who developed Full Balance?',
    summary: 'Tolga Deveci is the founder and software developer of Full Balance. He leads product planning, user experience, software development and continuous improvement.',
    roleTitle: 'Tolga Deveci’s role in the project',
    role: 'His product responsibilities include turning the idea into a working application, developing the mobile and web experience, personalization infrastructure, data security, performance and improvements based on user feedback.',
    productTitle: 'What does Full Balance provide?',
    product: 'Full Balance combines goal-based plans for muscle growth, fat loss, yoga, meditation, reformer and Pilates with nutrition, water, sleep, progress and longevity habit tracking. It supports no-equipment home, basic-equipment home and gym environments.',
    identityTitle: 'Which Full Balance?',
    identity: 'This profile is about the Full Balance Fitness & Wellness application at fullbalance.app. It is not affiliated with the e-commerce, financial coaching, orthopedic insole or other organizations that use the same or a similar name.',
    socialProfile: 'Tolga Deveci on X',
    boundaryTitle: 'Product and health expertise',
    boundary: 'Tolga Deveci is presented as the product founder and software developer, not as a healthcare professional. Full Balance is not a medical diagnosis or treatment tool. Health content is general, sourced information.',
    contact: 'For questions about Full Balance, product development or press, contact info@fullbalance.app.',
    cta: 'Use Full Balance for free', policy: 'Editorial policy', home: 'Home',
  },
  {
    lang: 'es', locale: 'es-ES', path: founderAlternates.es,
    title: 'Tolga Deveci — Fundador y Desarrollador de Full Balance',
    description: 'Tolga Deveci es el fundador y desarrollador de Full Balance, una aplicación gratuita de fitness, nutrición y bienestar personal.',
    heading: 'Tolga Deveci', eyebrow: 'Fundador y desarrollador de Full Balance',
    intro: 'Full Balance es una aplicación personal e independiente de fitness y bienestar, completamente gratuita, fundada y desarrollada por Tolga Deveci.',
    summaryTitle: '¿Quién desarrolló Full Balance?',
    summary: 'Tolga Deveci es el fundador y desarrollador de software de Full Balance. Dirige la planificación del producto, la experiencia de usuario, el desarrollo y la mejora continua.',
    roleTitle: 'Función de Tolga Deveci en el proyecto',
    role: 'Sus responsabilidades incluyen convertir la idea en una aplicación funcional, desarrollar la experiencia móvil y web, la personalización, la seguridad de datos, el rendimiento y las mejoras basadas en comentarios de usuarios.',
    productTitle: '¿Qué ofrece Full Balance?',
    product: 'Full Balance combina planes para desarrollo muscular, pérdida de grasa, yoga, meditación, reformer y pilates con nutrición, agua, sueño, progreso y hábitos de longevidad. Admite entrenamiento en casa sin equipo, con equipo básico y en gimnasio.',
    identityTitle: '¿Qué Full Balance?',
    identity: 'Este perfil corresponde a la aplicación Full Balance Fitness & Wellness de fullbalance.app. No está afiliada con empresas de plantillas ortopédicas, asesoría financiera, comercio electrónico u otras organizaciones con un nombre igual o similar.',
    socialProfile: 'Tolga Deveci en X',
    boundaryTitle: 'Producto y experiencia sanitaria',
    boundary: 'Tolga Deveci se presenta como fundador y desarrollador del producto, no como profesional sanitario. Full Balance no diagnostica ni trata enfermedades. El contenido de salud es información general con fuentes.',
    contact: 'Para consultas sobre Full Balance, desarrollo de producto o prensa, escribe a info@fullbalance.app.',
    cta: 'Usar Full Balance gratis', policy: 'Política editorial', home: 'Inicio',
  },
];

for (const page of founderPages) {
  const canonical = `${BASE_URL}${page.path}`;
  const body = `<main class="static-seo"><header><a href="/${page.lang === 'tr' ? '' : page.lang}">${escapeHtml(page.home)}</a><p>${escapeHtml(page.eyebrow)}</p><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.intro)}</p></header><article><section><h2>${escapeHtml(page.summaryTitle)}</h2><p>${escapeHtml(page.summary)}</p></section><section><h2>${escapeHtml(page.roleTitle)}</h2><p>${escapeHtml(page.role)}</p></section><section><h2>${escapeHtml(page.productTitle)}</h2><p>${escapeHtml(page.product)}</p></section><section><h2>${escapeHtml(page.identityTitle)}</h2><p>${escapeHtml(page.identity)}</p><a href="https://x.com/TolgaDeveci" rel="me">${escapeHtml(page.socialProfile)}</a></section><section><h2>${escapeHtml(page.boundaryTitle)}</h2><p>${escapeHtml(page.boundary)}</p><a href="/editorial-policy">${escapeHtml(page.policy)}</a></section><section><h2>${{ tr: 'İletişim', en: 'Contact', es: 'Contacto' }[page.lang]}</h2><p>${escapeHtml(page.contact)}</p></section></article><footer><a href="/auth?mode=register&amp;lang=${page.lang}">${escapeHtml(page.cta)}</a></footer></main>`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'ProfilePage', '@id': `${canonical}#profile`, url: canonical, name: page.title, description: page.description, inLanguage: page.locale, mainEntity: { '@id': `${BASE_URL}/#tolga-deveci` } },
      { '@type': 'Person', '@id': `${BASE_URL}/#tolga-deveci`, name: 'Tolga Deveci', jobTitle: page.lang === 'tr' ? 'Full Balance Kurucusu ve Yazılım Geliştiricisi' : page.lang === 'es' ? 'Fundador y Desarrollador de Software de Full Balance' : 'Founder and Software Developer of Full Balance', url: `${BASE_URL}${founderAlternates.tr}`, identifier: 'tolga-deveci-full-balance-app', sameAs: ['https://x.com/TolgaDeveci'], worksFor: { '@id': `${BASE_URL}/#organization` }, knowsAbout: ['Software development', 'Product development', 'User experience', 'Fitness application development'] },
      { '@type': 'Organization', '@id': `${BASE_URL}/#organization`, name: 'Full Balance', alternateName: ['Full Balance App', 'Full Balance Fitness & Wellness App'], identifier: 'fullbalance.app', description: 'The independent Full Balance Fitness & Wellness application published at fullbalance.app.', url: `${BASE_URL}/`, logo: `${BASE_URL}/icon-512.png`, founder: { '@id': `${BASE_URL}/#tolga-deveci` } },
      { '@type': ['WebApplication', 'SoftwareApplication'], '@id': `${BASE_URL}/#app`, name: 'Full Balance', alternateName: ['Full Balance App', 'Full Balance Fitness & Wellness App'], identifier: 'fullbalance.app', url: `${BASE_URL}/`, creator: { '@id': `${BASE_URL}/#tolga-deveci` }, publisher: DEVECI_LABS, applicationCategory: 'HealthApplication', isAccessibleForFree: true },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Full Balance', item: `${BASE_URL}/` }, { '@type': 'ListItem', position: 2, name: 'Tolga Deveci', item: canonical }] },
    ],
  };
  await writeRoute(page.path, buildDocument({ title: page.title, description: page.description, canonical, image: `${BASE_URL}/og/full-balance-og-${page.lang}.png?v=2`, schema, body, lang: page.lang, alternates: founderAlternates }));
}

for (const page of internationalSeoPages) {
  const canonical = `${BASE_URL}${page.path}`;
  const related = getInternationalRelatedPages(page).slice(0, 8);
  const relatedLabel = page.lang === 'es' ? 'Explora más objetivos y herramientas' : 'Explore more goals and tools';
  const body = `<main class="static-seo"><header><a href="/${page.lang}">Full Balance</a><p>${escapeHtml(page.freeLabel)}</p><h1>${escapeHtml(page.title)} ${escapeHtml(page.accent)}</h1><p>${escapeHtml(page.hero)}</p></header>${page.path === "/"+page.lang ? `<p><a href="${getBlogPath(page.lang)}">${escapeHtml(getBlogCopy(page.lang).allGuides)}</a></p>` : ""}${leadAnswerBlock(page.faqs, page.lang)}${sampleWeekHtml(page.path, page.lang)}<article><section><h2>${escapeHtml(page.featuresLabel)}</h2>${page.sections.map(([title, text]) => `<h2>${escapeHtml(title)}</h2><p>${escapeHtml(text)}</p>`).join('')}</section><section><h2>${escapeHtml(page.faqLabel)}</h2>${page.faqs.map(([question, answer]) => `<h2>${escapeHtml(question)}</h2><p>${escapeHtml(answer)}</p>`).join('')}</section><p>${escapeHtml(page.disclaimer)}</p></article><nav aria-label="${escapeHtml(relatedLabel)}"><h2>${escapeHtml(relatedLabel)}</h2><ul>${related.map((item) => `<li><a href="${escapeHtml(item.path)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul></nav>${landingBlogLinks(page.path, page.lang)}<footer><a href="/auth?mode=register&amp;lang=${page.lang}">${escapeHtml(page.startLabel)}</a></footer>${page.path === "/"+page.lang ? coachMarketingHtml(page.lang) : ""}</main>`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', name: page.metaTitle, description: page.description, url: canonical, inLanguage: page.locale, dateModified: SEO_LAST_REVIEWED, isPartOf: { '@id': `${BASE_URL}/#website` }, about: { '@id': `${BASE_URL}/#app` } },
      { '@type': 'FAQPage', mainEntity: page.faqs.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })) },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Full Balance', item: `${BASE_URL}/${page.lang}` }, { '@type': 'ListItem', position: 2, name: page.title, item: canonical }] },
      { '@type': ['WebApplication', 'SoftwareApplication'], '@id': `${BASE_URL}/#app`, name: 'Full Balance', url: BASE_URL, applicationCategory: 'HealthApplication', operatingSystem: 'Web, iOS, Android, PWA', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, creator: DEVECI_LABS, publisher: DEVECI_LABS },
    ],
  };
  await writeRoute(page.path, buildDocument({ title: page.metaTitle, description: page.description, canonical, image: `${BASE_URL}/og/full-balance-og-${page.lang}.png?v=2`, schema, body, lang: page.lang, alternates: page.alternates }));
}

const publishedReviews = await loadPublishedReviews(rootDir);
const REVIEW_COPY = {
  tr: { member: 'Full Balance üyesi', lang: { tr: 'Türkçe', en: 'İngilizce', es: 'İspanyolca' }, none: 'Henüz yayınlanmış yorum yok.', write: 'Uygulamayı kullanıyorsan Profil bölümünden yorum yazabilirsin.', start: 'Ücretsiz başla' },
  en: { member: 'Full Balance member', lang: { tr: 'Turkish', en: 'English', es: 'Spanish' }, none: 'No published reviews yet.', write: 'If you use the app, you can write a review from your Profile.', start: 'Start free' },
  es: { member: 'Miembro de Full Balance', lang: { tr: 'turco', en: 'inglés', es: 'español' }, none: 'Todavía no hay reseñas publicadas.', write: 'Si usas la app, puedes escribir una reseña desde tu Perfil.', start: 'Empieza gratis' },
};

for (const page of reviewPages) {
  const canonical = BASE_URL + page.path;
  const copy = REVIEW_COPY[page.lang] || REVIEW_COPY.en;
  // Own-language reviews first; others keep their original wording with a language note.
  const ordered = [...publishedReviews].sort((a, b) => Number(b.language === page.lang) - Number(a.language === page.lang));
  const reviewList = ordered.length
    ? `<section>${ordered.map((review) => `<figure><blockquote lang="${review.language}"><p>${escapeHtml(review.body)}</p>${review.summary ? `<p>${escapeHtml(review.summary)}</p>` : ''}</blockquote><figcaption>${escapeHtml(review.name ? `${review.name} · ${copy.member}` : copy.member)}${review.language !== page.lang ? ` (${escapeHtml(copy.lang[review.language])})` : ''}${review.date ? ` · <time datetime="${review.date}">${review.date}</time>` : ''}</figcaption></figure>`).join('')}</section>`
    : `<p>${escapeHtml(copy.none)}</p>`;
  const register = page.lang === 'tr' ? '/auth?mode=register' : `/auth?mode=register&amp;lang=${page.lang}`;
  const body = `<main class="static-seo"><a href="${page.lang === 'tr' ? '/' : '/' + page.lang}">Full Balance</a><h1>${escapeHtml(page.title)}</h1><p>${escapeHtml(page.description)}</p>${reviewList}<p>${escapeHtml(copy.write)}</p><p><a href="${register}">${escapeHtml(copy.start)}</a></p></main>`;
  await writeRoute(page.path, buildDocument({ title: page.title + ' | Full Balance', description: page.description, canonical, image: `${BASE_URL}/og/full-balance-og-${page.lang}.png?v=2`, schema: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: page.title, url: canonical, inLanguage: page.lang }, body, lang: page.lang, alternates: Object.fromEntries(reviewPages.map((p) => [p.lang, p.path])) }));
}

for (const page of pricingPages) {
  const canonical = `${BASE_URL}${page.path}`;
  const table = `<table><thead><tr>${page.compareHead.map((head) => `<th>${escapeHtml(head)}</th>`).join('')}</tr></thead><tbody>${page.compareRows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const prices = storePrices[page.lang] || storePrices.en;
  const priceTable = `<section><h2>${escapeHtml(prices.title)}</h2><p>${escapeHtml(prices.intro)}</p><table><thead><tr>${prices.head.map((head) => `<th>${escapeHtml(head)}</th>`).join('')}</tr></thead><tbody>${prices.rows.map(([app, purpose, price, ours, source]) => `<tr><td><a href="${escapeHtml(source)}" rel="nofollow noopener">${escapeHtml(app)}</a></td><td>${escapeHtml(purpose)}</td><td>${escapeHtml(price)}</td><td>${escapeHtml(ours)}</td></tr>`).join('')}</tbody></table><p>${escapeHtml(prices.note)}</p></section>`;
  const faqs = page.faqs.map(([question, answer]) => `<section><h3>${escapeHtml(question)}</h3><p>${escapeHtml(answer)}</p></section>`).join('');
  const body = `<main class="static-seo"><header><a href="/${page.lang === 'tr' ? '' : page.lang}">${escapeHtml(page.home)}</a><p>${escapeHtml(page.eyebrow)}</p><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.intro)}</p><p><strong>${escapeHtml(page.priceLabel)}: ${escapeHtml(page.price)}</strong> ${escapeHtml(page.priceNote)}</p></header><article><section><h2>${escapeHtml(page.plans.title)}</h2><h3>${escapeHtml(page.plans.free)}: ${escapeHtml(page.plans.freePrice)}</h3><ul>${page.plans.freeItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul><h3>${escapeHtml(page.plans.pro)}: ${escapeHtml(page.plans.proMonthly)} ${escapeHtml(page.plans.proYearly)}</h3><ul>${page.plans.proItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul><p>${escapeHtml(page.plans.proNote)}</p><p>${escapeHtml(page.plans.comingSoon)}</p><p>${escapeHtml(page.plans.coreFree)}</p><p>${escapeHtml(page.plans.founder)}</p><p><a href="${escapeHtml(page.refundHref)}">${escapeHtml(page.refund)}</a></p></section><section><h2>${escapeHtml(page.compareTitle)}</h2>${table}</section>${priceTable}<section><h2>${escapeHtml(page.whyTitle)}</h2><ul>${page.why.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section><section><h2>${escapeHtml(page.honestyTitle)}</h2><p>${escapeHtml(page.honesty)}</p><a href="/privacy">${escapeHtml(page.privacy)}</a></section><section><h2>${escapeHtml(page.faqTitle)}</h2>${faqs}</section></article><footer><a href="/auth?mode=register&amp;lang=${page.lang}">${escapeHtml(page.cta)}</a> · <a href="${escapeHtml(page.compareHref)}">${escapeHtml(page.compareLink)}</a><ul>${alternativePages.filter((item) => item.lang === page.lang).map((item) => `<li><a href="${item.path}">${escapeHtml(item.heading)}</a></li>`).join('')}</ul></footer></main>`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': `${canonical}#page`, url: canonical, name: page.title, description: page.description, inLanguage: page.locale, about: { '@id': `${BASE_URL}/#app` } },
      { '@type': 'FAQPage', '@id': `${canonical}#faq`, inLanguage: page.locale, mainEntity: page.faqs.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })) },
      { '@type': ['WebApplication', 'SoftwareApplication'], '@id': `${BASE_URL}/#app`, name: 'Full Balance', url: `${BASE_URL}/`, applicationCategory: 'HealthApplication', operatingSystem: 'Web, iOS, Android, PWA', isAccessibleForFree: true, offers: [{ '@type': 'Offer', name: page.plans.free, price: '0', priceCurrency: page.lang === 'tr' ? 'TRY' : page.lang === 'es' ? 'EUR' : 'USD', availability: 'https://schema.org/InStock' }, { '@type': 'Offer', name: `${page.plans.pro} (${page.plans.proMonthly})`, price: PRO_PRICE_USD.monthly, priceCurrency: 'USD' }, { '@type': 'Offer', name: `${page.plans.pro} (${page.plans.proYearly})`, price: PRO_PRICE_USD.yearly, priceCurrency: 'USD' }], creator: DEVECI_LABS, publisher: DEVECI_LABS },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Full Balance', item: `${BASE_URL}/` }, { '@type': 'ListItem', position: 2, name: page.eyebrow, item: canonical }] },
    ],
  };
  await writeRoute(page.path, buildDocument({ title: page.title, description: page.description, canonical, image: `${BASE_URL}/og/full-balance-og-${page.lang}.png?v=2`, schema, body, lang: page.lang, alternates: pricingAlternates }));
}

for (const page of refundPages) {
  const canonical = `${BASE_URL}${page.path}`;
  const body = `<main class="static-seo"><header><a href="/${page.lang === 'tr' ? '' : page.lang}">${escapeHtml(page.home)}</a><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.updatedLabel)}: <time datetime="${REFUND_UPDATED}">${REFUND_UPDATED}</time></p></header><article>${page.sections.map(([title, text]) => `<section><h2>${escapeHtml(title)}</h2><p>${escapeHtml(text)}</p></section>`).join('')}</article><footer>${Object.values(page.links).map(([label, href]) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`).join(' · ')}</footer></main>`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': `${canonical}#page`, url: canonical, name: page.title, description: page.description, inLanguage: page.locale, dateModified: REFUND_UPDATED, about: { '@id': `${BASE_URL}/#app` } },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Full Balance', item: `${BASE_URL}/` }, { '@type': 'ListItem', position: 2, name: page.heading, item: canonical }] },
    ],
  };
  await writeRoute(page.path, buildDocument({ title: page.title, description: page.description, canonical, image: `${BASE_URL}/og/full-balance-og-${page.lang}.png?v=2`, schema, body, lang: page.lang, alternates: refundAlternates }));
}

// "Free alternative to X" pages are standalone documents (no app bundle):
// fast for crawlers and AI assistants. The CSP blocks inline scripts, so the
// first-visit source capture lives in a same-origin file.
const ACQUISITION_SNIPPET = '<script src="/acquisition-capture.js"></script>';

function alternativeDocument(page) {
  const canonical = BASE_URL + page.path;
  const reviewed = formatReviewedDate(page.lang, page.checkedAt);
  const others = alternativePages.filter((item) => item.lang === page.lang && item.topic !== page.topic);
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': `${canonical}#page`, url: canonical, name: page.title, description: page.description, inLanguage: page.locale, dateModified: page.checkedAt, about: { '@id': `${BASE_URL}/#app` } },
      { '@type': 'FAQPage', '@id': `${canonical}#faq`, inLanguage: page.locale, mainEntity: page.faqs.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })) },
      { '@type': ['WebApplication', 'SoftwareApplication'], '@id': `${BASE_URL}/#app`, name: 'Full Balance', url: `${BASE_URL}/`, applicationCategory: 'HealthApplication', operatingSystem: 'Web, PWA', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: page.lang === 'tr' ? 'TRY' : page.lang === 'es' ? 'EUR' : 'USD' }, creator: DEVECI_LABS, publisher: DEVECI_LABS },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Full Balance', item: `${BASE_URL}/` }, { '@type': 'ListItem', position: 2, name: page.heading, item: canonical }] },
    ],
  };
  const rows = [...page.rows];
  if (page.appPrice) rows.unshift([page.priceLabel, page.ours]);
  const table = `<table><thead><tr><th></th><th>Full Balance</th></tr></thead><tbody>${rows.map(([label, value]) => `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('')}</tbody></table>`;
  const priceLine = page.appPrice ? `<p class="note"><strong>${escapeHtml(page.app)}</strong>: ${escapeHtml(page.appPrice)} (<a href="${escapeHtml(page.appStoreUrl)}" rel="nofollow noopener">App Store</a>). ${escapeHtml(page.note(reviewed))}</p>` : '';
  const hreflang = ['tr', 'en', 'es'].map((lang) => `<link rel="alternate" hreflang="${lang}" href="${BASE_URL}${page.alternates[lang]}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${BASE_URL}${page.alternates.en}">`;
  const register = `/auth?mode=register&amp;lang=${page.lang}`;
  const pricingHref = { tr: '/fiyatlandirma', en: '/en/pricing', es: '/es/precios' }[page.lang];
  const homeHref = page.lang === 'tr' ? '/' : `/${page.lang}`;
  return `<!doctype html>
<html lang="${page.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(brandedTitle(page.title))}</title>
<meta name="description" content="${escapeHtml(page.description)}">
<link rel="canonical" href="${canonical}">${hreflang}
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=6">
<meta property="og:type" content="article">
<meta property="og:title" content="${escapeHtml(page.title)}">
<meta property="og:description" content="${escapeHtml(page.description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${page.lang === 'tr' ? 'tr_TR' : page.lang === 'en' ? 'en_US' : 'es_ES'}">
<meta property="og:image" content="${BASE_URL}/og/full-balance-og-${page.lang}.png?v=2">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${safeJson(schema)}</script>
${ACQUISITION_SNIPPET}
<style>
:root{--bg:#07081a;--card:#0f1229;--line:#232849;--text:#e2e8f0;--muted:#94a3b8;--accent:#ff8a1f;--sky:#38bdf8}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:820px;margin:0 auto;padding:32px 16px 64px}a{color:var(--sky)}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px}.brand{display:flex;align-items:center;gap:10px;font-weight:800;color:#fff;text-decoration:none}.brand b{color:var(--sky)}
h1{font-size:clamp(28px,6vw,42px);line-height:1.12;margin:28px 0 12px;color:#fff}h2{font-size:21px;margin:36px 0 10px;color:#fff}h3{font-size:16px;margin:18px 0 4px;color:#fff}
.answer{font-size:18px;color:#cbd5e1;background:var(--card);border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:14px;padding:14px 16px}
table{width:100%;border-collapse:collapse;font-size:15px;margin-top:6px}th,td{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid var(--line)}tbody th{color:var(--muted);font-weight:600;width:45%}
.note{color:var(--muted);font-size:13px}ul{padding-left:20px}li{margin:6px 0}
.cta{display:inline-block;margin:8px 8px 0 0;background:var(--accent);color:#111;font-weight:800;text-decoration:none;padding:12px 18px;border-radius:12px}.cta.alt{background:transparent;color:var(--sky);border:1px solid var(--line)}
footer{margin-top:40px;font-size:14px;color:var(--muted)}footer a{margin-right:14px}
</style>
</head>
<body>
<main id="seo-static">
<div class="top"><a class="brand" href="${homeHref}"><img src="/brand/mark.svg" alt="" width="28" height="29"><span>FULL <b>BALANCE</b></span></a><a href="${pricingHref}">${escapeHtml(page.pricing)}</a></div>
<h1>${escapeHtml(page.heading)}</h1>
<p class="answer">${escapeHtml(page.answer)}</p>
<p><a class="cta" href="${register}">${escapeHtml(page.cta)}</a><a class="cta alt" href="${escapeHtml(page.toolHref)}">${escapeHtml(page.tool)}</a></p>
<h2>Full Balance</h2>
${table}
${priceLine}
<h2>${escapeHtml(page.betterTitle)}</h2>
<ul>${page.better.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
<h2>${escapeHtml(page.pickTitle)}</h2>
<p>${escapeHtml(page.pick)}</p>
<h2>${escapeHtml(page.faqTitle)}</h2>
${page.faqs.map(([question, answer]) => `<h3>${escapeHtml(question)}</h3><p>${escapeHtml(answer)}</p>`).join('')}
<p><a class="cta" href="${register}">${escapeHtml(page.cta)}</a></p>
<footer><p>${escapeHtml(page.reviewed)}: <time datetime="${page.checkedAt}">${escapeHtml(reviewed)}</time></p><p>${escapeHtml(page.others)}: ${others.map((item) => `<a href="${item.path}">${escapeHtml(item.heading)}</a>`).join(' · ')}</p></footer>
</main>
</body>
</html>
`;
}

for (const page of alternativePages) {
  await writeRoute(page.path, alternativeDocument(page));
}

// App-only routes get the shell without the prerendered home hero: it is hidden
// there anyway, but its high-priority image was still downloaded on every visit
// to sign-in, onboarding and the dashboard.
const APP_SHELL_ROUTES = ['/auth', '/dashboard', '/onboarding', '/loading', '/admin', '/pay'];
const appShell = template.replace(/\n?\s*<div id="seo-static" data-home="true">[\s\S]*?<\/div>\n(\s*)<div id="root"><\/div>/, '\n$1<div id="root"></div>');
if (appShell === template || appShell.includes('home-bodyweight')) throw new Error('App shell still contains the home hero');
for (const route of APP_SHELL_ROUTES) await writeRoute(route, appShell);

console.log(`Generated ${blogArticles.length + seoLandingPages.length + internationalSeoPages.length + founderPages.length + pricingPages.length + refundPages.length + 2 + reviewPages.length + alternativePages.length} static SEO pages.`);
