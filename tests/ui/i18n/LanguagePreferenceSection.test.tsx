import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LanguagePreferenceSection from '@/components/i18n/LanguagePreferenceSection';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703 (CONTRACT section 4): "Browser language" (automatic, default) or
// one of the enabled languages; saving updates the profile and the cookie and
// refreshes the page so it changes at once, without signing out.

const mocks = vi.hoisted(() => ({
  fetchOwn: vi.fn(),
  change: vi.fn(),
  refresh: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock('sonner', () => ({ toast: { custom: mocks.toast } }));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/repositories/locale/user-locale-repository', () => ({
  fetchOwnUserLocale: mocks.fetchOwn,
}));
vi.mock('@/lib/services/locale/locale-preference-client', () => ({
  changeLocalePreference: mocks.change,
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.change.mockResolvedValue(true);
});

describe('LanguagePreferenceSection', () => {
  it('shows automatic as the default and the enabled languages by their own names', async () => {
    mocks.fetchOwn.mockResolvedValue(null);
    render(<LanguagePreferenceSection />, { wrapper: await intlWrapper('nl') });

    const select = await screen.findByRole('combobox', { name: 'Taal' });
    await waitFor(() => expect(select).toHaveValue('automatic'));
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['Browsertaal (automatisch)', 'English', 'Nederlands', 'العربية']);
  });

  it('preselects the stored language', async () => {
    mocks.fetchOwn.mockResolvedValue({ preferredLocale: 'ar', lastResolvedLocale: 'nl' });
    render(<LanguagePreferenceSection />, { wrapper: await intlWrapper('nl') });

    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Taal' })).toHaveValue('ar'));
  });

  it('saves the choice and refreshes the page', async () => {
    mocks.fetchOwn.mockResolvedValue(null);
    render(<LanguagePreferenceSection />, { wrapper: await intlWrapper('nl') });
    const select = await screen.findByRole('combobox', { name: 'Taal' });
    await waitFor(() => expect(select).toHaveValue('automatic'));

    await userEvent.selectOptions(select, 'ar');
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(mocks.change).toHaveBeenCalledWith({}, 'ar', expect.any(Array));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
    expect(mocks.toast).toHaveBeenCalledTimes(1);
  });

  it('says so when the save fails, without refreshing', async () => {
    mocks.fetchOwn.mockResolvedValue(null);
    mocks.change.mockResolvedValue(false);
    render(<LanguagePreferenceSection />, { wrapper: await intlWrapper('en') });
    const select = await screen.findByRole('combobox', { name: 'Language' });
    await waitFor(() => expect(select).toHaveValue('automatic'));

    await userEvent.selectOptions(select, 'nl');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('The language could not be saved. Please try again.'),
    ).toBeInTheDocument();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
