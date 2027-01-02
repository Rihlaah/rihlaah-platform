import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { hasFlights, journeyOf } from '../domain/flight-journey';
import { useJourneyLookup } from '../hooks/use-journey-lookup';
import { CARD_TITLE } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';
import { FlightList } from './FlightList';
import { JourneyForm } from './JourneyForm';
import { LookupMessage } from './LookupMessage';

import type { Direction, TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from '../hooks/use-trip-wizard';

interface JourneyCardProps {
  direction: Direction;
  data: TripCreationData;
  update: UpdateTrip;
  onSessionExpired: () => void;
}

export function JourneyCard(props: JourneyCardProps) {
  const { direction, data, update } = props;
  const translate = useTranslations('trips.create.flights');
  const [openFlights, setOpenFlights] = useState<number[]>([]);
  const lookup = useJourneyLookup({ ...props, onIncomplete: setOpenFlights });
  const title = direction === 'heen' ? translate('outbound') : translate('return');

  return (
    <WizardCard label={title}>
      <h2 className={`mb-4 ${CARD_TITLE}`}>{title}</h2>
      <JourneyForm direction={direction} data={data} update={update} lookup={lookup} />
      <LookupMessage message={lookup.message} />
      {hasFlights(journeyOf(data, direction)) && (
        <FlightList
          direction={direction}
          data={data}
          update={update}
          openFlights={openFlights}
          onOpenChange={setOpenFlights}
        />
      )}
    </WizardCard>
  );
}
