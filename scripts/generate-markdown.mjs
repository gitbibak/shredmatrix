// Writes a Markdown copy of every public page (`/path` → `/path.md`) and links it
// from the HTML head with rel="alternate" type="text/markdown". AI assistants and
// agents read plain text far more reliably than a React page; the Markdown is
// built from the same prerendered content crawlers already get.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, publicPages } from './seo-routes.mjs';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const distDir = join(rootDir, 'dist');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
const decode = (text) => text
  .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (match, code) => {
    if (code[0] === '#') {
      const value = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });

const inline = (html) => decode(html
  .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => {
    const label = text.replace(/<small\b[^>]*>/gi, ' — ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!label) return '';
    const url = href.startsWith('/') ? `${BASE_URL}${href}` : href;
    return `[${label}](${url})`;
  })
  .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]+>/g, ''))
  .replace(/\s+/g, ' ')
  .trim();

/** Small HTML → Markdown converter for our own prerendered markup (headings, paragraphs, lists, tables). */
export function htmlToMarkdown(html) {
  const out = [];
  const body = html
    .replace(/<(script|style|svg|noscript|video|picture|template)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<img\b[^>]*>/gi, '');
  const blocks = body.match(/<(h[1-4]|p|li|tr|blockquote)\b[^>]*>[\s\S]*?<\/\1>/gi) || [];
  let lastWasRow = false;
  for (const block of blocks) {
    const tag = block.match(/^<(\w+)/)[1].toLowerCase();
    const inner = block.replace(/^<[^>]+>/, '').replace(/<\/\w+>$/, '');
    if (tag === 'tr') {
      const cells = [...inner.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((cell) => {
        const items = cell[1].match(/<li\b[^>]*>[\s\S]*?<\/li>/gi);
        return (items ? items.map((item) => inline(item)).join('; ') : inline(cell[1])).replace(/\|/g, '\\|');
      });
      if (!cells.length) continue;
      if (!lastWasRow) out.push('');
      out.push(`| ${cells.join(' | ')} |`);
      if (!lastWasRow) out.push(`|${cells.map(() => ' --- ').join('|')}|`);
      lastWasRow = true;
      continue;
    }
    lastWasRow = false;
    // List items inside table cells are already in the row above.
    if (tag === 'li' && /<\/?t[dh]\b/i.test(block)) continue;
    const text = inline(inner);
    if (!text) continue;
    if (tag.startsWith('h')) out.push('', `${'#'.repeat(Number(tag[1]))} ${text}`, '');
    else if (tag === 'li') out.push(`- ${text}`);
    else if (tag === 'blockquote') out.push(`> ${text}`);
    else out.push('', text, '');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function contentOf(html) {
  const seo = html.match(/<div id="seo-static"[^>]*>([\s\S]*?)<\/div>\s*<div id="root">/);
  if (seo) return seo[1];
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/);
  return main ? main[1] : html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/)?.[1] || '';
}

function htmlFile(path) {
  if (path === '/') return join(distDir, 'index.html');
  const nested = join(distDir, path, 'index.html');
  if (existsSync(nested)) return nested;
  const flat = join(distDir, `${path}.html`);
  return existsSync(flat) ? flat : null;
}

export async function writeMarkdownCopies() {
  let count = 0;
  for (const [path] of publicPages) {
    const file = htmlFile(path);
    if (!file) continue;
    let html = await readFile(file, 'utf8');
    const title = decode(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').trim();
    const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] || '').trim();
    const body = htmlToMarkdown(contentOf(html));
    if (body.length < 200) continue;
    const mdPath = path === '/' ? '/index.md' : `${path}.md`;
    const markdown = `---\ntitle: ${JSON.stringify(title)}\nurl: ${BASE_URL}${path}\n${description ? `description: ${JSON.stringify(description)}\n` : ''}---\n\n${/^# /m.test(body) ? '' : `# ${title}\n\n`}${body}\n`;
    await writeFile(join(distDir, mdPath), markdown);
    const link = `<link rel="alternate" type="text/markdown" href="${mdPath}">`;
    if (!html.includes(link)) {
      html = html.replace('</head>', `${link}\n</head>`);
      await writeFile(file, html);
    }
    count += 1;
  }
  return count;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const count = await writeMarkdownCopies();
  console.log(`Generated ${count} Markdown page copies.`);
}
