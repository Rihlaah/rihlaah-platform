'use client';

import { useState } from 'react';

import CelebrityHolidaysHadjCancelAlert from './CelebrityHolidaysHadjCancelAlert';
import CelebrityHolidaysHadjCancelOrderSummary from './CelebrityHolidaysHadjCancelOrderSummary';
import CelebrityHolidaysHadjCancelPayment from './CelebrityHolidaysHadjCancelPayment';
import CelebrityHolidaysHadjFooter from './CelebrityHolidaysHadjFooter';
import CelebrityHolidaysHadjHeader, {
  type CelebrityHolidaysHadjOrgInfo,
} from './CelebrityHolidaysHadjHeader';
import { getPaymentMethodLabel } from './CelebrityHolidaysHadjPayment';
import { CHH_CHECKOUT_CONTAINER, CHH_COLORS } from './CelebrityHolidaysHadjTheme';
import { metropolis } from './MetropolisFont';

import type { PaymentProviders } from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

export interface CelebrityHolidaysHadjCancelPageProps {
  org: CelebrityHolidaysHadjOrgInfo;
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

// Top-level CH (celebrity-holidays-hadj) template for the booking-failed page (card
// #270): reuses the CH header/footer, then the reference screenshot's
// full-width alert, left order-summary card and right payment card. The
// selected payment method is lifted here so the order-summary
// "Betaalmethode:" row stays in sync with whatever the pilgrim picks on the
// right.
export default function CelebrityHolidaysHadjCancelPage(
  props: CelebrityHolidaysHadjCancelPageProps,
) {
  const [selectedProvider, setSelectedProvider] = useState(props.initialProvider);
  const paymentMethodLabel = getPaymentMethodLabel(selectedProvider) ?? FALLBACK_PROVIDER_LABEL;

  return (
    <div
      className={`min-h-screen ${metropolis.className}`}
      style={{
        backgroundColor: CHH_COLORS.white,
        fontSize: '18px',
        lineHeight: 1.5,
        letterSpacing: '-0.02em',
        color: CHH_COLORS.muted,
      }}
    >
      <CelebrityHolidaysHadjHeader org={props.org} />
      <CelebrityHolidaysHadjCancelAlert />
      <div className={`${CHH_CHECKOUT_CONTAINER} py-7 md:py-9`}>
        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-2">
          <CelebrityHolidaysHadjCancelOrderSummary
            packageDescription={props.packageDescription}
            amountDue={props.amountDue}
            paymentMethodLabel={paymentMethodLabel}
          />
          <CelebrityHolidaysHadjCancelPayment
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
      <CelebrityHolidaysHadjFooter org={props.org} />
    </div>
  );
}
