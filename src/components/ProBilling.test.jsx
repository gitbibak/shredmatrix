import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageContext';
import { proCopy, PRO_PRICES } from '../i18n/proCopy';

const mocks = vi.hoisted(() => ({
  flags: { enabled: false },
  row: null,
  openProCheckout: vi.fn(),
  advancePhase: vi.fn(),
}));

vi.mock('../lib/billing', () => ({
  isBillingEnabled: () => mocks.flags.enabled,
  onCheckoutEvent: () => () => {},
  openProCheckout: mocks.openProCheckout,
  loadPaddle: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  isSupabaseReady: () => true,
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'user-1', email: 'member@example.com' } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mocks.row, error: null }) }) }) }),
  },
}));

vi.mock('../lib/dataService', () => ({
  getWorkoutLogs: async () => [],
  getWaterHistory: async () => [],
  getProgress: async () => [],
  getSleep: async () => [],
}));

vi.mock('../data/adaptiveEngine', () => ({
  analyzeProgress: async () => ({
    shouldChange: false, reason: 'none', currentPhase: 0, suggestedPhase: 1, programAgeWeeks: 2, phaseWeeksLeft: 6,
    weightTrend: 'stable', measureTrend: 'stable', summary: { weightChange: 0, fatChange: 0, measureChange: 0 }, tips: [],
  }),
  advancePhase: mocks.advancePhase,
}));

vi.mock('../data/planGenerator', () => ({ regeneratePlanWithPhase: (plan) => plan }));

const { resetEntitlement, toEntitlement, describePlan } = await import('../lib/entitlement');
const { default: MonthlyReport } = await import('./MonthlyReport');
const { default: ProgramAdvisor } = await import('./ProgramAdvisor');
const { default: UpgradeSheet, UpgradeButton } = await import('./UpgradeSheet');
const { default: PricingPage } = await import('./PricingPage');
const { readBillingConfig, buildCheckoutOptions } = await vi.importActual('../lib/billing');

function renderWith(ui, { lang = 'tr', path = '/' } = {}) {
  localStorage.setItem('shredmatrix_lang', lang);
  return render(<MemoryRouter initialEntries={[path]}><LanguageProvider>{ui}</LanguageProvider></MemoryRouter>);
}

beforeEach(() => {
  mocks.flags.enabled = false;
  mocks.row = null;
  mocks.advancePhase.mockReset();
  resetEntitlement();
  document.querySelectorAll('script').forEach((script) => script.remove());
});

describe('billing feature flag', () => {
  it('needs all four Paddle variables', () => {
    const full = { VITE_PADDLE_CLIENT_TOKEN: 'live_x', VITE_PADDLE_ENVIRONMENT: 'production', VITE_PADDLE_PRO_MONTHLY_PRICE_ID: 'pri_m', VITE_PADDLE_PRO_YEARLY_PRICE_ID: 'pri_y' };
    expect(readBillingConfig(full).enabled).toBe(true);
    for (const key of Object.keys(full)) expect(readBillingConfig({ ...full, [key]: '' }).enabled).toBe(false);
    expect(readBillingConfig({ ...full, VITE_PADDLE_ENVIRONMENT: 'live' }).enabled).toBe(false);
    expect(readBillingConfig({}).enabled).toBe(false);
  });

  it('passes the member id as custom data and the email to checkout', () => {
    const options = buildCheckoutOptions('yearly', { id: 'user-1', email: 'a@example.com' }, 'es', { monthly: 'pri_m', yearly: 'pri_y' });
    expect(options).toMatchObject({ items: [{ priceId: 'pri_y', quantity: 1 }], customer: { email: 'a@example.com' }, customData: { supabase_user_id: 'user-1' }, settings: { displayMode: 'overlay', locale: 'es' } });
    expect(() => buildCheckoutOptions('monthly', null, 'tr', { monthly: 'pri_m', yearly: 'pri_y' })).toThrow('not_signed_in');
  });
});

describe('flag off: the app behaves exactly as before', () => {
  it('shows the full monthly report and no upgrade button', async () => {
    renderWith(<MonthlyReport plan={{ dailyCalories: 2000 }} />);
    await waitFor(() => expect(screen.getByText(/Aylık|Monthly/i)).toBeInTheDocument());
    expect(screen.queryByTestId('monthly-report-locked')).toBeNull();
    expect(screen.queryByRole('button', { name: /Pro’ya geç/ })).toBeNull();
  });

  it('lets anyone move to an advanced phase', async () => {
    renderWith(<ProgramAdvisor plan={{}} onPlanUpdate={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Manuel Değiştir/ }));
    fireEvent.click(screen.getByRole('button', { name: 'İleri' }));
    await waitFor(() => expect(mocks.advancePhase).toHaveBeenCalledWith(2));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders no upgrade button or sheet and loads no Paddle script', () => {
    const { container } = renderWith(<><UpgradeButton /><UpgradeSheet open onClose={() => {}} /></>);
    expect(container.querySelector('button')).toBeNull();
    expect(document.querySelector('script[src*="paddle"]')).toBeNull();
  });

  it('pricing page shows Free and Pro with Pro coming soon instead of a buy button', () => {
    renderWith(<PricingPage />, { path: '/en/pricing', lang: 'en' });
    expect(screen.getByText('Pro is coming soon.')).toBeInTheDocument();
    expect(screen.getByText('$4.99/month')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Upgrade to Pro/ })).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Refund policy' })[0]).toHaveAttribute('href', '/en/refund-policy');
  });
});

describe('flag on', () => {
  beforeEach(() => { mocks.flags.enabled = true; });

  it('free members see a locked monthly preview with an upgrade button that opens the sheet', async () => {
    renderWith(<MonthlyReport plan={{ dailyCalories: 2000 }} />);
    expect(await screen.findByTestId('monthly-report-locked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Pro’ya geç/ }));
    const dialog = screen.getByRole('dialog');
    proCopy.tr.benefits.forEach((benefit) => expect(within(dialog).getByText(benefit)).toBeInTheDocument());
  });

  it('founders keep the full report and advanced phases', async () => {
    mocks.row = { plan: 'founder' };
    renderWith(<MonthlyReport plan={{ dailyCalories: 2000 }} />);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    await waitFor(() => expect(screen.queryByTestId('monthly-report-locked')).toBeNull());
    expect(screen.queryByRole('button', { name: /Pro’ya geç/ })).toBeNull();
  });

  it('free members get an upgrade prompt instead of an advanced phase', async () => {
    renderWith(<ProgramAdvisor plan={{}} onPlanUpdate={() => {}} />);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    fireEvent.click(await screen.findByRole('button', { name: /Manuel Değiştir/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Orta' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(mocks.advancePhase).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Temel' }));
  });

  it.each(['tr', 'en', 'es'])('upgrade sheet copy is complete and honest in %s', (lang) => {
    renderWith(<UpgradeSheet open onClose={() => {}} language={lang} />, { lang });
    const dialog = screen.getByRole('dialog');
    const copy = proCopy[lang];
    expect(copy.benefits).toHaveLength(3);
    copy.benefits.forEach((benefit) => expect(within(dialog).getByText(benefit)).toBeInTheDocument());
    expect(dialog.textContent).toContain(PRO_PRICES.monthly);
    expect(dialog.textContent).toContain(PRO_PRICES.yearly);
    expect(dialog.textContent).toContain(copy.cancelAnytime);
    expect(dialog.textContent).toContain(copy.coreFree);
    expect(dialog.textContent).not.toMatch(/%|indirim|discount|descuento|limited time|son şans|última oportunidad/i);
  });

  it('pricing page offers the upgrade button once billing is on', () => {
    renderWith(<PricingPage />, { path: '/es/precios', lang: 'es' });
    expect(screen.getByRole('button', { name: /Pasar a Pro/ })).toBeInTheDocument();
    expect(screen.queryByText('Pro llegará pronto.')).toBeNull();
  });
});

describe('entitlement state', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  it('maps rows to plan state', () => {
    expect(toEntitlement(null, true, now)).toMatchObject({ plan: 'free', isPro: false, unlocked: false });
    expect(toEntitlement(null, false, now)).toMatchObject({ plan: 'free', unlocked: true });
    expect(toEntitlement({ plan: 'founder' }, true, now)).toMatchObject({ isPro: true, isFounder: true, unlocked: true });
    const ending = toEntitlement({ plan: 'pro', subscription_status: 'active', cancel_at_period_end: true, current_period_ends_at: '2026-12-20T00:00:00Z', paddle_subscription_id: 'sub_1' }, true, now);
    expect(ending.isPro).toBe(true);
    expect(describePlan(ending)).toEqual({ kind: 'ending', date: '2026-12-20T00:00:00Z' });
    expect(describePlan(toEntitlement({ plan: 'pro', subscription_status: 'active', current_period_ends_at: '2027-01-01' }, true, now))).toEqual({ kind: 'renews', date: '2027-01-01' });
    expect(describePlan(toEntitlement({ plan: 'founder' }, true, now))).toEqual({ kind: 'founder' });
    expect(toEntitlement({ plan: 'pro', subscription_status: 'paused' }, true, now).unlocked).toBe(false);
  });
});
