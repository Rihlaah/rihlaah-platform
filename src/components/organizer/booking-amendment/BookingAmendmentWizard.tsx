'use client';

import {
  DISCOUNT_ERROR_CODES,
  localizeAmendmentMessage,
} from '@/lib/booking-amendment/amendment-copy';
import { type AmendmentText, DUTCH_AMENDMENT_TEXT } from '@/lib/booking-amendment/amendment-text';
import {
  isWizardDirty,
  WIZARD_STEPS,
  type WizardStep,
} from '@/lib/booking-amendment/amendment-wizard-state';
import StandardModal from '@/components/modals/StandardModal';
import { AmendmentApiError } from '@/hooks/queries/useBookingAmendment';
import { useAmendmentText } from '@/hooks/useAmendmentText';
import {
  type BookingAmendmentWizard as Wizard,
  useBookingAmendmentWizard,
  type WizardBooking,
} from '@/hooks/useBookingAmendmentWizard';

import AmendmentResult from './AmendmentResult';
import DiscountStep from './DiscountStep';
import ExtrasStep from './ExtrasStep';
import OverviewStep from './OverviewStep';
import PersonsStep from './PersonsStep';
import RoomsStep from './RoomsStep';
import TripStep from './TripStep';
import { WizardButton, WizardNotice } from './WizardControls';

import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';

function errorMessage(error: Error | null, text: AmendmentText): string | null {
  if (!error) {
    return null;
  }
  return error instanceof AmendmentApiError
    ? localizeAmendmentMessage(error.message, text)
    : text.translate('messages.generic');
}

function WizardStepper({ wizard }: { wizard: Wizard }) {
  const { translate } = useAmendmentText();
  const current = WIZARD_STEPS.indexOf(wizard.state.step);
  return (
    <ol className="mb-6 flex flex-wrap gap-2" aria-label={translate('stepsLabel')}>
      {WIZARD_STEPS.map((step, index) => (
        <li key={step}>
          <button
            type="button"
            disabled={index >= current}
            aria-current={index === current ? 'step' : undefined}
            onClick={() => wizard.dispatch({ type: 'goTo', step })}
            className={`rounded-full px-3 py-1 text-sm ${index === current ? 'bg-yellow-400 font-semibold text-black' : 'bg-gray-100 text-gray-700'} ${index < current ? 'underline' : ''}`}
          >
            {index + 1}. {translate(`steps.${step}`)}
          </button>
        </li>
      ))}
    </ol>
  );
}

function StepContent({ wizard, context }: { wizard: Wizard; context: WizardContext }) {
  const text = useAmendmentText();
  const { state, dispatch, preview } = wizard;
  const props = { state, context, dispatch };
  switch (state.step) {
    case 'trip':
      return <TripStep {...props} targetError={errorMessage(wizard.targetQuery.error, text)} />;
    case 'persons':
      return <PersonsStep {...props} />;
    case 'rooms':
      return <RoomsStep {...props} />;
    case 'extras':
      return <ExtrasStep {...props} />;
    case 'discount': {
      const errors = preview.isCurrent ? (preview.query.data?.errors ?? []) : [];
      const discountErrors = errors.filter((issue) => DISCOUNT_ERROR_CODES.includes(issue.code));
      return (
        <DiscountStep
          state={state}
          currentCode={context.base.discount_code}
          dispatch={dispatch}
          discountErrors={discountErrors}
        />
      );
    }
    default:
      return (
        <OverviewStep
          {...props}
          preview={preview.query.data ?? null}
          previewError={errorMessage(preview.query.error, text)}
          creditContext={wizard.creditContext}
          creditProblem={wizard.creditProblem}
          applyErrors={wizard.applyErrors}
        />
      );
  }
}

function WizardFooter({ wizard, onClose }: { wizard: Wizard; onClose: () => void }) {
  const { translate } = useAmendmentText();
  const index = WIZARD_STEPS.indexOf(wizard.state.step);
  const isLast = wizard.state.step === 'overview';
  const goTo = (step: WizardStep) => wizard.dispatch({ type: 'goTo', step });
  const blocked = wizard.stepProblem !== null || !wizard.targetReady;
  return (
    <div className="mt-6 space-y-3 border-t pt-4">
      {wizard.stepProblem && (
        <p className="text-sm text-red-700" data-testid="amendment-step-problem">
          {wizard.stepProblem}
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-3">
        <WizardButton onClick={onClose}>{translate('cancel')}</WizardButton>
        <div className="flex gap-3">
          {index > 0 && (
            <WizardButton onClick={() => goTo(WIZARD_STEPS[index - 1])}>
              {translate('previous')}
            </WizardButton>
          )}
          {isLast ? (
            <WizardButton
              variant="primary"
              data-testid="amendment-confirm"
              disabled={!wizard.canConfirm}
              onClick={() => void wizard.confirm()}
            >
              {wizard.confirming ? translate('confirming') : translate('confirm')}
            </WizardButton>
          ) : (
            <WizardButton
              variant="primary"
              disabled={blocked}
              onClick={() => goTo(WIZARD_STEPS[index + 1])}
            >
              {translate('next')}
            </WizardButton>
          )}
        </div>
      </div>
    </div>
  );
}

function WizardBody({ wizard, onClose }: { wizard: Wizard; onClose: () => void }) {
  const text = useAmendmentText();
  if (wizard.result) {
    return <AmendmentResult result={wizard.result} onClose={onClose} />;
  }
  if (wizard.baseQuery.error) {
    return <WizardNotice tone="error">{errorMessage(wizard.baseQuery.error, text)}</WizardNotice>;
  }
  if (!wizard.context) {
    return <p className="text-gray-600">{text.translate('loading')}</p>;
  }
  return (
    <>
      <WizardStepper wizard={wizard} />
      <StepContent wizard={wizard} context={wizard.context} />
      {wizard.notice && (
        <div className="mt-4">
          <WizardNotice tone="error" testId="amendment-notice">
            {wizard.notice}
          </WizardNotice>
        </div>
      )}
      <WizardFooter wizard={wizard} onClose={onClose} />
    </>
  );
}

export const DISCARD_CHANGES_TEXT = DUTCH_AMENDMENT_TEXT.translate('discardChanges');

// Backdrop, close button and "Annuleren" all ask first once something was changed.
function useGuardedClose(wizard: Wizard, onClose: () => void) {
  const { translate } = useAmendmentText();
  return () => {
    const dirty = isWizardDirty(wizard.state) && !wizard.result;
    if (dirty && !window.confirm(translate('discardChanges'))) {
      return;
    }
    onClose();
  };
}

function WizardModal({ booking, onClose }: { booking: WizardBooking; onClose: () => void }) {
  const wizard = useBookingAmendmentWizard(booking);
  const requestClose = useGuardedClose(wizard, onClose);
  const { translate } = useAmendmentText();
  return (
    <StandardModal
      isOpen
      title={translate('title')}
      onClose={requestClose}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div data-testid="amendment-wizard">
        <WizardBody wizard={wizard} onClose={requestClose} />
      </div>
    </StandardModal>
  );
}

interface BookingAmendmentWizardProps {
  isOpen: boolean;
  onClose: () => void;
  booking: WizardBooking;
}

/** Card #646: the "Boeking wijzigen" wizard. Mounted only while open, so it starts fresh each time. */
export default function BookingAmendmentWizard({
  isOpen,
  onClose,
  booking,
}: BookingAmendmentWizardProps) {
  return isOpen ? <WizardModal booking={booking} onClose={onClose} /> : null;
}
