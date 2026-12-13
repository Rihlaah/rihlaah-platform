import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the switcher on signed-out pages stores an explicit choice in the
// rihlaah_locale cookie and re-renders the page in that language.

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  document.cookie = 'rihlaah_locale=; Path=/; Max-Age=0';
  refresh.mockReset();
});

describe('LanguageSwitcher', () => {
  it('lists the enabled languages in their own names, the active one selected', async () => {
    render(<LanguageSwitcher />, { wrapper: await intlWrapper('nl') });

    const select = screen.getByRole('combobox', { name: 'Taal' });
    expect(select).toHaveValue('nl');
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['English', 'Nederlands', 'العربية']);
  });

  it('stores the choice in the cookie and refreshes the page', async () => {
    render(<LanguageSwitcher />, { wrapper: await intlWrapper('en') });

    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), {
      target: { value: 'ar' },
    });

    expect(document.cookie).toContain('rihlaah_locale=ar');
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
