// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { refundAlternates, refundPages } from './refundPages';
import { pricingPages } from './pricingPages';
import { publicPages } from '../../scripts/seo-routes.mjs';

describe('refund policy and pricing pages', () => {
  it('publishes the refund policy in three languages with Paddle, 14 days, cancellation and contact', () => {
    expect(refundPages.map((page) => page.path)).toEqual(['/iade-politikasi', '/en/refund-policy', '/es/politica-de-reembolso']);
    for (const page of refundPages) {
      const text = page.sections.map(([title, body]) => `${title} ${body}`).join(' ');
      expect(text).toContain('Paddle');
      expect(text).toContain('14');
      expect(text).toContain('info@fullbalance.app');
      expect(text).toMatch(/Profil|Profile|Perfil/);
      expect(page.description.length).toBeLessThanOrEqual(170);
    }
  });

  it('lists pricing and refund pages in the sitemap routes and the static verifier', () => {
    const paths = publicPages.map(([path]) => path);
    for (const path of [...Object.values(refundAlternates), '/fiyatlandirma', '/en/pricing', '/es/precios']) expect(paths).toContain(path);
    const verifier = readFileSync(resolve('scripts/verify-static-seo.mjs'), 'utf8');
    expect(verifier).toContain('for (const page of refundPages)');
    expect(verifier).toContain('rel="canonical" href="${BASE_URL}${page.path}"');
    expect(verifier).toContain('rel="canonical" href="${BASE_URL}/${route}"');
  });

  it('pricing pages show Free and Pro, the founding-member note and never promise there is no paid plan', () => {
    for (const page of pricingPages) {
      expect(page.plans.proItems).toHaveLength(3);
      expect(page.plans.founder).toBeTruthy();
      expect(page.plans.coreFree).toBeTruthy();
      expect(page.refundHref).toBe(refundAlternates[page.lang]);
      const text = JSON.stringify(page);
      expect(text).not.toMatch(/Her zaman\.|Always\.|Siempre\.|premium duvarı yok|no paywall|sin muro de pago|ödeme ekranı yoktur|There is no checkout|No hay pantalla de pago/);
    }
  });
});
