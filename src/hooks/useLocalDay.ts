'use client';

import { DEFAULT_ORGANIZATION_TIME_ZONE } from '@/lib/utils/date-time';
import { formatMoment } from '@/lib/utils/time-zone/moment-format';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

/** Writes a moment as its calendar day for the viewer, for use inside a sentence. */
export function useLocalDay(): (moment: string | null) => string {
  const zone = useDeviceTimeZone() ?? DEFAULT_ORGANIZATION_TIME_ZONE;
  return (moment) => formatMoment(moment, zone, 'date') ?? '';
}
