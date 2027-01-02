import { FlightsStep } from './flights/FlightsStep';
import { RoomsStep } from './rooms/RoomsStep';
import { ScheduleStep } from './schedule/ScheduleStep';
import { StaysStep } from './stays/StaysStep';

import type { WizardStep } from './domain/step-problem';
import type { TripWizard } from './hooks/use-trip-wizard';

interface WizardStepsProps {
  step: WizardStep;
  wizard: TripWizard;
  organizationId: string;
  onSessionExpired: () => void;
}

/** The screen of the current step. */
export function WizardSteps({ step, wizard, ...flights }: WizardStepsProps) {
  switch (step) {
    case 'flights':
      return <FlightsStep wizard={wizard} {...flights} />;
    case 'stays':
      return <StaysStep wizard={wizard} />;
    case 'rooms':
      return <RoomsStep wizard={wizard} />;
    default:
      return <ScheduleStep wizard={wizard} canEdit={!wizard.progress.tripId} />;
  }
}
