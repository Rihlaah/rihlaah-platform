import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BookingReferenceBadge from '@/components/dashboard/BookingReferenceBadge';
import MollieConnectSection from '@/components/organizer/MollieConnectSection';
import ResendActivationButton from '@/components/organizer/ResendActivationButton';
import StripeConnectSection from '@/components/organizer/StripeConnectSection';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { Organization } from '@/lib/types';

// Card #703: the payment connect blocks and the resend button in nl, en, ar.

describe('StripeConnectSection', () => {
  it.each([
    ['nl', 'Koppel met Stripe'],
    ['en', 'Connect with Stripe'],
    ['ar', 'الربط مع Stripe'],
  ] as const)('shows the %s connect button', async (locale, label) => {
    render(
      <StripeConnectSection
        state="not-connected"
        stripeAuthorizing={false}
        stripeConnecting={false}
        onConnectStripe={vi.fn()}
      />,
      { wrapper: await intlWrapper(locale) },
    );
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
  });
});

describe('MollieConnectSection', () => {
  it.each([
    ['nl', 'Niet gekoppeld', 'Koppel bestaand Mollie-account'],
    ['en', 'Not connected', 'Connect existing Mollie account'],
    ['ar', 'غير مرتبط', 'ربط حساب Mollie حالي'],
  ] as const)('shows the %s status and action', async (locale, status, action) => {
    render(
      <MollieConnectSection
        organization={{} as Organization}
        accessTokenProvider={async () => null}
        onChanged={vi.fn()}
      />,
      { wrapper: await intlWrapper(locale) },
    );
    expect(screen.getByText(status)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: action })).toBeInTheDocument();
  });
});

describe('ResendActivationButton', () => {
  it.each([
    ['nl', 'Activatiemail opnieuw sturen'],
    ['en', 'Resend activation email'],
    ['ar', 'إعادة إرسال رسالة التفعيل'],
  ] as const)('shows the %s label', async (locale, label) => {
    render(<ResendActivationButton email="a@b.nl" firstName="A" />, {
      wrapper: await intlWrapper(locale),
    });
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
  });
});

describe('BookingReferenceBadge', () => {
  it.each([
    ['nl', 'Referentie: AB-1'],
    ['en', 'Reference: AB-1'],
    ['ar', 'المرجع: AB-1'],
  ] as const)('titles the %s badge', async (locale, title) => {
    render(<BookingReferenceBadge reference="AB-1" />, { wrapper: await intlWrapper(locale) });
    expect(screen.getByTitle(title)).toBeInTheDocument();
  });
});
