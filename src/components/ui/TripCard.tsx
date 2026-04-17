'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';

interface TripCardProps {
  trip: {
    id: string;
    reisnaam: string;
    startdatum: string;
    einddatum: string;
    guide_naam?: string;
    aantal_pelgrims?: number;
    hoofdstad?: string;
    status?: string;
    begeleider?: {
      id: string;
      voornaam: string;
      achternaam: string;
    };
    trip_pilgrims?: Array<{ id: string }>;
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

export default function TripCard({
  trip,
  showLocation: _showLocation = true,
  locationText,
}: TripCardProps) {
  const router = useRouter();

  const handleClick = () => {
    router.push(`/dashboard/organisator/reizen/${trip.id}`);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL');
  };

  const getCurrentLocation = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Reset time to start of day

    // Check if trip is currently active (between start and end date OR status is 'op_reis')
    const startDate = new Date(trip.startdatum);
    const endDate = new Date(trip.einddatum);
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(0, 0, 0, 0);

    const isTripActive =
      trip.status === 'op_reis' ||
      (today >= startDate && today <= endDate && trip.status !== 'gearchiveerd');

    // If trip is not active, show "Nog niet op reis"
    if (!isTripActive) {
      return 'Nog niet op reis';
    }

    // If no accommodations, show "Onbekend"
    if (!trip.trip_accommodations || trip.trip_accommodations.length === 0) {
      return 'Onbekend';
    }

    // Find the accommodation where today falls between check_in_date and check_out_date
    const currentAccommodation = trip.trip_accommodations.find((acc) => {
      const checkIn = new Date(acc.check_in_date);
      const checkOut = new Date(acc.check_out_date);

      checkIn.setHours(0, 0, 0, 0);
      checkOut.setHours(0, 0, 0, 0);

      return today >= checkIn && today <= checkOut;
    });

    return currentAccommodation ? currentAccommodation.city : 'Onbekend';
  };

  return (
    <div
      className="cursor-pointer rounded-lg border border-gray-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
      onClick={handleClick}
    >
      <div className="flex items-center justify-between">
        {/* Left Section - Trip Info */}
        <div className="flex-1">
          <h3 className="mb-1 text-base font-semibold text-gray-800">{trip.reisnaam}</h3>
          <p className="text-base text-gray-600">
            {formatDate(trip.startdatum)} t/m {formatDate(trip.einddatum)}
          </p>
        </div>

        {/* Right Section - Status/Metrics */}
        <div className="mr-8 grid grid-cols-3 gap-12">
          {/* Guide */}
          <div className="flex min-w-[150px] flex-col items-center justify-center">
            <div className="mb-2 flex h-[63px] items-center justify-center">
              <Image
                src="/icons/Guide_icon.png"
                alt="Guide"
                width={66}
                height={56}
                className="h-14 w-[66px]"
              />
            </div>
            <p className="text-center text-base leading-tight font-medium text-gray-600">
              {trip.begeleider
                ? `${trip.begeleider.voornaam} ${trip.begeleider.achternaam}`
                : 'Geen begeleider'}
            </p>
          </div>

          {/* Pilgrim Count */}
          <div className="flex min-w-[150px] flex-col items-center justify-center">
            <div className="mb-2 flex h-[63px] items-center justify-center">
              <Image
                src="/icons/Pilgrims_icon.png"
                alt="Pilgrims"
                width={67}
                height={63}
                className="h-[63px] w-[67px]"
              />
            </div>
            <p className="text-center text-base font-medium text-gray-600">
              {trip.trip_pilgrims ? trip.trip_pilgrims.length : 0}
            </p>
          </div>

          {/* Location/Status */}
          <div className="flex min-w-[150px] flex-col items-center justify-center">
            <div className="mb-2 flex h-[63px] items-center justify-center">
              <Image
                src="/icons/Location_icon.png"
                alt="Location"
                width={50}
                height={50}
                className="h-[50px] w-[50px]"
              />
            </div>
            <p className="text-center text-base leading-tight font-medium text-gray-600">
              {locationText || getCurrentLocation()}
            </p>
          </div>
        </div>

        {/* Navigation Arrow */}
        <Image
          src="/icons/Arrow_icon.png"
          alt="Navigate"
          width={40}
          height={40}
          className="h-10 w-10"
        />
      </div>
    </div>
  );
}
