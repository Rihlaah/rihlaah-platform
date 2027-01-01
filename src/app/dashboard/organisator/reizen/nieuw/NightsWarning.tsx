import { useTranslations } from 'next-intl';

import { nightsDifference } from './wizard-night-count';

import type { TripCreationData } from './wizard-logistics';

// Card #855: says when the entered nights do not match the return flight. It never blocks.

interface NightsWarningProps {
  data: TripCreationData;
  /** The organization's first night limit as HH:MM. */
  limit: string;
}

export function NightsWarning({ data, limit }: NightsWarningProps) {
  const translate = useTranslations('trips.create.nightsWarning');
  const difference = nightsDifference(data, limit);
  if (!difference) {
    return null;
  }
  return (
    <p
      role="status"
      className="rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-lg text-orange-900"
    >
      {difference < 0
        ? translate('missing', { count: -difference })
        : translate('extra', { count: difference })}
    </p>
  );
}
