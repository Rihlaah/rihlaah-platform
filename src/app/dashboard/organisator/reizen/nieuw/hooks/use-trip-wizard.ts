import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';

import { HAJJ_TRIP_TYPE, requestedTripType, TRIP_TYPE_PARAM } from '@/lib/utils/trip-type';
import { useNewTripSettings } from '@/hooks/queries/useSettings';
import { useAppLocale } from '@/hooks/useAppLocale';

import { NOTHING_CREATED } from '../domain/create-trip';
import { WIZARD_STEPS } from '../domain/step-problem';
import {
  loadTripDraft,
  removeTripDraft,
  restoredTripData,
  saveTripDraft,
} from '../domain/trip-draft';
import { proposedTripName, tripNameOf } from '../domain/trip-name';
import { emptyTripData } from '../domain/wizard-data';
import { plannedTrip } from '../domain/wizard-logistics';

import type { CreationProgress } from '../domain/create-trip';
import type { WizardStep } from '../domain/step-problem';
import type { DraftOwner } from '../domain/trip-draft';
import type { TripCreationData } from '../domain/wizard-data';
import type { TripType } from '@/lib/utils/trip-type';

export type UpdateTrip = (change: (data: TripCreationData) => TripCreationData) => void;

interface WizardState {
  view: 'start' | WizardStep;
  data: TripCreationData;
  progress: CreationProgress;
}

function isUntouched(data: TripCreationData): boolean {
  return JSON.stringify(data) === JSON.stringify(emptyTripData(data.trip_type));
}

const typeOfUrl = (): TripType =>
  requestedTripType(new URLSearchParams(window.location.search).get(TRIP_TYPE_PARAM));

// Card #766: the Hadj section opens the wizard with Hadj preselected, so a draft of another type
// waits on the start screen.
function initialState(owner: DraftOwner, startType: TripType): WizardState {
  const draft = loadTripDraft(owner);
  if (!draft) {
    const data = emptyTripData(startType);
    return { view: 'start', data, progress: NOTHING_CREATED };
  }
  const isOtherType = startType === HAJJ_TRIP_TYPE && draft.data.trip_type !== HAJJ_TRIP_TYPE;
  const canWait = isOtherType && !draft.progress?.tripId;
  return {
    view: canWait ? 'start' : draft.step,
    data: draft.data,
    progress: draft.progress ?? NOTHING_CREATED,
  };
}

/** Keeps the draft in the browser while the organizer works on the steps. */
function useSavedDraft(owner: DraftOwner, { view, data, progress }: WizardState) {
  const [isFinished, setIsFinished] = useState(false);
  const { userId, organizationId } = owner;
  useEffect(() => {
    if (view === 'start' || isFinished) {
      return;
    }
    // A fresh start replaces the earlier draft.
    if (isUntouched(data)) {
      removeTripDraft({ userId, organizationId });
      return;
    }
    saveTripDraft({ userId, organizationId }, { data, step: view, progress });
  }, [userId, organizationId, view, data, progress, isFinished]);

  return useCallback(() => {
    setIsFinished(true);
    removeTripDraft({ userId, organizationId });
  }, [userId, organizationId]);
}

/** The trip with everything that follows from what was entered, and the name it will get. */
function usePlannedTrip(data: TripCreationData, organizationId: string) {
  const { schedule, roomCountMode } = useNewTripSettings(organizationId);
  const translate = useTranslations('trips.create.tripName');
  const locale = useAppLocale();
  const trip = useMemo(() => {
    const planned = plannedTrip(data, schedule);
    const proposal = proposedTripName(planned, translate, locale);
    return { ...planned, trip_name: tripNameOf(data, proposal) };
  }, [data, schedule, translate, locale]);
  return { trip, schedule, mode: data.room_count_mode ?? roomCountMode };
}

export function useTripWizard(owner: DraftOwner) {
  const [startType] = useState(typeOfUrl);
  const [state, setState] = useState<WizardState>(() => initialState(owner, startType));
  const discardDraft = useSavedDraft(owner, state);
  const planned = usePlannedTrip(state.data, owner.organizationId);

  const update: UpdateTrip = useCallback((change) => {
    setState((previous) => ({ ...previous, data: change(previous.data) }));
  }, []);
  const show = useCallback((view: WizardState['view']) => {
    setState((previous) => ({ ...previous, view }));
  }, []);
  const setProgress = useCallback((progress: CreationProgress) => {
    setState((previous) => ({ ...previous, progress }));
  }, []);
  const begin = useCallback((data: TripCreationData) => {
    setState({ view: WIZARD_STEPS[0], data, progress: NOTHING_CREATED });
  }, []);
  // After signing in again the guard hands back the form; the step is in the draft of the browser.
  const restore = useCallback((draft: TripCreationData) => {
    setState((previous) => ({
      ...previous,
      data: restoredTripData(draft),
      view: previous.view === 'start' ? WIZARD_STEPS[0] : previous.view,
    }));
  }, []);

  return {
    ...state,
    ...planned,
    startType,
    isDirty: !isUntouched(state.data),
    update,
    show,
    setProgress,
    begin,
    restore,
    discardDraft,
  };
}

export type TripWizard = ReturnType<typeof useTripWizard>;
