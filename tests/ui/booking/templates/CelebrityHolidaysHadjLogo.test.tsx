import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Footer from '@/components/booking/templates/CelebrityHolidaysHadjFooter';
import Header from '@/components/booking/templates/CelebrityHolidaysHadjHeader';

// The personal package page is served with `Referrer-Policy: no-referrer`. On celebrityhajj.nl the
// reverse proxy answers an image-optimizer request without a referrer with 400 for a stored image,
// so the logo must be loaded from storage itself.
const LOGO_URL = 'https://project.supabase.co/storage/v1/object/public/organization-logos/logo.png';

const org = {
  companyName: 'Celebrity Hajj',
  phone: null,
  email: null,
  website: null,
  logoUrl: LOGO_URL,
};

describe('Celebrity Hajj logo', () => {
  it.each([
    ['header', Header],
    ['footer', Footer],
  ])('is loaded without the image optimizer in the %s', (_, Part) => {
    render(<Part org={org} />);
    expect(screen.getByRole('img', { name: 'Celebrity Hajj' })).toHaveAttribute('src', LOGO_URL);
  });
});
