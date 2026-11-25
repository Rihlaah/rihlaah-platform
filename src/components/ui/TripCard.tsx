'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { formatDateNumericDutch } from '@/lib/utils/date-utils';

interface TripCardProps {
  trip: {
    id: string;
    trip_name: string;
    start_date: string;
    end_date: string;
    guide_naam?: string;
    aantal_pelgrims?: number;
    hoofdstad?: string;
    status?: string;
    begeleider?: {
      id: string;
      first_name: string;
      last_name: string;
    };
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

function isTripCurrentlyActive(trip: TripCardProps['trip']) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startDate = new Date(trip.start_date);
  const endDate = new Date(trip.end_date);
  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(0, 0, 0, 0);

  return (
    trip.status === 'on_trip' ||
    (today >= startDate && today <= endDate && trip.status !== 'archived')
  );
}

function findCurrentCity(
  accommodations: NonNullable<TripCardProps['trip']['trip_accommodations']>,
) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const current = accommodations.find((acc) => {
    const checkIn = new Date(acc.check_in_date);
    const checkOut = new Date(acc.check_out_date);
    checkIn.setHours(0, 0, 0, 0);
    checkOut.setHours(0, 0, 0, 0);
    return today >= checkIn && today <= checkOut;
  });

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
function getGuideLabel(trip: TripCardProps['trip']) {
  return trip.begeleider ? `${trip.begeleider.first_name} ${trip.begeleider.last_name}` : '-';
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
