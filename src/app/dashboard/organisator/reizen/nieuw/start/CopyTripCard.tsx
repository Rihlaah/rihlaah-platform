import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useCopyableTrips, useTripCopy } from '../hooks/use-trip-copy';
import { DateField } from '../ui/DateField';
import { CARD_TITLE, OUTLINED_BUTTON } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';
import { CopyableTripList } from './CopyableTripList';

import type { TripCreationData } from '../domain/wizard-data';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

interface CopyTripCardProps {
  organizationId: string;
  settings: TripScheduleSettings;
  onCopied: (data: TripCreationData) => void;
}

export function CopyTripCard({ organizationId, settings, onCopied }: CopyTripCardProps) {
  const translate = useTranslations('trips.create.start');
  const trips = useCopyableTrips(organizationId);
  const { status, copy } = useTripCopy({ settings, onCopied });
  const [chosenId, setChosenId] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [isIncomplete, setIsIncomplete] = useState(false);
  const tripId = chosenId || trips.data?.[0]?.id;

  const handleCopy = () => {
    setIsIncomplete(!tripId || !departureDate);
    if (tripId && departureDate) {
      void copy(tripId, departureDate);
    }
  };
  const failure = isIncomplete ? 'chooseTripAndDate' : 'copyFailed';

  return (
    <WizardCard className="sm:p-7">
      <h2 className={CARD_TITLE}>{translate('copyTitle')}</h2>
      <p className="mt-4 mb-4 text-gray-600">{translate('copyText')}</p>
      <CopyableTripList trips={trips} chosenId={tripId} onChoose={setChosenId} />
      {Boolean(trips.data?.length) && (
        <div className="mt-4 space-y-4">
          <DateField
            label={translate('newDeparture')}
            value={departureDate}
            onChange={setDepartureDate}
          />
          {(isIncomplete || status === 'failed') && (
            <p role="alert" className="text-red-700">
              {translate(failure)}
            </p>
          )}
          <button
            type="button"
            onClick={handleCopy}
            disabled={status === 'copying'}
            className={OUTLINED_BUTTON}
          >
            {translate(status === 'copying' ? 'copying' : 'copyAction')}
          </button>
        </div>
      )}
    </WizardCard>
  );
}
