import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import AlreadyPaidContent from '@/components/booking/AlreadyPaidContent';

import { intlRenderers } from '../../../stubs/intl-render';

const { render } = intlRenderers();

describe('AlreadyPaidContent (PLAT-244)', () => {
  it('says the booking is paid and links to it, never "Betaling niet gelukt"', () => {
    render(
      <AlreadyPaidContent
        bookingUrl="/booking/success?booking_id=bk-1&token=t"
        organizationEmail={null}
        organizationPhone={null}
        secondaryColor="#fff"
        backgroundColor="#eee"
      />,
    );

    expect(screen.getByText('Uw boeking is al betaald.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naar uw boeking' })).toHaveAttribute(
      'href',
      '/booking/success?booking_id=bk-1&token=t',
    );
    expect(screen.queryByText(/Betaling niet gelukt/)).toBeNull();
  });
});
