import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CancelledBookingContent from '@/components/booking/CancelledBookingContent';

describe('CancelledBookingContent', () => {
  it('explains the booking was cancelled and shows contact details, without confirmation copy', () => {
    const { container } = render(
      <CancelledBookingContent
        organizationEmail="info@reis.nl"
        organizationPhone="0612345678"
        secondaryColor="#ffffff"
      />,
    );

    expect(screen.getByRole('heading', { name: 'Deze boeking is geannuleerd' })).toBeVisible();
    expect(
      screen.getByText(
        'Uw betaling is ontvangen, maar deze boeking was al geannuleerd. De reisorganisatie neemt contact met u op over de terugbetaling.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'info@reis.nl' })).toBeVisible();
    expect(container.textContent).not.toMatch(/bevestigd|Stap 1|bevestigingsmail/);
  });
});
