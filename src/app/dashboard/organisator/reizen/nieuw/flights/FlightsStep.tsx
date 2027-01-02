import { JourneyCard } from './JourneyCard';
import { TripDetailsCard } from './TripDetailsCard';

import type { TripWizard } from '../hooks/use-trip-wizard';

interface FlightsStepProps {
  wizard: TripWizard;
  organizationId: string;
  onSessionExpired: () => void;
}

/** Step 1: flight numbers give the times, airports and dates of the trip (card #853). */
export function FlightsStep({ wizard, organizationId, onSessionExpired }: FlightsStepProps) {
  const journey = { data: wizard.trip, update: wizard.update, onSessionExpired };
  return (
    <div className="space-y-5">
      <JourneyCard direction="heen" {...journey} />
      <JourneyCard direction="terug" {...journey} />
      <TripDetailsCard trip={wizard.trip} update={wizard.update} organizationId={organizationId} />
    </div>
  );
}
