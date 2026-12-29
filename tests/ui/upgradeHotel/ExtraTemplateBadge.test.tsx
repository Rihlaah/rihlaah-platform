import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  ExtraTemplateBadge,
  UpgradeWholeBookingHint,
} from '@/components/organizer/upgrade-hotel/ExtraTemplateStatus';

import { intlWrapper } from '../../stubs/intl-wrapper';

describe('an organisation extra next to an upgrade template (card #801)', () => {
  it('says which extras can be booked', async () => {
    const wrapper = await intlWrapper('nl');
    render(
      <>
        <ExtraTemplateBadge extra={{ category: 'hotel_upgrade' }} />
        <ExtraTemplateBadge extra={{ category: 'dinner' }} />
      </>,
      { wrapper },
    );

    expect(screen.getByText('Niet boekbaar')).toBeInTheDocument();
    expect(screen.getByText('Boekbaar')).toBeInTheDocument();
  });
});

describe('the whole-booking line at a hotel upgrade extra (card #812)', () => {
  it.each([
    ['nl', 'Geldt voor de hele boeking: iedereen met een bed betaalt deze toeslag.'],
    ['en', 'Applies to the whole booking: everyone with a bed pays this surcharge.'],
    ['ar', 'ينطبق على الحجز كله: كل من له سرير يدفع هذه الرسوم الإضافية.'],
  ] as const)('is shown in %s', async (locale, sentence) => {
    const wrapper = await intlWrapper(locale);
    render(<UpgradeWholeBookingHint extra={{ category: 'hotel_upgrade' }} />, { wrapper });

    expect(screen.getByTestId('upgrade-whole-booking-hint')).toHaveTextContent(sentence);
  });

  it('is not shown at another category', async () => {
    const wrapper = await intlWrapper('nl');
    render(<UpgradeWholeBookingHint extra={{ category: 'dinner' }} />, { wrapper });

    expect(screen.queryByTestId('upgrade-whole-booking-hint')).not.toBeInTheDocument();
  });
});
