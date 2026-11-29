import { describe, expect, it } from 'vitest';
import { buildEmail, dueStage, unsubscribePage } from '../supabase/functions/send-lifecycle-email/lifecycleEmail.js';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse('2026-12-01T07:00:00Z');
const member = (overrides = {}) => ({
  email: 'member@example.com',
  name: 'Ayşe Kaya',
  app_language: 'tr',
  email_reminders: true,
  email_lifecycle_sent: [],
  created_at: new Date(now - 2.5 * DAY).toISOString(),
  ...overrides,
});

describe('lifecycle email selection', () => {
  it('sends nothing without an explicit opt-in', () => {
    expect(dueStage(member({ email_reminders: null }), now)).toBeNull();
    expect(dueStage(member({ email_reminders: false }), now)).toBeNull();
    expect(dueStage(member({ email: null }), now)).toBeNull();
  });

  it('sends each stage once inside its window', () => {
    expect(dueStage(member(), now)).toBe('d2');
    expect(dueStage(member({ email_lifecycle_sent: ['d2'] }), now)).toBeNull();
    expect(dueStage(member({ created_at: new Date(now - 1.5 * DAY).toISOString() }), now)).toBeNull();
    expect(dueStage(member({ created_at: new Date(now - 7.2 * DAY).toISOString(), email_lifecycle_sent: ['d2'] }), now)).toBe('d7');
    expect(dueStage(member({ created_at: new Date(now - 12 * DAY).toISOString() }), now)).toBeNull();
  });
});

describe('lifecycle email content', () => {
  it('is localized, personal and always carries the unsubscribe link', () => {
    const unsub = 'https://example.supabase.co/functions/v1/send-lifecycle-email?t=abc&l=tr';
    const tr = buildEmail(member(), 'd2', unsub);
    expect(tr.subject).toBe('İlk antrenmanın 10 dakika');
    expect(tr.text).toContain('Merhaba Ayşe,');
    expect(tr.text).toContain(unsub);
    expect(tr.html).toContain(unsub.replace(/&/g, '&amp;'));
    expect(tr.html).toContain('utm_campaign=d2');

    const en = buildEmail(member({ app_language: 'en', name: '' }), 'd7', unsub);
    expect(en.subject).toBe('One week in: your plan is waiting');
    expect(en.text).toContain('Hi there,');

    const fallback = buildEmail(member({ app_language: 'de' }), 'd2', unsub);
    expect(fallback.lang).toBe('en');
  });

  it('escapes member names in the HTML', () => {
    const email = buildEmail(member({ name: '<b>Ali</b>' }), 'd2', 'https://x.test/u');
    expect(email.html).not.toContain('<b>Ali');
  });

  it('renders a localized unsubscribe confirmation', () => {
    expect(unsubscribePage('es', true)).toContain('Recordatorios desactivados');
    expect(unsubscribePage('tr', false)).toContain('geçersiz');
  });
});
