'use client';

import { resolveDefaultFormZone } from '@/lib/utils/time-zone/form-zone';
import { findStayZone } from '@/lib/utils/time-zone/stay-zone';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

import type { StayZone, StayZoneSource } from '@/lib/utils/time-zone/stay-zone';

interface ActivityFormZoneInput {
  /** Date typed in the form (YYYY-MM-DD). */
  date: string;
  /** Zone the organiser picked; '' while they have not picked one. */
  chosenZone: string;
  /** Zone stored on the activity being edited; null/undefined for old or new items. */
  storedZone: string | null | undefined;
  isNewItem: boolean;
  stays: StayZoneSource[];
}

interface ActivityFormZone {
  /** Zone to show and to save. */
  timeZone: string;
  /** Zone of the stay on `date`, for the hint. */
  stay: StayZone | null;
}

/** The zone of the activity form: the organiser's pick, else the default of contract 2.4. */
export function useActivityFormZone(input: ActivityFormZoneInput): ActivityFormZone {
  const deviceZone = useDeviceTimeZone();
  const stay = findStayZone(input.stays, input.date);
  const defaultZone = resolveDefaultFormZone({
    storedZone: input.storedZone,
    isNewItem: input.isNewItem,
    stay,
    deviceZone,
  });
  return { timeZone: input.chosenZone || defaultZone, stay };
}
