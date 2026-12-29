'use client';

import { DEFAULT_ORGANIZATION_TIME_ZONE, formatDateNumeric } from '@/lib/utils/date-time';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import UpgradeDroppedDialog from './UpgradeDroppedDialog';
import { FieldLabel, SelectInput, WizardNotice } from './WizardControls';

import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { AmendmentOptionTrip } from '@/lib/services/booking/amendment/amendment-options';
import type { Dispatch } from 'react';

export function describeTrip(trip: AmendmentOptionTrip, locale: EnabledLocale = 'nl'): string {
  const dates = [trip.start_date, trip.end_date]
    .map((date) => (date ? formatDateNumeric(date, DEFAULT_ORGANIZATION_TIME_ZONE, locale) : ''))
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

/** Card #646 step 0 — Reis: keep the trip or move the whole booking to another trip. */
export default function TripStep({ state, context, dispatch, targetError }: TripStepProps) {
  const { base } = context;
  const { translate, locale } = useAmendmentText();
  const pastLabels = {
    departed: translate('tripStep.departed'),
    archived: translate('tripStep.archived'),
  };
  return (
    <div className="space-y-4" data-testid="amendment-step-trip">
      <p className="text-gray-800">
        <span className="font-medium">{translate('tripStep.current')}</span>{' '}
        <bdi>{describeTrip(base.current_trip, locale)}</bdi>
      </p>
      <div>
        <FieldLabel htmlFor="amendment-trip">{translate('tripStep.moveTo')}</FieldLabel>
        <SelectInput
          id="amendment-trip"
          value={state.tripId ?? ''}
          onChange={(event) => dispatch({ type: 'selectTrip', tripId: event.target.value || null })}
        >
          <option value="">{translate('tripStep.noChange')}</option>
          {base.trips.map((trip) => (
            <option key={trip.id} value={trip.id}>
              {describeTrip(trip, locale)}
              {trip.past && ` · ${pastLabels[trip.past]}`}
            </option>
          ))}
        </SelectInput>
      </div>
      <p className="text-sm text-gray-600">{translate('tripStep.onePersonHint')}</p>
      {targetError && <WizardNotice tone="error">{targetError}</WizardNotice>}
      <UpgradeDroppedDialog state={state} context={context} dispatch={dispatch} />
    </div>
  );
}
