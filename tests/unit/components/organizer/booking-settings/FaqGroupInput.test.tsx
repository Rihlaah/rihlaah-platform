import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import FaqGroupInput, {
  FAQ_GROUPS_LIST_ID,
  FaqGroupOptions,
} from '@/components/organizer/booking-settings/FaqGroupInput';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #757: every FAQ question of a trip can get a free-text group; the input
// suggests the groups already used in the trip.

async function renderInput(locale: EnabledLocale, value = '', onChange = vi.fn()) {
  render(
    <>
      <FaqGroupInput value={value} onChange={onChange} />
      <FaqGroupOptions groups={['Betalen', 'Praktisch']} />
    </>,
    { wrapper: await intlWrapper(locale) },
  );
  return onChange;
}

describe('FaqGroupInput', () => {
  it('shows the group, labelled, and hands over what is typed', async () => {
    const onChange = await renderInput('en', 'Payments');

    const input = screen.getByRole('combobox', { name: 'Group' });
    expect(input).toHaveValue('Payments');
    fireEvent.change(input, { target: { value: 'Practical' } });
    expect(onChange).toHaveBeenCalledWith('Practical');
  });

  it('suggests the groups already used through a datalist', async () => {
    await renderInput('en');

    const input = screen.getByRole('combobox', { name: 'Group' });
    expect(input).toHaveAttribute('list', FAQ_GROUPS_LIST_ID);
    const options = document.querySelectorAll(`datalist#${FAQ_GROUPS_LIST_ID} option`);
    expect([...options].map((option) => option.getAttribute('value'))).toEqual([
      'Betalen',
      'Praktisch',
    ]);
  });

  it('is labelled in Dutch and Arabic', async () => {
    await renderInput('nl');
    expect(screen.getByRole('combobox', { name: 'Groep' })).toBeInTheDocument();
  });

  it('is labelled in Arabic', async () => {
    await renderInput('ar');
    expect(screen.getByRole('combobox', { name: 'المجموعة' })).toBeInTheDocument();
  });
});
