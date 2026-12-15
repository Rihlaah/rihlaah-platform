import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import AmendmentResult from '@/components/organizer/booking-amendment/AmendmentResult';
import BookingAmendmentButton from '@/components/organizer/booking-amendment/BookingAmendmentButton';
import CreditChoice from '@/components/organizer/booking-amendment/CreditChoice';
import {
  PreviewIssues,
  PreviewTotals,
} from '@/components/organizer/booking-amendment/PreviewSummary';
import RefundCreditResultPanel from '@/components/organizer/booking-refund/RefundCreditResultPanel';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { ConfirmedAmendment } from '@/hooks/useBookingAmendmentWizard';
import type { AmendmentPreview } from '@/lib/services/booking/amendment/amendment-preview';

// Card #703: the booking amendment wizard and the credit refund screens in
// English and Arabic. The Dutch copy is covered by the tests of each component.

const PREVIEW = {
  old_total: 3150,
  new_total: 5240,
  paid: 945,
  balance_after: 4295,
  credit_after: 0,
  discount: { old: 0, new: 0 },
} as unknown as AmendmentPreview;

const RESULT: ConfirmedAmendment = {
  newTotal: 5240,
  balance: 4295,
  paymentStatus: 'deposit_paid',
  refund: { onlineRefunded: 200, cashRefunded: 0, retained: 10, refundsPending: true },
  mailSent: true,
  paymentLinkSent: true,
  paymentLinkAmount: 4295,
  completionLinkSent: false,
  creditChoice: { type: 'keep', online_amount: 0, cash_amount: 0, retained_amount: 0 },
  previewTotal: 5240,
  credit: 0,
};

describe('booking amendment screens in English', () => {
  it('shows totals, notices and the result in English with Western digits', async () => {
    const wrapper = await intlWrapper('en');
    render(
      <>
        <PreviewTotals preview={PREVIEW} />
        <PreviewIssues
          warnings={[{ code: 'EXTRAS_EXCEED_PERSONS' }]}
          errors={[{ code: 'NO_CHANGES' }]}
        />
        <AmendmentResult result={RESULT} onClose={vi.fn()} />
      </>,
      { wrapper },
    );

    expect(screen.getByText('Old total')).toBeInTheDocument();
    expect(screen.getByText('Nothing has been changed yet.')).toBeInTheDocument();
    expect(screen.getByText('The change has been confirmed.')).toBeInTheDocument();
    expect(screen.getByText('Refunded online: €200.00 (being processed)')).toBeInTheDocument();
    expect(screen.getByTestId('amendment-result-total')).toHaveTextContent('€5,240.00');
    expect(screen.getByTestId('amendment-result-status')).toHaveTextContent('Partly paid');
  });

  it('words the blocked button in English', async () => {
    render(
      <BookingAmendmentButton
        booking={{ booking_status: 'cancelled', trip: null }}
        onOpen={vi.fn()}
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByRole('button', { name: 'Change booking' })).toBeDisabled();
    expect(screen.getByTestId('booking-amend-blocked')).toHaveTextContent(
      'This booking has been cancelled and can no longer be changed',
    );
  });
});

describe('booking amendment screens in Arabic', () => {
  it('shows totals, notices and the result in Arabic with Western digits', async () => {
    const wrapper = await intlWrapper('ar');
    render(
      <>
        <PreviewTotals preview={PREVIEW} />
        <PreviewIssues warnings={[]} errors={[{ code: 'NO_CHANGES' }]} />
        <AmendmentResult result={RESULT} onClose={vi.fn()} />
      </>,
      { wrapper },
    );

    expect(screen.getByText('الإجمالي القديم')).toBeInTheDocument();
    expect(screen.getByText('لم يتم تغيير أي شيء بعد.')).toBeInTheDocument();
    expect(screen.getByText('تم تأكيد التعديل.')).toBeInTheDocument();
    expect(screen.getByTestId('amendment-result-total').textContent).toMatch(/5,240/);
    expect(screen.getByTestId('amendment-result-total').textContent).not.toMatch(/[٠-٩]/);
  });

  it('puts the amount inputs of the credit choice left to right', async () => {
    render(
      <CreditChoice
        form={{ type: 'full', online: '100', cash: '0' }}
        context={{ credit: 100, maxOnline: 100 }}
        problem={null}
        onChange={vi.fn()}
      />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getByLabelText('استرداد عبر الإنترنت (€)')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByLabelText('استرداد كامل')).toBeInTheDocument();
  });
});

describe('credit refund result panel', () => {
  const outcome = {
    kind: 'partial' as const,
    message: 'Er is een fout opgetreden. Probeer het later opnieuw.',
    result: {
      online_refunded: 50,
      cash_refunded: 0,
      retained: 0,
      refunds_pending: false,
      invoice_id: null,
      credit_note_id: null,
    },
  };

  it('translates the known server sentence in English', async () => {
    render(<RefundCreditResultPanel outcome={outcome} onClose={vi.fn()} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByTestId('refund-credit-partial')).toHaveTextContent(
      'An error occurred. Please try again later. The refund only partly succeeded',
    );
    expect(screen.getByText('Refunded online: €50.00')).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    render(<RefundCreditResultPanel outcome={outcome} onClose={vi.fn()} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByText('هذا ما نجح:')).toBeInTheDocument();
  });
});
