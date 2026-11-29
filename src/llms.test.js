import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const llmsText = readFileSync(resolve('public/llms.txt'), 'utf8');
const llmsGenerator = readFileSync(resolve('scripts/generate-llms.mjs'), 'utf8');

describe('LLM discovery document', () => {
  it('prioritizes international entry points and the verified home-plan distinction', () => {
    expect(llmsText).toContain('English entry: https://fullbalance.app/en/');
    expect(llmsText).toContain('Spanish entry: https://fullbalance.app/es/');
    expect(llmsText).toContain('no-equipment home, basic home-equipment and gym plans');
  });

  it('describes the free plan and optional Pro without promising there is no paid tier', () => {
    // public/llms.txt is regenerated on build; the generator is the source of truth.
    expect(llmsGenerator).toContain('Optional Full Balance Pro (4.99 USD a month or 29.99 USD a year');
    expect(llmsGenerator).toContain('core features (personal plan, workouts, nutrition plan, tracking) stay free');
    expect(llmsGenerator).not.toContain('no premium wall');
  });
});
