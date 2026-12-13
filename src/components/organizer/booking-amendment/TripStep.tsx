'use client';

import { formatDateNumeric } from '@/lib/utils/date-time';

import { FieldLabel, SelectInput, WizardNotice } from './WizardControls';

import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { AmendmentOptionTrip } from '@/lib/services/booking/amendment/amendment-options';
import type { Dispatch } from 'react';

export function describeTrip(trip: AmendmentOptionTrip): string {
  const dates = [trip.start_date, trip.end_date]
    .map((date) => (date ? formatDateNumeric(date) : ''))
    .filter(Boolean)
    .join(' – ');
  return dates ? `${trip.name} (${dates})` : trip.name;
}

interface TripStepProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
  targetError: string | null;
}

/** Card #646 step 0 — Reis: keep the trip or move the whole booking to another open trip. */
export default function TripStep({ state, context, dispatch, targetError }: TripStepProps) {
  const { base } = context;
  return (
    <div className="space-y-4" data-testid="amendment-step-trip">
      <p className="text-gray-800">
        <span className="font-medium">Huidige reis:</span> {describeTrip(base.current_trip)}
      </p>
      <div>
        <FieldLabel htmlFor="amendment-trip">Verplaatsen naar reis</FieldLabel>
        <SelectInput
          id="amendment-trip"
          value={state.tripId ?? ''}
          onChange={(event) => dispatch({ type: 'selectTrip', tripId: event.target.value || null })}
        >
          <option value="">Geen wijziging</option>
          {base.trips.map((trip) => (
            <option key={trip.id} value={trip.id}>
              {describeTrip(trip)}
            </option>
          ))}
        </SelectInput>
      </div>
      <p className="text-sm text-gray-600">
        Wil je één persoon naar een andere reis verplaatsen? Verwijder die persoon uit deze boeking
        en maak een nieuwe boeking voor de andere reis.
      </p>
      {targetError && <WizardNotice tone="error">{targetError}</WizardNotice>}
    </div>
  );
}
