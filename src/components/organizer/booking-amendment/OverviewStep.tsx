'use client';

import { isPaymentLinkUnpayable } from '@/lib/booking-amendment/amendment-payment-link';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import CreditChoice from './CreditChoice';
import { PreviewIssues, PreviewLines, PreviewTotals } from './PreviewSummary';
import { describeTrip } from './TripStep';
import { WizardNotice } from './WizardControls';

import type { CreditContext } from '@/lib/booking-amendment/amendment-credit-form';
import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { AmendmentPreview } from '@/lib/services/booking/amendment/amendment-preview';
import type { AmendmentIssue } from '@/lib/services/booking/amendment/amendment-types';
import type { Dispatch } from 'react';

export interface OverviewStepProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
  preview: AmendmentPreview | null;
  previewError: string | null;
  creditContext: CreditContext;
  creditProblem: string | null;
  applyErrors: AmendmentIssue[];
}

function TripChange({ context, preview }: { context: WizardContext; preview: AmendmentPreview }) {
  const { translate, locale } = useAmendmentText();
  if (!preview.trip.new) {
    return null;
  }
  const target = context.target?.offer_trip;
  const next =
    target && target.id === preview.trip.new.id
      ? describeTrip(target, locale)
      : preview.trip.new.name;
  return (
    <p
      className="rounded-lg bg-blue-50 p-3 font-medium text-blue-900"
      data-testid="amendment-trip-change"
    >
      {translate('overview.tripChange', {
        from: describeTrip(context.base.current_trip, locale),
        to: next,
      })}
    </p>
  );
}

const UNPAYABLE_ID = 'amendment-payment-link-unpayable';

/** Card #814: off and disabled, with the reason, when the link could not be paid. */
function PaymentLinkCheckbox({
  state,
  context,
  dispatch,
}: Pick<OverviewStepProps, 'state' | 'context' | 'dispatch'>) {
  const { translate } = useAmendmentText();
  const unpayable = isPaymentLinkUnpayable(state, context);
  return (
    <div>
      <label className={`flex items-center gap-2 ${unpayable ? 'text-gray-500' : ''}`}>
        <input
          type="checkbox"
          checked={state.sendPaymentLink && !unpayable}
          disabled={unpayable}
          aria-describedby={unpayable ? UNPAYABLE_ID : undefined}
          onChange={(event) =>
            dispatch({ type: 'setSendPaymentLink', value: event.target.checked })
          }
        />
        {translate('overview.sendPaymentLink')}
      </label>
      {unpayable && (
        <p id={UNPAYABLE_ID} className="mt-1 text-sm text-gray-600">
          {translate('overview.paymentLinkUnpayable')}
        </p>
      )}
    </div>
  );
}

function PreviewBody(props: OverviewStepProps & { preview: AmendmentPreview }) {
  const { preview } = props;
  return (
    <>
      <TripChange context={props.context} preview={preview} />
      <PreviewLines lines={preview.lines} />
      <PreviewTotals preview={preview} />
      <PreviewIssues
        warnings={preview.warnings}
        errors={[...preview.errors, ...props.applyErrors]}
      />
      {preview.credit_after > 0 && (
        <CreditChoice
          form={props.state.credit}
          context={props.creditContext}
          problem={props.creditProblem}
          onChange={(credit) => props.dispatch({ type: 'setCredit', credit })}
        />
      )}
      {preview.balance_after > 0 && (
        <PaymentLinkCheckbox
          state={props.state}
          context={props.context}
          dispatch={props.dispatch}
        />
      )}
    </>
  );
}

/** Card #646 step 5 — Overzicht: the preview (ticket 15), the credit choice and the payment link. */
export default function OverviewStep(props: OverviewStepProps) {
  const { translate } = useAmendmentText();
  return (
    <div className="space-y-4" data-testid="amendment-step-overview">
      {props.previewError && <WizardNotice tone="error">{props.previewError}</WizardNotice>}
      {props.preview ? (
        <PreviewBody {...props} preview={props.preview} />
      ) : (
        !props.previewError && <p className="text-gray-600">{translate('overview.calculating')}</p>
      )}
    </div>
  );
}
