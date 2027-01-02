'use client';

import { useTranslations } from 'next-intl';

import { useSessionGuard } from '@/hooks/useSessionGuard';

import { emptyTripData } from './domain/wizard-data';
import { useStepNavigation } from './hooks/use-step-navigation';
import { useTripCreation } from './hooks/use-trip-creation';
import { useTripWizard } from './hooks/use-trip-wizard';
import { PartialTripPanel } from './PartialTripPanel';
import { StartScreen } from './start/StartScreen';
import { WizardFooter } from './WizardFooter';
import { WizardStepper } from './WizardStepper';
import { WizardSteps } from './WizardSteps';

import type { WizardStep } from './domain/step-problem';
import type { DraftOwner } from './domain/trip-draft';
import type { TripWizard as Wizard } from './hooks/use-trip-wizard';
import type { SessionGuard } from '@/hooks/useSessionGuard';

interface StepScreenProps {
  wizard: Wizard;
  step: WizardStep;
  organizationId: string;
  sessionGuard: SessionGuard;
}

function StepScreen({ wizard, step, organizationId, sessionGuard }: StepScreenProps) {
  const navigation = useStepNavigation(wizard, step);
  const creation = useTripCreation({ wizard, organizationId, sessionGuard });
  const { tripId } = wizard.progress;
  // Once the trip exists the panel below says what to do; the server's own text adds nothing.
  const creationError = step === 'schedule' && !tripId ? creation.error : null;
  const error = navigation.error ?? creationError;
  const handleNext = () => {
    if (step !== 'schedule') {
      navigation.goNext();
    } else if (navigation.check()) {
      void creation.create();
    }
  };
  return (
    <>
      <WizardStepper current={step} />
      <WizardSteps
        step={step}
        wizard={wizard}
        organizationId={organizationId}
        onSessionExpired={sessionGuard.handleSessionExpired}
      />
      {error && (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800"
        >
          {error}
        </p>
      )}
      {tripId ? (
        <PartialTripPanel
          tripId={tripId}
          isSaving={creation.isSaving}
          onRetry={() => void creation.create()}
          onOpenTrip={wizard.discardDraft}
        />
      ) : (
        <WizardFooter
          step={step}
          isSaving={creation.isSaving}
          onPrevious={navigation.goBack}
          onNext={handleNext}
        />
      )}
    </>
  );
}

function WizardHeading({ isDraftSaved }: { isDraftSaved: boolean }) {
  const translate = useTranslations('trips.create');
  return (
    <div className="mb-8 flex flex-wrap items-baseline justify-between gap-2">
      <h1 className="text-[28px] leading-9 font-bold text-gray-900">{translate('title')}</h1>
      {isDraftSaved && <p className="text-sm text-gray-600">{translate('draftSaved')}</p>}
    </div>
  );
}

/** "Nieuwe reis aanmaken": a start screen and four steps (card #853). */
export function TripWizard({ owner }: { owner: DraftOwner }) {
  const wizard = useTripWizard(owner);
  const { view, data } = wizard;
  const sessionGuard = useSessionGuard({
    values: data,
    restore: wizard.restore,
    isDirty: wizard.isDirty,
  });
  return (
    <>
      <WizardHeading isDraftSaved={view !== 'start'} />
      {view === 'start' ? (
        <StartScreen
          organizationId={owner.organizationId}
          settings={wizard.schedule}
          hasDraft={wizard.isDirty}
          onContinueDraft={() => wizard.show('flights')}
          onStartEmpty={() => wizard.begin(emptyTripData(wizard.startType))}
          onCopied={wizard.begin}
        />
      ) : (
        <StepScreen
          wizard={wizard}
          step={view}
          organizationId={owner.organizationId}
          sessionGuard={sessionGuard}
        />
      )}
    </>
  );
}
