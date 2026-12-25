'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { calculateTripStatus, getTripStatusColor } from '@/lib/helpers/trip-utils';
import { formatDateNumeric } from '@/lib/utils/date-time';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';

import type { Trip } from '@/lib/types';

function TripStatusBadge({ trip }: { trip: Trip }) {
  const translate = useTranslations('trips.status');
  const status = calculateTripStatus(trip.start_date, trip.end_date);
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-base font-semibold ${getTripStatusColor(status)}`}
    >
      {translate(status)}
    </span>
  );
}

function useColumns(): Column<Trip>[] {
  const translate = useTranslations('trips.list.columns');
  return [
    {
      header: translate('tripName'),
      render: (trip) => (
        <span className="font-medium">
          <bdi>{trip.trip_name}</bdi>
        </span>
      ),
    },
    { header: translate('startDate'), render: (trip) => formatDateNumeric(trip.start_date) },
    { header: translate('endDate'), render: (trip) => formatDateNumeric(trip.end_date) },
    { header: translate('pilgrims'), render: (trip) => trip.pilgrim_count || 0 },
    { header: translate('status'), render: (trip) => <TripStatusBadge trip={trip} /> },
  ];
}

/** Card #766: a Hajj trip is opened on the same trip page as any other trip. */
export default function HajjTripsTable({ trips }: { trips: Trip[] }) {
  const router = useRouter();
  const columns = useColumns();
  return (
    <DashboardTable
      data={trips}
      columns={columns}
      onRowClick={(trip) => router.push(`/dashboard/organisator/reizen/${trip.id}`)}
    />
  );
}
