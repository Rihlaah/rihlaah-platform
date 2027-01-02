import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { isUnauthorizedFailure } from '@/lib/auth/session-guard';
import { newTripService, tripService } from '@/lib/database';
import { useActiveAccommodations, useActiveCities } from '@/hooks/queries/useReferenceData';
import { useCreateTrip } from '@/hooks/queries/useTrips';

import { createTripInParts } from '../domain/create-trip';
import { tripPayloadOf } from '../domain/trip-payload';
import { resolveSubmitError } from '../submit-error';
import { guideNameOf, useOrganizationGuides } from './use-organization-guides';

import type { TripWizard } from './use-trip-wizard';
import type { SessionGuard } from '@/hooks/useSessionGuard';

interface TripCreationInput {
  wizard: TripWizard;
  organizationId: string;
  sessionGuard: SessionGuard;
}

export const tripPath = (tripId: string): string => `/dashboard/organisator/reizen/${tripId}`;

export function useTripCreation({ wizard, organizationId, sessionGuard }: TripCreationInput) {
  const router = useRouter();
  const translateRefusals = useTranslations('trips.refusals');
  const createTrip = useCreateTrip();
  const guides = useOrganizationGuides(organizationId);
  const { data: accommodations = [] } = useActiveAccommodations();
  const { data: cities = [] } = useActiveCities();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { trip, mode, progress, setProgress, discardDraft } = wizard;

  const createTripRow = async (): Promise<string> => {
    const guide = guides.find((candidate) => candidate.id === trip.lead_guide_id);
    const guideName = guide ? guideNameOf(guide) : null;
    const formData = tripPayloadOf({ trip, guideName, mode });
    return (await createTrip.mutateAsync({ organizationId, formData })).id;
  };

  const create = async (): Promise<void> => {
    if (isSaving || !(await sessionGuard.ensureSession())) {
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const tripId = await createTripInParts({
        toCreate: { trip, mode, references: { accommodations, cities } },
        services: {
          createTrip: createTripRow,
          trips: tripService,
          saveRoomTypes: newTripService.saveRoomTypes,
        },
        progress,
        onProgress: setProgress,
      });
      discardDraft();
      router.push(tripPath(tripId));
    } catch (failure: unknown) {
      setIsSaving(false);
      if (isUnauthorizedFailure(failure)) {
        sessionGuard.handleSessionExpired();
        return;
      }
      const message = failure instanceof Error ? failure.message : '';
      setError(resolveSubmitError(message, translateRefusals));
    }
  };

  return { create, isSaving, error };
}
