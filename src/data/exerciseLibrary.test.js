import { describe, expect, it } from 'vitest';
import { EXERCISE_LIBRARY, LIBRARY_GROUPS, slugify } from './exerciseLibrary';

describe('public exercise library', () => {
  it('publishes one page per movement with unique, ascii slugs', () => {
    expect(EXERCISE_LIBRARY.length).toBeGreaterThan(100);
    const slugs = EXERCISE_LIBRARY.map((item) => item.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    slugs.forEach((slug) => expect(slug).toMatch(/^[a-z0-9-]+-nasil-yapilir$/));
  });

  it('merges synonyms and keeps every item in a known group with steps', () => {
    const groups = new Set(LIBRARY_GROUPS.map((group) => group.key));
    EXERCISE_LIBRARY.forEach((item) => {
      expect(groups.has(item.group)).toBe(true);
      expect(item.steps.length).toBeGreaterThan(1);
    });
    const pushUps = EXERCISE_LIBRARY.filter((item) => item.aliases.includes('şınav') || item.aliases.includes('push-up'));
    expect(pushUps).toHaveLength(1);
    expect(pushUps[0].name).toBe('Şınav (Push-up)');
    expect(pushUps[0].video?.mp4).toMatch(/^https:\/\/media\.fullbalance\.app\/v1\/tr\/.+\.mp4$/);
  });

  it('transliterates Turkish letters in slugs', () => {
    expect(slugify('Çömelme Şınav Ölü Çekiş')).toBe('comelme-sinav-olu-cekis');
  });
});
