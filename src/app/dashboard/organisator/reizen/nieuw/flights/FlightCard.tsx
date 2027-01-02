import { useTranslations } from 'next-intl';

import { formatDayOffset } from '@/lib/utils/time-zone/flight-timing';
import { useLeftToRight } from '@/hooks/useMoney';

import { airportCity, isFlightSegmentComplete } from '../domain/flight-journey';
import { useDayLabel } from '../hooks/use-day-label';
import { LINK_BUTTON } from '../ui/styles';

import type { FlightCard as FlightCardData } from '../domain/flight-journey';

interface FlightCardProps {
  card: FlightCardData;
  isOpen: boolean;
  onToggle: () => void;
}

interface FlightEndProps {
  time: string;
  airport: string;
  date: string;
  dayOffset?: number;
}

function FlightEnd({ time, airport, date, dayOffset = 0 }: FlightEndProps) {
  const translate = useTranslations('trips.timeZone');
  const dayLabel = useDayLabel();
  return (
    <div>
      <p className="text-gray-900">
        <span className="text-xl font-bold">{time || '--:--'}</span> {airportCity(airport)}
      </p>
      <p className="text-sm text-gray-600">
        {dayLabel(date)}
        {dayOffset !== 0 && (
          <span className="ms-1 rounded bg-yellow-100 px-1.5 py-0.5 font-bold text-yellow-900">
            {formatDayOffset(dayOffset, translate)}
          </span>
        )}
      </p>
    </div>
  );
}

/** One flight as it was found, with the button that opens its fields. */
export function FlightCard({ card, isOpen, onToggle }: FlightCardProps) {
  const translate = useTranslations('trips.create.flights');
  const isolate = useLeftToRight();
  const { segment } = card;
  return (
    <div className="grid items-center gap-3 sm:grid-cols-[3fr_5.5fr_6.5fr_6.5rem]">
      <div>
        <p className="font-bold text-gray-900">{isolate(segment.flight_number)}</p>
        <p className="text-sm text-gray-600">{segment.airline}</p>
        {!isFlightSegmentComplete(segment) && (
          <p className="text-sm font-bold text-orange-800">{translate('incomplete')}</p>
        )}
      </div>
      <FlightEnd
        time={segment.departure_time}
        airport={segment.departure_airport}
        date={card.departureDate}
      />
      <FlightEnd
        time={segment.arrival_time}
        airport={segment.arrival_airport}
        date={card.arrivalDate}
        dayOffset={card.dayOffset}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label={isOpen ? undefined : translate('editFlight', { number: segment.flight_number })}
        className={`justify-self-start sm:me-3 sm:justify-self-end ${LINK_BUTTON}`}
      >
        {isOpen ? translate('close') : translate('edit')}
      </button>
    </div>
  );
}
