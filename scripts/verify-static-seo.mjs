import { alternativePages } from '../src/data/alternativePages.js';
import { coachMarketing } from '../src/data/coachMarketing.js';
import { access, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blogArticles } from '../src/data/blogArticles.js';
import { brandedTitle, getArticleLanguage, getArticlePath, getBlogPath, getBlogCopy } from '../src/data/blogLocale.js';
import { reviewPages } from '../src/data/reviewPages.js';
import { refundAlternates, refundPages } from '../src/data/refundPages.js';
import { BASE_URL, publicPages } from './seo-routes.mjs';
import { seoLandingPages } from './seo-static-pages.mjs';
import { internationalSeoPages, getAlternatesForTurkishPath } from '../src/data/internationalSeoPages.js';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const distDir = join(rootDir, 'dist');

function assert(condition, message) {
  if (!condition) throw new Error(`SEO verification failed: ${message}`);
}

function occurrences(content, needle) {
  return content.split(needle).length - 1;
}

function assertSingleLocalizedH1(html, route, lang = 'tr') {
  assert(occurrences(html, '<h1') === 1, `${route} must contain exactly one H1`);
  if (lang !== 'tr') {
    assert(!html.includes('Tamamen ücretsiz kişisel fitness'), `${route} contains the Turkish fallback copy`);
  }
}

for (const lang of ['tr', 'en', 'es']) {
  const html = await readFile(join(distDir, lang === 'tr' ? '' : lang, 'index.html'), 'utf8');
  assert(html.includes(coachMarketing[lang].nav.replaceAll('&', '&amp;')), lang + ' coach footer link missing');
  assert(html.includes('id="for-trainers"'), lang + ' coach anchor missing');
  assert(html.includes('href="/coach"'), lang + ' coach CTA missing');
  assert(!html.includes('<h2>'+coachMarketing[lang].title+'</h2>'), lang + ' still promotes coach before personal use');
}

for (const article of blogArticles) {
  const path = getArticlePath(article);
  const lang = getArticleLanguage(article);
  const file = join(distDir, path.slice(1), 'index.html');
  const html = await readFile(file, 'utf8');
  const canonical = `${BASE_URL}${path}`;

  assert(html.includes(`<title>${brandedTitle(article.title)}</title>`), `${article.slug} title is missing`);
  assert(html.includes(`<html lang="${lang}">`), `${path} document language is missing`);
  assert(html.includes(`property="og:locale" content="${lang === 'tr' ? 'tr_TR' : lang === 'en' ? 'en_US' : 'es_ES'}"`), `${path} Open Graph locale is incorrect`);
  assert(html.includes(`rel="canonical" href="${canonical}"`), `${article.slug} canonical is missing`);
  assert(html.includes(`content="${article.description.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`), `${article.slug} description is missing`);
  assert(html.includes(`<h1>${article.title}</h1>`), `${article.slug} visible H1 is missing`);
  assertSingleLocalizedH1(html, path, lang);
  assert(html.includes('"@type":"BlogPosting"'), `${article.slug} BlogPosting schema is missing`);
  assert(html.includes(`"inLanguage":"${getBlogCopy(lang).locale}"`), `${path} schema language is incorrect`);
  assert(html.includes(`"item":"${BASE_URL}${getBlogPath(lang)}"`), `${path} breadcrumb blog URL is incorrect`);
  assert(html.includes(`${BASE_URL}${article.image}`), `${article.slug} image metadata is missing`);
  assert(html.includes('id="seo-static"'), `${article.slug} static article content is missing`);
  const translations = article.translationKey ? blogArticles.filter((item) => item.translationKey === article.translationKey) : [];
  if (translations.length > 1) {
    for (const translated of translations) {
      assert(html.includes(`hreflang="${getArticleLanguage(translated)}" href="${BASE_URL}${getArticlePath(translated)}"`), `${path} translation alternate is missing`);
    }
  } else {
    assert(!/rel="alternate"[^>]*hreflang=/.test(html), `${path} has an incorrect language alternate`);
  }
  if (article.cta) {
    assert(html.includes(`href="${article.cta.href}"`), `${path} article CTA link is missing`);
    assert(html.includes(article.cta.label), `${path} article CTA label is missing`);
  }
  for (const other of blogArticles.filter((item) => getArticleLanguage(item) !== lang)) {
    assert(!html.includes(`<a href="${getArticlePath(other)}">${other.title}</a>`), `${path} links a different-language related guide`);
  }
  assert(occurrences(html, 'type="application/ld+json"') === 1, `${article.slug} has conflicting structured data blocks`);
  await access(join(rootDir, 'public', article.image));
}

for (const page of seoLandingPages) {
  const html = await readFile(join(distDir, page.slug, 'index.html'), 'utf8');
  assert(html.includes(`<h1>${page.title}</h1>`), `${page.slug} visible H1 is missing`);
  assertSingleLocalizedH1(html, page.slug);
  assert(html.includes(`rel="canonical" href="${BASE_URL}/${page.slug}"`), `${page.slug} canonical is missing`);
  assert(html.includes('id="seo-static"'), `${page.slug} static content is missing`);
  assert(html.includes('/auth?mode=register'), `${page.slug} registration CTA is missing`);
  assert(occurrences(html, 'type="application/ld+json"') === 1, `${page.slug} has conflicting structured data blocks`);
  const alternates = getAlternatesForTurkishPath(`/${page.slug}`);
  if (alternates) {
    assert(html.includes(`hreflang="en" href="${BASE_URL}${alternates.en}"`), `${page.slug} reciprocal English alternate is missing`);
    assert(html.includes(`hreflang="es" href="${BASE_URL}${alternates.es}"`), `${page.slug} reciprocal Spanish alternate is missing`);
  }
}

for (const lang of ['tr', 'en', 'es']) {
  const path = getBlogPath(lang);
  const copy = getBlogCopy(lang);
  const html = await readFile(join(distDir, path.slice(1), 'index.html'), 'utf8');
  assert(html.includes(`<html lang="${lang}">`), `${path} language is missing`);
  assert(html.includes(`<h1>${copy.heading}</h1>`), `${path} H1 is missing`);
  assertSingleLocalizedH1(html, path, lang);
  assert(html.includes(`rel="canonical" href="${BASE_URL}${path}"`), `${path} canonical is missing`);
  assert(html.includes(`property="og:locale" content="${lang === 'tr' ? 'tr_TR' : lang === 'en' ? 'en_US' : 'es_ES'}"`), `${path} Open Graph locale is incorrect`);
  assert(html.includes(`"@type":"Blog"`), `${path} Blog schema is missing`);
  assert(html.includes(`"inLanguage":"${copy.locale}"`), `${path} Blog schema language is incorrect`);
  for (const alt of ['tr', 'en', 'es']) assert(html.includes(`hreflang="${alt}" href="${BASE_URL}${getBlogPath(alt)}"`), `${path} ${alt} alternate is missing`);
  for (const article of blogArticles.filter((item) => getArticleLanguage(item) === lang)) {
    assert(html.includes(`href="${getArticlePath(article)}"`), `${path} article link is missing`);
  }
}

const editorialHtml = await readFile(join(distDir, 'editorial-policy', 'index.html'), 'utf8');
assert(editorialHtml.includes('<h1>Yayın ilkelerimiz</h1>'), 'editorial policy H1 is missing');
assertSingleLocalizedH1(editorialHtml, 'editorial-policy');
assert(editorialHtml.includes(`${BASE_URL}/editorial-policy`), 'editorial policy canonical is missing');
assert(editorialHtml.includes('/kurucu-tolga-deveci'), 'editorial policy founder link is missing');

const pricingRoutes = [['fiyatlandirma', 'tr', '0 TL'], ['en/pricing', 'en', '$0'], ['es/precios', 'es', '0 €']];
for (const [route, lang, price] of pricingRoutes) {
  const html = await readFile(join(distDir, route, 'index.html'), 'utf8');
  assert(html.includes(`<html lang="${lang}">`), `${route} document language is missing`);
  assert(html.includes(price), `${route} visible price is missing`);
  assert(html.includes('"@type":"FAQPage"'), `${route} FAQ schema is missing`);
  assert(html.includes('"isAccessibleForFree":true'), `${route} free flag is missing`);
  assert(html.includes('"price":"0"'), `${route} zero-price offer is missing`);
  assert(html.includes(`hreflang="tr" href="${BASE_URL}/fiyatlandirma"`), `${route} Turkish alternate is missing`);
  assert(html.includes(`rel="canonical" href="${BASE_URL}/${route}"`), `${route} canonical is missing`);
  assert(html.includes('Full Balance Pro') && html.includes('"price":"4.99"') && html.includes('"price":"29.99"'), `${route} Pro plan is missing`);
  assert(html.includes(refundAlternates[lang]), `${route} refund policy link is missing`);
  for (const forbidden of ['Her zaman.', 'Always.', 'Siempre.', 'premium duvarı yok', 'no paywall', 'sin muro de pago']) assert(!html.includes(forbidden), `${route} still promises "${forbidden}"`);
}

for (const page of refundPages) {
  const html = await readFile(join(distDir, page.path.slice(1), 'index.html'), 'utf8');
  assert(html.includes(`<html lang="${page.lang}">`), `${page.path} document language is missing`);
  assert(html.includes(`rel="canonical" href="${BASE_URL}${page.path}"`), `${page.path} canonical is missing`);
  assertSingleLocalizedH1(html, page.path, page.lang);
  assert(html.includes('Paddle') && html.includes('info@fullbalance.app') && html.includes('14'), `${page.path} refund terms are missing`);
  for (const [alt, path] of Object.entries(refundAlternates)) assert(html.includes(`hreflang="${alt}" href="${BASE_URL}${path}"`), `${page.path} ${alt} alternate is missing`);
  assert(occurrences(html, 'type="application/ld+json"') === 1, `${page.path} has conflicting structured data blocks`);
}

const founderRoutes = [
  ['kurucu-tolga-deveci', 'tr', 'Tolga Deveci — Full Balance Kurucusu ve Geliştiricisi'],
  ['en/founder-tolga-deveci', 'en', 'Tolga Deveci — Founder and Developer of Full Balance'],
  ['es/fundador-tolga-deveci', 'es', 'Tolga Deveci — Fundador y Desarrollador de Full Balance'],
];

for (const [route, lang, title] of founderRoutes) {
  const html = await readFile(join(distDir, route, 'index.html'), 'utf8');
  assert(html.includes(`<html lang="${lang}">`), `${route} document language is missing`);
  assert(html.includes(`<title>${title}</title>`), `${route} title is missing`);
  assert(html.includes('<h1>Tolga Deveci</h1>'), `${route} visible founder H1 is missing`);
  assertSingleLocalizedH1(html, route, lang);
  assert(html.includes('"@type":"ProfilePage"'), `${route} ProfilePage schema is missing`);
  assert(html.includes('"@type":"Person"'), `${route} Person schema is missing`);
  assert(html.includes('"founder":{"@id":"https://fullbalance.app/#tolga-deveci"}'), `${route} organization founder relationship is missing`);
  assert(html.includes('"creator":{"@id":"https://fullbalance.app/#tolga-deveci"}'), `${route} application creator relationship is missing`);
  assert(html.includes(`hreflang="tr" href="${BASE_URL}/kurucu-tolga-deveci"`), `${route} Turkish alternate is missing`);
  assert(html.includes(`hreflang="en" href="${BASE_URL}/en/founder-tolga-deveci"`), `${route} English alternate is missing`);
  assert(html.includes(`hreflang="es" href="${BASE_URL}/es/fundador-tolga-deveci"`), `${route} Spanish alternate is missing`);
  assert(occurrences(html, 'type="application/ld+json"') === 1, `${route} has conflicting structured data blocks`);
}

for (const page of internationalSeoPages) {
  const html = await readFile(join(distDir, page.path.replace(/^\//, ''), 'index.html'), 'utf8');
  assert(html.includes(`<html lang="${page.lang}">`), `${page.path} document language is missing`);
  assert(html.includes(`<h1>${page.title} ${page.accent}</h1>`), `${page.path} visible H1 is missing`);
  assertSingleLocalizedH1(html, page.path, page.lang);
  assert(html.includes(`property="og:locale" content="${page.lang === 'es' ? 'es_ES' : 'en_US'}"`), `${page.path} Open Graph locale is incorrect`);
  assert(html.includes(`rel="canonical" href="${BASE_URL}${page.path}"`), `${page.path} canonical is missing`);
  assert(html.includes(`hreflang="en" href="${BASE_URL}${page.alternates.en}"`), `${page.path} English alternate is missing`);
  assert(html.includes(`hreflang="es" href="${BASE_URL}${page.alternates.es}"`), `${page.path} Spanish alternate is missing`);
  assert(html.includes(`hreflang="tr" href="${BASE_URL}${page.alternates.tr}"`), `${page.path} Turkish alternate is missing`);
  assert(html.includes('id="seo-static"'), `${page.path} static content is missing`);
  assert(html.includes(`lang=${page.lang}`), `${page.path} localized registration CTA is missing`);
  assert(occurrences(html, 'type="application/ld+json"') === 1, `${page.path} has conflicting structured data blocks`);
}

for (const page of alternativePages) {
  const html = await readFile(join(distDir, page.path.replace(/^\//, ''), 'index.html'), 'utf8');
  assert(html.includes(`<html lang="${page.lang}">`), `${page.path} document language is missing`);
  assertSingleLocalizedH1(html, page.path, page.lang);
  assert(html.includes(`rel="canonical" href="${BASE_URL}${page.path}"`), `${page.path} canonical is missing`);
  for (const lang of ['tr', 'en', 'es']) assert(html.includes(`hreflang="${lang}" href="${BASE_URL}${page.alternates[lang]}"`), `${page.path} ${lang} alternate is missing`);
  assert(html.includes(`/auth?mode=register&amp;lang=${page.lang}`), `${page.path} registration CTA is missing`);
  assert(html.includes('"@type":"FAQPage"'), `${page.path} FAQ schema is missing`);
  assert(occurrences(html, 'type="application/ld+json"') === 1, `${page.path} has conflicting structured data blocks`);
  assert(page.appPrice && html.includes('rel="nofollow noopener"'), `${page.path} must show the sourced App Store price`);
  // The CSP allows no inline scripts, so an inline <script> here would silently not run.
  assert(!/<script>/.test(html), `${page.path} has an inline script the CSP will block`);
  assert(html.includes('<script src="/acquisition-capture.js"></script>'), `${page.path} must capture the visit source`);
}

const sitemap = await readFile(join(rootDir, 'public', 'sitemap.xml'), 'utf8');
for (const page of reviewPages) {
  const html = await readFile(join(distDir, page.path.slice(1), 'index.html'), 'utf8');
  assert(html.includes(`rel="canonical" href="${BASE_URL}${page.path}"`), 'Review canonical missing');
  assertSingleLocalizedH1(html, page.path, page.lang);
  assert(!html.includes('aggregateRating'), 'Reviews must not invent an aggregate rating');
}
for (const [path] of publicPages) {
  assert(sitemap.includes(`<loc>${BASE_URL}${path}</loc>`), `${path} is missing from sitemap.xml`);
}

console.log(`Verified ${blogArticles.length + seoLandingPages.length + internationalSeoPages.length + founderRoutes.length + 4 + refundPages.length + alternativePages.length} static SEO pages and ${publicPages.length} sitemap URLs.`);
