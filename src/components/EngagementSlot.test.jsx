import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EngagementSlot from './EngagementSlot';
import { submitSupportTicket } from '../lib/supportService';
import { trackEvent } from '../lib/analytics';
import { rememberAccountCreated } from '../lib/engagementAsks';

vi.mock('../lib/dataService', () => ({ getUserId: () => 'member-1', getProfile: vi.fn(() => Promise.resolve(null)), submitTestimonial: vi.fn() }));
vi.mock('../lib/supportService', () => ({ submitSupportTicket: vi.fn() }));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));
// Donations are switched off in production (SUPPORT_URL is empty); these tests
// keep the support behaviour covered in case it is ever turned back on.
vi.mock('../data/support', async (importOriginal) => {
  const actual = await importOriginal();
  const url = 'https://example.test/support';
  return { ...actual, SUPPORT_URL: url, isSupportEnabled: (value = url) => /^https:\/\/[^\s]+$/.test(value) };
});

describe('Today engagement slot', () => {
  beforeEach(() => {
    vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-10T10:00:00Z'));
    rememberAccountCreated('member-1', '2026-10-01T10:00:00Z');
    localStorage.setItem('fb_review_prompt:member-1', JSON.stringify({ submitted: true }));
  });
  afterEach(() => vi.useRealTimers());

  it('steps aside while the rating prompt is due', () => {
    localStorage.removeItem('fb_review_prompt:member-1');
    const { container } = render(<EngagementSlot lang="tr" />);
    expect(container).toBeEmptyDOMElement();
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('shows the monthly founder note once and records the ask', async () => {
    render(<EngagementSlot lang="tr" />);
    expect(screen.getByText('Kurucudan bir not')).toBeInTheDocument();
    await waitFor(() => expect(trackEvent).toHaveBeenCalledWith('engagement_ask_shown', { kind: 'founder_note', placement: 'today' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(screen.queryByText('Kurucudan bir not')).not.toBeInTheDocument();
    expect(trackEvent).toHaveBeenCalledWith('founder_note_action', { action: 'close', noteId: '2026-11' });
  });

  it('shows the note in one session only, then gives the next session to the support card', async () => {
    const { unmount } = render(<EngagementSlot lang="tr" />);
    expect(screen.getByText('Kurucudan bir not')).toBeInTheDocument();
    await waitFor(() => expect(trackEvent).toHaveBeenCalledWith('engagement_ask_shown', { kind: 'founder_note', placement: 'today' }));
    unmount();
    sessionStorage.clear();
    render(<EngagementSlot lang="tr" />);
    expect(screen.queryByText('Kurucudan bir not')).not.toBeInTheDocument();
    expect(screen.getByText('Bir protein shake ısmarla')).toBeInTheDocument();
  });

  it('turns an idea into an idea ticket', async () => {
    submitSupportTicket.mockResolvedValue({ ok: true });
    render(<EngagementSlot lang="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Share an idea' }));
    fireEvent.change(screen.getByPlaceholderText('E.g. Add music to workouts'), { target: { value: 'A dark mode timer for evening sessions' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Thanks! Your idea reached me.')).toBeInTheDocument();
    expect(submitSupportTicket).toHaveBeenCalledWith(expect.objectContaining({ category: 'idea', message: 'A dark mode timer for evening sessions' }));
    expect(trackEvent).toHaveBeenCalledWith('idea_submitted', { placement: 'founder_note', language: 'en' });
  });

  it('shows the support card after the note was seen and counts the view', async () => {
    localStorage.setItem('fb_asks:member-1', JSON.stringify({ lastShown: {}, seen: { 'note:2026-11': Date.now() } }));
    render(<EngagementSlot lang="tr" />);
    expect(screen.getByText('Bir protein shake ısmarla')).toBeInTheDocument();
    await waitFor(() => expect(trackEvent).toHaveBeenCalledWith('engagement_ask_shown', { kind: 'support', placement: 'today' }));
    expect(trackEvent).toHaveBeenCalledWith('support_card_view', { placement: 'today', language: 'tr' });
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(screen.queryByText('Bir protein shake ısmarla')).not.toBeInTheDocument();
  });

  it('falls back to the idea box after the note and a recent support ask, and stays quiet within its cooldown', () => {
    localStorage.setItem('fb_asks:member-1', JSON.stringify({ lastShown: { support: Date.now() - 86400000 }, seen: { 'note:2026-11': Date.now() } }));
    const { unmount } = render(<EngagementSlot lang="en" />);
    expect(screen.getByText('Got an idea? 💡')).toBeInTheDocument();
    unmount();
    sessionStorage.clear();
    const { container } = render(<EngagementSlot lang="en" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('leads the support note with the support link for established members', async () => {
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    render(<EngagementSlot lang="tr" />);
    expect(screen.getByText('Kurucudan bir rica')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Protein shake ısmarla 🥤' });
    expect(link).toHaveAttribute('href', expect.stringContaining('example.test/support'));
    await waitFor(() => expect(trackEvent).toHaveBeenCalledWith('engagement_ask_shown', { kind: 'founder_note', placement: 'today' }));
  });

  it('never shows the support note in the first days after signup', () => {
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    rememberAccountCreated('member-1', '2026-11-19T10:00:00Z');
    render(<EngagementSlot lang="tr" />);
    expect(screen.queryByText('Kurucudan bir rica')).not.toBeInTheDocument();
  });
});
