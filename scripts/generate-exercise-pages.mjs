// Writes the public Turkish exercise library into dist/: /hareketler and one
// standalone page per exercise (/hareketler/<slug>). Standalone HTML like /press:
// no app bundle, so it loads instantly and crawlers read everything at once.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISE_LIBRARY, LIBRARY_GROUPS, LIBRARY_PATH } from '../src/data/exerciseLibrary.js';
import { BASE_URL } from './seo-routes.mjs';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const distDir = join(rootDir, 'dist');

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const groupLabel = (key) => LIBRARY_GROUPS.find((group) => group.key === key)?.label || '';
const lowerList = (items) => items.map((item) => item.toLocaleLowerCase('tr'));
const joinTr = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ve ${items.at(-1)}`);

const STYLE = `:root{--bg:#07081a;--card:#0f1229;--line:#232849;--text:#e2e8f0;--muted:#94a3b8;--accent:#ff8a1f;--sky:#38bdf8}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:820px;margin:0 auto;padding:28px 16px 64px}
a{color:var(--sky)}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:.02em;color:#fff;text-decoration:none}
.brand img{width:28px;height:29px}
.brand b{color:var(--sky)}
.crumbs{margin-top:22px;font-size:13px;color:var(--muted)}
.crumbs a{color:var(--muted)}
h1{font-size:clamp(28px,6vw,40px);line-height:1.12;margin:10px 0 12px;color:#fff}
h2{font-size:21px;margin:34px 0 10px;color:#fff}
.lead{font-size:18px;color:#cbd5e1}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 4px;padding:0;list-style:none}
.tags li{margin:0;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px 12px;font-size:14px}
video{width:100%;max-width:420px;display:block;border-radius:18px;border:1px solid var(--line);background:#000;margin-top:18px}
ol,ul{padding-left:22px}
li{margin:7px 0}
.tip{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:12px;padding:12px 16px;margin-top:18px}
.cta{margin-top:34px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px}
.cta p{margin:0 0 12px}
.btn{display:inline-block;background:var(--accent);color:#111;font-weight:800;text-decoration:none;padding:12px 18px;border-radius:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;padding:0;list-style:none}
.grid li{margin:0}
.grid a{display:block;height:100%;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;color:var(--text);text-decoration:none}
.grid a:hover{border-color:var(--sky)}
.grid small{display:block;color:var(--muted)}
.note{color:var(--muted);font-size:14px}
footer{margin-top:48px;border-top:1px solid var(--line);padding-top:16px;font-size:14px;color:var(--muted)}`;

function page({ path, title, description, body, ld, ogImage }) {
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${BASE_URL}${path}">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=6">
<meta name="theme-color" content="#07081a">
<meta property="og:type" content="article">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="Full Balance">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${BASE_URL}${path}">
<meta property="og:image" content="${esc(ogImage || `${BASE_URL}/og/full-balance-og-tr.png?v=2`)}">
<meta name="twitter:card" content="summary_large_image">
${ld.map(jsonLd).join('\n')}
<style>${STYLE}</style>
</head>
<body>
<main>
  <div class="top">
    <a class="brand" href="/"><img src="/press/full-balance-mark.svg" alt="" width="28" height="29"><span>FULL <b>BALANCE</b></span></a>
    <a href="/onboarding">Ücretsiz plan</a>
  </div>
${body}
  <footer>
    <p>Full Balance; kişisel antrenman ve beslenme planı hazırlayan, tamamen ücretsiz bir uygulamadır. Abonelik, kredi kartı ve reklam yok.</p>
    <p><a href="/">Ana sayfa</a> · <a href="${LIBRARY_PATH}">Hareket kütüphanesi</a> · <a href="/evde-spor-programi">Evde spor programı</a> · <a href="/antrenman-programi">Antrenman programı</a> · <a href="/privacy">Gizlilik</a></p>
  </footer>
</main>
</body>
</html>
`;
}

function setGuidance(item) {
  if (item.isHold) {
    return 'Yeni başlıyorsan 3 set, 20–30 saniye ile başla. Form bozulmadan tutabildiğin süre arttıkça her hafta 5–10 saniye ekle.';
  }
  if (item.group === 'tum-vucut') {
    return 'Kondisyon için 30–40 saniye çalışma, 20–30 saniye dinlenme şeklinde 3–5 tur iyi bir başlangıçtır. Hız yerine temiz tekrarlara odaklan.';
  }
  if (item.difficulty === 'ileri') {
    return 'Bu hareket teknik ister: önce hafif ağırlıkla 3 set 6–8 tekrar yaparak formu oturt. Son 1–2 tekrar zor gelmeli ama form bozulmamalı.';
  }
  return 'Çoğu kişi için 3 set, 8–12 tekrar iyi bir başlangıçtır. Setler arasında 60–90 saniye dinlen. Son 2 tekrarı zorlanarak ama doğru formla yapabildiğin bir ağırlık seç.';
}

function exercisePage(item) {
  const muscles = lowerList(item.muscles);
  const name = item.name;
  const groupItems = EXERCISE_LIBRARY.filter((other) => other.group === item.group && other.slug !== item.slug);
  const related = [...groupItems.filter((other) => other.video), ...groupItems.filter((other) => !other.video)].slice(0, 6);
  const shortName = name.replace(/\s*\(.*\)$/, '');
  const titleBase = `${shortName} Nasıl Yapılır? Doğru Form ve Hatalar`;
  const title = [`${titleBase} | Full Balance`, titleBase, `${shortName} Nasıl Yapılır? Doğru Form`, `${shortName} Nasıl Yapılır?`]
    .find((candidate) => candidate.length <= 60) || `${shortName} Nasıl Yapılır?`;
  const description = `${name} nasıl yapılır: ${joinTr(muscles)} için adım adım doğru form, sık yapılan hatalar${item.video ? ', video anlatım' : ''} ve set-tekrar önerisi. Ücretsiz.`.slice(0, 160);
  const intro = `${name}, ${joinTr(muscles)} kaslarını çalıştıran ${item.difficulty} seviye bir harekettir. Aşağıda adım adım doğru formu, en sık yapılan hataları${item.video ? ' ve kısa video anlatımını' : ''} bulabilirsin.`;
  const path = item.path;

  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: `${name} nasıl yapılır?`,
      description: intro,
      inLanguage: 'tr',
      ...(item.video ? { image: item.video.poster } : {}),
      step: item.steps.map((text, index) => ({ '@type': 'HowToStep', position: index + 1, text })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Full Balance', item: `${BASE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Hareket kütüphanesi', item: `${BASE_URL}${LIBRARY_PATH}` },
        { '@type': 'ListItem', position: 3, name, item: `${BASE_URL}${path}` },
      ],
    },
  ];
  if (item.video) {
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name: `${name} nasıl yapılır? Doğru form`,
      description: `${name} hareketinin doğru formu: ${item.steps[0]}`,
      thumbnailUrl: [item.video.poster],
      contentUrl: item.video.mp4,
      uploadDate: '2026-10-01T00:00:00+03:00',
      inLanguage: 'tr',
    });
  }

  const body = `
  <nav class="crumbs"><a href="/">Ana sayfa</a> › <a href="${LIBRARY_PATH}">Hareketler</a> › <a href="${LIBRARY_PATH}#${item.group}">${esc(groupLabel(item.group))}</a></nav>
  <article>
    <h1>${esc(name)} nasıl yapılır?</h1>
    <p class="lead">${esc(intro)}</p>
    <ul class="tags">${item.muscles.map((muscle) => `<li>${esc(muscle)}</li>`).join('')}<li>Seviye: ${esc(item.difficulty)}</li></ul>
    ${item.video ? `<video controls muted playsinline loop preload="none" poster="${esc(item.video.poster)}" width="420" height="420"><source src="${esc(item.video.mp4)}" type="video/mp4"></video>` : ''}
    <h2>Adım adım doğru form</h2>
    <ol>${item.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
    ${item.tip ? `<p class="tip"><strong>Püf noktası:</strong> ${esc(item.tip)}</p>` : ''}
    ${item.mistakes.length ? `<h2>Sık yapılan hatalar</h2><ul>${item.mistakes.map((mistake) => `<li>${esc(mistake)}</li>`).join('')}</ul>` : ''}
    <h2>Kaç set, kaç tekrar?</h2>
    <p>${esc(setGuidance(item))}</p>
    <h2>Hangi kasları çalıştırır?</h2>
    <p>${esc(name)} esas olarak ${esc(joinTr(muscles))} kaslarını çalıştırır. Dengeli bir program için aynı hafta içinde ${esc(groupLabel(item.group).toLocaleLowerCase('tr'))} dışındaki kas gruplarını da çalıştıran hareketlerle birlikte kullan.</p>
    <p class="note">Ağrı, baş dönmesi veya eklemde batma hissedersen hareketi bırak. Sakatlığın ya da kalp, tansiyon gibi bir rahatsızlığın varsa başlamadan önce doktoruna danış.</p>
    <div class="cta">
      <p><strong>Bu hareketi kendi programında kullan.</strong> Full Balance; hedefine, seviyene ve elindeki ekipmana göre haftalık antrenman ve beslenme planını ücretsiz hazırlar, setlerini ve dinlenmeni sayar.</p>
      <a class="btn" href="/onboarding">Ücretsiz planımı oluştur</a>
    </div>
    ${related.length ? `<h2>Benzer hareketler</h2><ul class="grid">${related.map((other) => `<li><a href="${other.path}">${esc(other.name)}<small>${esc(other.muscles.join(', '))}${other.video ? ' · video' : ''}</small></a></li>`).join('')}</ul>` : ''}
  </article>`;

  return page({ path, title, description, body, ld, ogImage: item.video?.poster });
}

function indexPage() {
  const title = 'Hareket Kütüphanesi: Egzersiz Nasıl Yapılır | Full Balance';
  const description = `${EXERCISE_LIBRARY.length} egzersizin doğru formu, çalışan kaslar ve sık yapılan hatalar. ${EXERCISE_LIBRARY.filter((item) => item.video).length} harekette video anlatım. Göğüs, sırt, bacak, omuz, kol ve karın.`;
  const sections = LIBRARY_GROUPS.map((group) => {
    const items = EXERCISE_LIBRARY.filter((item) => item.group === group.key);
    if (!items.length) return '';
    return `<h2 id="${group.key}">${esc(group.label)} hareketleri</h2>
    <ul class="grid">${items.map((item) => `<li><a href="${item.path}">${esc(item.name)}<small>${esc(item.muscles.join(', '))}${item.video ? ' · video' : ''}</small></a></li>`).join('')}</ul>`;
  }).join('\n');
  const body = `
  <nav class="crumbs"><a href="/">Ana sayfa</a> › Hareketler</nav>
  <h1>Hareket kütüphanesi</h1>
  <p class="lead">Antrenman programlarımızdaki ${EXERCISE_LIBRARY.length} hareketin doğru formu, çalıştırdığı kaslar ve en sık yapılan hataları. Videolu anlatımlar uygulamadaki teknik videoların aynısıdır.</p>
  <p>${LIBRARY_GROUPS.map((group) => `<a href="#${group.key}">${esc(group.label)}</a>`).join(' · ')}</p>
  ${sections}
  <div class="cta">
    <p><strong>Hangi hareketleri, kaç set yapacağını bilmiyor musun?</strong> Full Balance hedefine ve ekipmanına göre haftalık programını ücretsiz hazırlar.</p>
    <a class="btn" href="/onboarding">Ücretsiz planımı oluştur</a>
  </div>`;
  const ld = [{
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Hareket kütüphanesi',
    url: `${BASE_URL}${LIBRARY_PATH}`,
    inLanguage: 'tr',
    hasPart: EXERCISE_LIBRARY.map((item) => ({ '@type': 'WebPage', name: `${item.name} nasıl yapılır?`, url: `${BASE_URL}${item.path}` })),
  }];
  return page({ path: LIBRARY_PATH, title, description, body, ld });
}

export async function writeExercisePages() {
  const files = [[LIBRARY_PATH, indexPage()], ...EXERCISE_LIBRARY.map((item) => [item.path, exercisePage(item)])];
  for (const [path, html] of files) {
    const dir = join(distDir, path);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), html);
  }
  return files.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const count = await writeExercisePages();
  console.log(`Generated ${count} exercise library pages.`);
}
