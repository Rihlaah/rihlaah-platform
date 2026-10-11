'use client';

import { useState } from 'react';

import DemoTravelCancelAlert from './DemoTravelCancelAlert';
import DemoTravelCancelOrderSummary from './DemoTravelCancelOrderSummary';
import DemoTravelCancelPayment from './DemoTravelCancelPayment';
import DemoTravelFooter from './DemoTravelFooter';
import DemoTravelHeader, { type DemoTravelOrgInfo } from './DemoTravelHeader';
import { getPaymentMethodLabel } from './DemoTravelPayment';
import { DT_CHECKOUT_CONTAINER, DT_COLORS } from './DemoTravelTheme';
import { metropolis } from './MetropolisFont';

import type { PaymentProviders } from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

export interface DemoTravelCancelPageProps {
  org: DemoTravelOrgInfo;
  orgSlug: string;
  bookingId: string;
  packageDescription: string;
  amountDue: number;
  paymentProviders: PaymentProviders;
  initialProvider: string;
  paymentMethod: string;
  canRetry: boolean;
  returnLink: string;
}

const FALLBACK_PROVIDER_LABEL = 'Onbekend';

// Top-level CH (demo-travel) template for the booking-failed page (card
// #270): reuses the CH header/footer, then the reference screenshot's
// full-width alert, left order-summary card and right payment card. The
// selected payment method is lifted here so the order-summary
// "Betaalmethode:" row stays in sync with whatever the pilgrim picks on the
// right.
export default function DemoTravelCancelPage(props: DemoTravelCancelPageProps) {
  const [selectedProvider, setSelectedProvider] = useState(props.initialProvider);
  const paymentMethodLabel = getPaymentMethodLabel(selectedProvider) ?? FALLBACK_PROVIDER_LABEL;

  return (
    <div
      className={`min-h-screen ${metropolis.className}`}
      style={{
        backgroundColor: DT_COLORS.white,
        fontSize: '18px',
        lineHeight: 1.5,
        letterSpacing: '-0.02em',
        color: DT_COLORS.muted,
      }}
    >
      <DemoTravelHeader org={props.org} />
      <DemoTravelCancelAlert />
      <div className={`${DT_CHECKOUT_CONTAINER} py-7 md:py-9`}>
        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-2">
          <DemoTravelCancelOrderSummary
            packageDescription={props.packageDescription}
            amountDue={props.amountDue}
            paymentMethodLabel={paymentMethodLabel}
          />
          <DemoTravelCancelPayment
            bookingId={props.bookingId}
            orgSlug={props.orgSlug}
            paymentProviders={props.paymentProviders}
            selectedProvider={selectedProvider}
            setSelectedProvider={setSelectedProvider}
            paymentMethod={props.paymentMethod}
            canRetry={props.canRetry}
            returnLink={props.returnLink}
          />
        </div>
      </div>
      <DemoTravelFooter org={props.org} />
    </div>
  );
}
