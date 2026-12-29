'use client';

import { useState } from 'react';

import { type RefundCreditForm, retryRefundForm } from '@/lib/booking-refund/refund-credit-form';
import { refundRowsOf } from '@/lib/booking-refund/refund-status';
import { resolveBookingBalance, summarizeBalance } from '@/lib/utils/booking-balance-summary';
import SectionTitle from '@/components/layout/SectionTitle';
import { useRefundText } from '@/hooks/useRefundText';

import { WizardButton } from '../booking-amendment/WizardControls';
import RefundCreditModal from './RefundCreditModal';
import RefundList from './RefundList';

import type { RefundPaymentRow } from '@/lib/booking-refund/refund-types';

export interface RefundableBooking {
  id: string;
  total_amount: number;
  booking_status: string;
  payment_status: string;
  balance?: unknown;
  refundable_online?: number | null;
  payments?: RefundPaymentRow[];
}

function creditOf(booking: RefundableBooking): number {
  return summarizeBalance(
    resolveBookingBalance(booking.balance, {
      totalAmount: booking.total_amount ?? 0,
      payments: booking.payments ?? [],
      isCancelled: booking.booking_status === 'cancelled',
    }),
  ).credit;
}

interface ModalRequest {
  key: number;
  form: RefundCreditForm | undefined;
}

/**
 * Card #648: the "Terugbetalen" button (overpaid, not cancelled), the refund list with
 * its statuses and the refund modal. Refetching after a refund is done by the mutation.
 */
export default function BookingRefundCard({ booking }: { booking: RefundableBooking }) {
  const { translate } = useRefundText();
  const [request, setRequest] = useState<ModalRequest | null>(null);
  const payments = booking.payments ?? [];
  const credit = creditOf(booking);
  const canRefund =
    booking.payment_status === 'overpaid' && booking.booking_status !== 'cancelled' && credit > 0;
  const hasRefunds = refundRowsOf(payments).length > 0;
  const open = (form?: RefundCreditForm) => setRequest({ key: Date.now(), form });
  return (
    <>
      {(canRefund || hasRefunds) && (
        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm" data-testid="booking-refund-card">
          <div className="mb-4 flex items-center justify-between">
            <SectionTitle title={translate('title')} className="mb-0" />
            {canRefund && (
              <WizardButton
                variant="primary"
                data-testid="refund-credit-button"
                onClick={() => open()}
              >
                {translate('button')}
              </WizardButton>
            )}
          </div>
          <RefundList
            payments={payments}
            onRetry={
              canRefund ? (row) => open(retryRefundForm(Number(row.amount), credit)) : undefined
            }
          />
        </div>
      )}
      {request && (
        <RefundCreditModal
          key={request.key}
          isOpen
          onClose={() => setRequest(null)}
          bookingId={booking.id}
          context={{ credit, maxOnline: booking.refundable_online ?? null }}
          payments={payments}
          initialForm={request.form}
        />
      )}
    </>
  );
}
