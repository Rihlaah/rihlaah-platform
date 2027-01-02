import { Fragment } from 'react';
import { useTranslations } from 'next-intl';

import { airportCity, flightCardsOf, journeyOf, tripDateOf } from '../domain/flight-journey';
import { useDurationText } from './duration-text';
import { FlightCard } from './FlightCard';
import { FlightEditor } from './FlightEditor';

import type { Direction, TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from '../hooks/use-trip-wizard';

interface FlightListProps {
  direction: Direction;
  data: TripCreationData;
  update: UpdateTrip;
  /** Positions of the flights whose fields are shown. */
  openFlights: number[];
  onOpenChange: (openFlights: number[]) => void;
}

function Layover({ city, minutes }: { city: string; minutes: number | null }) {
  const translate = useTranslations('trips.create.flights');
  const durationText = useDurationText();
  return minutes === null ? null : (
    <p className="px-4 pt-4 text-sm text-gray-600">
      {translate('layover', { city, duration: durationText(minutes) })}
    </p>
  );
}

export function FlightList(props: FlightListProps) {
  const { direction, data, update, openFlights, onOpenChange } = props;
  const cards = flightCardsOf(journeyOf(data, direction), tripDateOf(data, direction));
  const toggle = (index: number) =>
    onOpenChange(
      openFlights.includes(index)
        ? openFlights.filter((open) => open !== index)
        : [...openFlights, index],
    );
  return (
    <div className="pt-1">
      {cards.map((card, index) => (
        <Fragment key={index}>
          <Layover city={airportCity(card.segment.departure_airport)} minutes={card.layover} />
          <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
            <FlightCard
              card={card}
              isOpen={openFlights.includes(index)}
              onToggle={() => toggle(index)}
            />
            {openFlights.includes(index) && (
              <FlightEditor direction={direction} index={index} data={data} update={update} />
            )}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
