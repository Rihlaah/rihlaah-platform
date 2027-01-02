import { useTranslations } from 'next-intl';

import { nightsDifference } from '../domain/night-count';

import type { TripCreationData } from '../domain/wizard-data';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

// Card #855: says when the entered nights do not match the return flight. It never blocks.

interface NightsWarningProps {
  data: TripCreationData;
  settings: TripScheduleSettings;
  className?: string;
}

export function NightsWarning({ data, settings, className = '' }: NightsWarningProps) {
  const translate = useTranslations('trips.create.nightsWarning');
  const difference = nightsDifference(data, settings);
  if (!difference) {
    return null;
  }
  return (
    <p role="status" className={`text-orange-900 ${className}`}>
      {difference < 0
        ? translate('missing', { count: -difference })
        : translate('extra', { count: difference })}
    </p>
  );
}
