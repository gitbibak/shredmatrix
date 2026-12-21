import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { saveGuestAccount } from '../lib/dataService';
import SaveGuestCard from './SaveGuestCard';

vi.mock('../lib/dataService', () => ({ saveGuestAccount: vi.fn() }));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));

function fill(email, password) {
  fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/Şifre/), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Hesabımı kaydet' }));
}

describe('SaveGuestCard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects a weak password without calling the server', () => {
    render(<MemoryRouter><SaveGuestCard lang="tr" /></MemoryRouter>);
    fill('a@b.co', 'short');
    expect(screen.getByRole('alert')).toHaveTextContent(/en az 10 karakter/);
    expect(saveGuestAccount).not.toHaveBeenCalled();
  });

  it('saves the guest with a lowercased email and the plan name', async () => {
    saveGuestAccount.mockResolvedValue({ email: 'ayse@example.com' });
    const onSaved = vi.fn();
    render(<MemoryRouter><SaveGuestCard lang="tr" name="Ayşe" onSaved={onSaved} /></MemoryRouter>);
    fill(' Ayse@Example.com ', 'Guclu-12345');
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ email: 'ayse@example.com', name: 'Ayşe' }));
    expect(saveGuestAccount).toHaveBeenCalledWith({ email: 'ayse@example.com', password: 'Guclu-12345', name: 'Ayşe' });
    expect(screen.getByText(/Hesabın kaydedildi/)).toBeInTheDocument();
  });

  it('explains when the email already belongs to an account', async () => {
    saveGuestAccount.mockRejectedValue(new Error('A user with this email address has already been registered'));
    render(<MemoryRouter><SaveGuestCard lang="tr" /></MemoryRouter>);
    fill('taken@example.com', 'Guclu-12345');
    expect(await screen.findByRole('alert')).toHaveTextContent(/zaten bir hesap var/);
    expect(screen.getByRole('button', { name: 'O hesapla giriş yap' })).toBeInTheDocument();
  });
});
