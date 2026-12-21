import { describe, expect, it } from 'vitest';
import { htmlToMarkdown } from './generate-markdown.mjs';

describe('htmlToMarkdown', () => {
  it('keeps headings, paragraphs, lists, links and tables readable', () => {
    const md = htmlToMarkdown(`<h1>Şınav nasıl yapılır?</h1><p>Göğüs &amp; triceps.</p><ol><li>Elleri koy</li></ol>
      <p><a href="/hareketler">Kütüphane</a></p><script>bad()</script>
      <table><tr><th>Gün</th><th>Egzersizler</th></tr><tr><td>Pazartesi</td><td><ul><li>Squat: 2 set</li><li>Plank</li></ul></td></tr></table>`);
    expect(md).toContain('# Şınav nasıl yapılır?');
    expect(md).toContain('Göğüs & triceps.');
    expect(md).toContain('- Elleri koy');
    expect(md).toContain('[Kütüphane](https://fullbalance.app/hareketler)');
    expect(md).toContain('| Gün | Egzersizler |');
    expect(md).toContain('| Pazartesi | Squat: 2 set; Plank |');
    expect(md).not.toContain('bad()');
    expect(md).not.toMatch(/^- Squat/m);
  });
});
