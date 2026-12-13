'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { todayInTimeZone } from '@/lib/helpers/trip-archive';
import { formatDateNumericDutch } from '@/lib/utils/date-utils';

interface TripCardProps {
  trip: {
    id: string;
    trip_name: string;
    start_date: string;
    end_date: string;
    guides_info?: string | null;
    aantal_pelgrims?: number;
    hoofdstad?: string;
    status?: string;
    trip_pilgrims?: Array<{ id: string }>;
    pilgrim_count?: number;
    trip_accommodations?: Array<{
      id: string;
      city: string;
      check_in_date: string;
      check_out_date: string;
    }>;
  };
  showLocation?: boolean;
  locationText?: string;
}

function formatDate(dateString: string) {
  return formatDateNumericDutch(dateString);
}

const ISO_DATE_LENGTH = 10;

/** Whether today's Dutch calendar day lies between two date-only values, both days included. */
function isTodayWithin(firstDay: string, lastDay: string): boolean {
  const today = todayInTimeZone();
  return firstDay.slice(0, ISO_DATE_LENGTH) <= today && today <= lastDay.slice(0, ISO_DATE_LENGTH);
}

function isTripCurrentlyActive(trip: TripCardProps['trip']) {
  return (
    trip.status === 'on_trip' ||
    (trip.status !== 'archived' && isTodayWithin(trip.start_date, trip.end_date))
  );
}

function findCurrentCity(
  accommodations: NonNullable<TripCardProps['trip']['trip_accommodations']>,
) {
  const current = accommodations.find((acc) =>
    isTodayWithin(acc.check_in_date, acc.check_out_date),
  );

  return current ? current.city : 'Onbekend';
}

function getCurrentLocation(trip: TripCardProps['trip']) {
  if (!isTripCurrentlyActive(trip)) {
    return 'Nog niet op reis';
  }
  if (!trip.trip_accommodations || trip.trip_accommodations.length === 0) {
    return 'Onbekend';
  }
  return findCurrentCity(trip.trip_accommodations);
}

function TripMetric({
  iconSrc,
  iconAlt,
  iconClass,
  label,
}: {
  iconSrc: string;
  iconAlt: string;
  iconClass: string;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center sm:min-w-[150px]">
      <div className="mb-2 flex h-[63px] items-center justify-center">
        <Image src={iconSrc} alt={iconAlt} width={67} height={63} className={iconClass} />
      </div>
      <p className="text-center text-base leading-tight font-medium text-gray-600">{label}</p>
    </div>
  );
}

// Card #604: a trip without a guide shows a neutral "-".
// Card #610: a trip can have several guides; the API sends them pre-formatted in guides_info.
function getGuideLabel(trip: TripCardProps['trip']) {
  return trip.guides_info || '-';
}

export default function TripCard({
  trip,
  showLocation: _showLocation = true,
  locationText,
}: TripCardProps) {
  const router = useRouter();

  return (
    <div
      className="cursor-pointer rounded-lg border border-gray-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
      onClick={() => router.push(`/dashboard/organisator/reizen/${trip.id}`)}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1">
          <h3 className="mb-1 text-base font-semibold text-gray-800">{trip.trip_name}</h3>
          <p className="text-base text-gray-600">
            {formatDate(trip.start_date)} t/m {formatDate(trip.end_date)}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:mr-8 sm:grid-cols-3 sm:gap-12">
          <TripMetric
            iconSrc="/icons/Guide_icon.png"
            iconAlt="Begeleider"
            iconClass="h-14 w-[66px]"
            label={getGuideLabel(trip)}
          />
          <TripMetric
            iconSrc="/icons/Pilgrims_icon.png"
            iconAlt="Pelgrims"
            iconClass="h-[63px] w-[67px]"
            label={String(trip.pilgrim_count ?? 0)}
          />
          <TripMetric
            iconSrc="/icons/Location_icon.png"
            iconAlt="Locatie"
            iconClass="h-[50px] w-[50px]"
            label={locationText || getCurrentLocation(trip)}
          />
        </div>

        <Image
          src="/icons/Arrow_icon.png"
          alt="Navigeer"
          width={40}
          height={40}
          className="h-10 w-10"
        />
      </div>
    </div>
  );
}
