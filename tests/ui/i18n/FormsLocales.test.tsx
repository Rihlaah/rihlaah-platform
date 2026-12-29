import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { countryLabel } from '@/lib/i18n/country-names';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import SearchableSelect from '@/components/forms/SearchableSelect';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the shared form components in nl, en and ar. The stored (Dutch)
// value never changes; only the label follows the language.

describe('MobileWithCountryField', () => {
  it.each([
    ['nl', 'Landcode', '🇲🇦 +212 — Marokko'],
    ['en', 'Country code', '🇲🇦 +212 — Morocco'],
    ['ar', 'رمز الدولة', '🇲🇦 +212 — المغرب'],
  ] as const)('labels the %s country list', async (locale, label, option) => {
    render(
      <MobileWithCountryField
        countryCode="NL"
        phone=""
        onCountryChange={vi.fn()}
        onPhoneChange={vi.fn()}
      />,
      { wrapper: await intlWrapper(locale) },
    );
    expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: option })).toHaveValue('MA');
    expect(screen.getByRole('textbox')).toHaveAttribute('dir', 'ltr');
  });
});

describe('SearchableSelect', () => {
  it('shows the label but selects the stored value', async () => {
    const onChange = vi.fn();
    render(
      <SearchableSelect
        value=""
        onChange={onChange}
        options={['Marokko', 'Nederland']}
        getOptionLabel={(option) => countryLabel(option, 'en')}
      />,
      { wrapper: await intlWrapper('en') },
    );
    await userEvent.click(screen.getByPlaceholderText('Search and select...'));
    await userEvent.type(screen.getByPlaceholderText('Search and select...'), 'moro');
    await userEvent.click(screen.getByText('Morocco'));
    expect(onChange).toHaveBeenCalledWith('Marokko');
  });

  it('keeps the Dutch placeholder and empty text', async () => {
    render(<SearchableSelect value="" onChange={vi.fn()} options={['Marokko']} />, {
      wrapper: await intlWrapper('nl'),
    });
    await userEvent.type(screen.getByPlaceholderText('Zoek en selecteer...'), 'zzz');
    expect(screen.getByText('Geen resultaten gevonden')).toBeInTheDocument();
  });
});
