import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

// next/font/google needs Next's bundler transform; Vitest imports the file raw.
vi.mock('next/font/google', () => {
  const font = () => ({ className: 'font-mock', variable: 'font-variable-mock' });
  return { Mona_Sans: font, Oswald: font };
});

const { default: DemoTravelsSuccessPage } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsSuccessPage');

const org: CustomTemplateOrgInfo = {
  companyName: 'Demo Travels',
  phone: '+31 (0)20 123 45 67',
  email: 'info@demotravels.test',
  website: null,
  logoUrl: null,
};

const booking = {
  bookingNumber: 'DEMO-MVAGWBI9',
  tripName: 'Umrah december',
  dateRange: '20 december 2026 t/m 29 december 2026',
  travelersCount: 2,
  totalAmount: 5190,
  paidAmount: 5190,
  outstandingAmount: 0,
  paymentMethodLabel: 'iDEAL',
};

function renderPage(overrides: Partial<CustomTemplateOrgInfo> = {}, isCashBooking = false) {
  return render(
    <DemoTravelsSuccessPage
      org={{ ...org, ...overrides }}
      returnLink="/book/demo-travels/umrah-december"
      booking={booking}
      isCashBooking={isCashBooking}
    />,
  );
}

function overviewValue(label: string): string | null {
  const overview = within(screen.getByRole('region', { name: 'Boekingsoverzicht' }));
  return overview.getByText(label).nextElementSibling?.textContent ?? null;
}

describe('DemoTravelsSuccessPage', () => {
  it('renders the thank-you heading', () => {
    renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Bedankt! Uw boeking is succesvol afgerond.' }),
    ).toBeInTheDocument();
  });

  it('lists all eight booking overview rows with euro-formatted amounts', () => {
    renderPage();
    const normalize = (value: string | null) => value?.replace(/\s/g, ' ');

    expect(overviewValue('Boekingsnummer')).toBe('DEMO-MVAGWBI9');
    expect(overviewValue('Reis')).toBe('Umrah december');
    expect(overviewValue('Reisdata')).toBe('20 december 2026 t/m 29 december 2026');
    expect(overviewValue('Aantal reizigers')).toBe('2');
    expect(normalize(overviewValue('Totaal bedrag'))).toBe('€ 5.190,00');
    expect(normalize(overviewValue('Betaald'))).toBe('€ 5.190,00');
    expect(normalize(overviewValue('Openstaand'))).toBe('€ 0,00');
    expect(overviewValue('Betaalmethode')).toBe('iDEAL');
  });

  it('shows the three next steps', () => {
    renderPage();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Stap 1: Controleer uw gegevens in de bevestigingsmail.',
      'Stap 2: U ontvangt een mail om uw gegevens en die van uw mede-reizigers in te vullen.',
      'Stap 3: Een aantal dagen voor vertrek ontvangt u een mail met een link om een account aan te maken in onze pelgrim-app.',
    ]);
  });

  it('shows the organization contact line with mail and phone links', () => {
    renderPage();
    const contact = screen.getByText(/Voor vragen kunt u ons/);
    expect(contact).toHaveTextContent(
      'Voor vragen kunt u ons mailen op info@demotravels.test of bellen op +31 (0)20 123 45 67',
    );
    expect(within(contact).getByRole('link', { name: '+31 (0)20 123 45 67' })).toHaveAttribute(
      'href',
      'tel:+31201234567',
    );
  });

  it('drops the e-mail tail of the spam hint when the org has no e-mail', () => {
    renderPage({ email: null });
    expect(
      screen.getByText('Geen e-mail ontvangen? Controleer uw spamfolder.'),
    ).toBeInTheDocument();
  });

  it('links the CTA back to the trip page', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Terug naar reisinformatie' })).toHaveAttribute(
      'href',
      '/book/demo-travels/umrah-december',
    );
  });

  it('renders the company wordmark when no logo is uploaded', () => {
    renderPage();
    expect(screen.queryByRole('img', { name: 'Demo Travels' })).toBeNull();
    expect(screen.getByRole('banner')).toHaveTextContent('DEMO TRAVELS');
  });

  it('renders the uploaded logo instead of the wordmark', () => {
    renderPage({ logoUrl: 'https://example.supabase.co/storage/v1/object/public/logo.png' });
    expect(screen.getByRole('img', { name: 'Demo Travels' })).toBeInTheDocument();
  });

  it('renders the phone pill in the header and omits it without a phone', () => {
    const { unmount } = renderPage();
    const phoneLinks = within(screen.getByRole('banner')).getAllByRole('link', {
      name: '+31 (0)20 123 45 67',
    });
    expect(phoneLinks[0]).toHaveAttribute('href', 'tel:+31201234567');
    unmount();

    renderPage({ phone: null });
    expect(within(screen.getByRole('banner')).queryAllByRole('link', { name: /\+31/ })).toEqual([]);
  });

  it('renders no script elements (analytics stay with the page)', () => {
    const { container } = renderPage();
    expect(container.querySelector('script')).toBeNull();
  });

  it('tells a cash booker the booking is received, without thanking for a payment', () => {
    renderPage({}, true);

    expect(
      screen.getByText(/Uw boeking is ontvangen\. U betaalt contant op kantoor\./),
    ).toBeInTheDocument();
    expect(screen.queryByText(/We hebben uw betaling ontvangen/)).not.toBeInTheDocument();
  });
});
