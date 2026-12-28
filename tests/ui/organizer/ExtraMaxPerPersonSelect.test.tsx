import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ExtraMaxPerPersonSelect from '@/components/organizer/booking-settings/ExtraMaxPerPersonSelect';

import { intlWrapper } from '../../stubs/intl-wrapper';

describe('ExtraMaxPerPersonSelect (card #795)', () => {
  it('shows the category default and saves the chosen maximum', async () => {
    const onChange = vi.fn();
    const wrapper = await intlWrapper('nl');
    render(<ExtraMaxPerPersonSelect extra={{ category: 'dinner' }} onChange={onChange} />, {
      wrapper,
    });
    const select = screen.getByRole('combobox', { name: 'Maximaal per persoon' });

    expect(select).toHaveValue('1');
    await userEvent.selectOptions(select, 'Onbeperkt');

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('shows Onbeperkt for an explicit null', async () => {
    const wrapper = await intlWrapper('nl');
    render(
      <ExtraMaxPerPersonSelect
        extra={{ category: 'dinner', max_per_person: null }}
        onChange={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByRole('combobox')).toHaveDisplayValue('Onbeperkt');
  });
});
