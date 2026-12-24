import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ExtraMaxPerPersonSelect from '@/components/organizer/booking-settings/ExtraMaxPerPersonSelect';
import ExtraMaxPerPersonValue from '@/components/organizer/booking-settings/ExtraMaxPerPersonValue';

import { intlWrapper } from '../../stubs/intl-wrapper';

describe('maximum of a Hotel-upgrade extra (card #801)', () => {
  it('cannot be changed and says why', async () => {
    const wrapper = await intlWrapper('nl');
    render(<ExtraMaxPerPersonSelect extra={{ category: 'hotel_upgrade' }} onChange={vi.fn()} />, {
      wrapper,
    });

    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByRole('combobox')).toHaveValue('1');
    expect(screen.getByText('Vast voor deze categorie')).toBeInTheDocument();
  });

  it('reads as fixed', async () => {
    const wrapper = await intlWrapper('nl');
    render(<ExtraMaxPerPersonValue extra={{ category: 'hotel_upgrade' }} />, { wrapper });

    expect(screen.getByText('1 (vast)')).toBeInTheDocument();
  });
});
