// The wizard's draft in this browser, one per user and organization (card #853).

import { journeyOf } from './flight-journey';
import { withNumbersOfJourney } from './flight-lookup';
import { WIZARD_STEPS } from './step-problem';
import { emptyTripData } from './wizard-data';

import type { CreationProgress } from './create-trip';
import type { WizardStep } from './step-problem';
import type { Direction, TripCreationData } from './wizard-data';

const KEY_PREFIX = 'rihlaah.new-trip-draft';
const VERSION = 1;

export interface DraftOwner {
  userId: string;
  organizationId: string;
}

export interface TripDraft {
  data: TripCreationData;
  step: WizardStep;
  /** Present once the trip exists but not all of its parts. */
  progress?: CreationProgress;
}

const keyOf = ({ userId, organizationId }: DraftOwner): string =>
  `${KEY_PREFIX}.${userId}.${organizationId}`;

function withKnownNumbers(data: TripCreationData, direction: Direction): TripCreationData {
  const isTyped = Boolean(data.flight_numbers[direction]);
  const hasNumbers = journeyOf(data, direction).some((segment) => segment.flight_number);
  return !isTyped && hasNumbers ? withNumbersOfJourney(data, direction) : data;
}

/** A stored draft with every field of today: one saved before a release can lack some. */
export function restoredTripData(
  stored: Partial<TripCreationData> & { city_count?: number },
): TripCreationData {
  const { city_count: cityCount, ...fields } = stored;
  const empty = emptyTripData();
  const data: TripCreationData = {
    ...empty,
    ...fields,
    trip_name_edited: fields.trip_name_edited ?? Boolean(fields.trip_name),
    cities: (fields.cities ?? empty.cities).slice(0, cityCount),
  };
  const transportModes = data.cities.slice(1).map((_, index) => {
    return data.transportModes[index] ?? { mode: '' };
  });
  return withKnownNumbers(withKnownNumbers({ ...data, transportModes }, 'heen'), 'terug');
}

// Storage can be full, blocked or edited by hand; the wizard then works without a draft.
export function saveTripDraft(owner: DraftOwner, draft: TripDraft): void {
  try {
    window.localStorage.setItem(keyOf(owner), JSON.stringify({ version: VERSION, ...draft }));
  } catch {
    return;
  }
}

export function loadTripDraft(owner: DraftOwner): TripDraft | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(keyOf(owner)) ?? 'null');
    if (stored?.version !== VERSION || !stored.data) {
      return null;
    }
    const step = WIZARD_STEPS.includes(stored.step) ? stored.step : WIZARD_STEPS[0];
    return { data: restoredTripData(stored.data), step, progress: stored.progress };
  } catch {
    return null;
  }
}

export function removeTripDraft(owner: DraftOwner): void {
  try {
    window.localStorage.removeItem(keyOf(owner));
  } catch {
    return;
  }
}
