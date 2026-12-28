import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ContactMethods from '@/components/booking/ContactMethods';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import { intlWrapper } from '../../stubs/intl-wrapper';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

// Card #703: the shared shell of the default public pages in English and
// Arabic. The Dutch copy is covered by the tests of each page.

const ORGANIZATION = { company_name: 'Demo Reizen', website: 'https://demo.example' };
const SETTINGS = {};

describe('public page shell', () => {
  it('offers the language switcher on a default page', async () => {
    render(
      <PublicPageLayout settings={SETTINGS} organization={ORGANIZATION} showLanguageSwitcher>
        <p>content</p>
      </PublicPageLayout>,
      { wrapper: await intlWrapper('en') },
    );
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByText('General terms and conditions')).toBeInTheDocument();
  });

  it('shows no language switcher unless the page asks for one', async () => {
    render(
      <PublicPageLayout settings={SETTINGS} organization={ORGANIZATION}>
        <p>content</p>
      </PublicPageLayout>,
      { wrapper: await intlWrapper('nl') },
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('Algemene Voorwaarden')).toBeInTheDocument();
  });

  it('writes the not-found page in English', async () => {
    render(<BookingNotFound organization={ORGANIZATION} branding={{}} />, {
      wrapper: await intlWrapper('en'),
    });
    expect(screen.getByRole('heading', { name: 'Page not found.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the website' })).toHaveAttribute(
      'href',
      'https://demo.example',
    );
  });

  it('writes the not-found page in Arabic', async () => {
    render(<BookingNotFound organization={ORGANIZATION} branding={{}} />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByRole('heading', { name: 'الصفحة غير موجودة.' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'الصفحة غير موجودة' })).toBeInTheDocument();
  });

  it('keeps phone numbers and e-mail addresses left-to-right inside Arabic text', async () => {
    render(<ContactMethods email="info@demo.nl" phone="+31 20 123 45 67" />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByRole('link', { name: 'info@demo.nl' })).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('link', { name: '+31 20 123 45 67' })).toHaveAttribute('dir', 'ltr');
    expect(screen.getByText(/عبر الهاتف/)).toBeInTheDocument();
  });

  it('joins the contact methods with the word for or in English', async () => {
    const { container } = render(<ContactMethods email="info@demo.nl" phone="020 1234567" />, {
      wrapper: await intlWrapper('en'),
    });
    expect(container.textContent).toBe('email us at info@demo.nl or call us on 020 1234567');
  });
});
