'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { HAJJ_TRIP_TYPE, NEW_HAJJ_TRIP_PATH } from '@/lib/utils/trip-type';
import PageTitle from '@/components/layout/PageTitle';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useTripSummaries } from '@/hooks/queries/useTrips';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useHajjModuleState } from '@/hooks/useHajjModuleEnabled';

import HajjTripsTable from './HajjTripsTable';

function TripList() {
  const translate = useTranslations('hajj.trips');
  const { data: user } = useCurrentUser();
  const {
    data: trips,
    isPending,
    isError,
  } = useTripSummaries(user?.organization_id ?? '', HAJJ_TRIP_TYPE);

  if (isError) {
    return (
      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
        {translate('loadError')}
      </p>
    );
  }
  if (isPending) {
    return (
      <div
        role="status"
        aria-label={translate('loading')}
        className="h-48 animate-pulse rounded-lg bg-gray-100"
      />
    );
  }
  if (trips.length === 0) {
    return <p className="py-12 text-center text-gray-500">{translate('empty')}</p>;
  }
  return <HajjTripsTable trips={trips} />;
}

/** Card #766: the Hajj trips of the organisation. No new one with the module off. */
export default function HajjTripsPage() {
  useDashboardGuard();
  const translate = useTranslations('hajj.trips');
  const moduleState = useHajjModuleState(true);

  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <PageTitle title={translate('title')} />
        {moduleState === 'on' && (
          <Link
            href={NEW_HAJJ_TRIP_PATH}
            className="rounded-lg bg-yellow-500 px-5 py-2 font-medium text-white hover:bg-yellow-600"
          >
            {translate('create')}
          </Link>
        )}
      </div>
      {moduleState === 'read-only' && (
        <p className="mb-6 rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-yellow-800">
          {translate('readOnly')}
        </p>
      )}
      <TripList />
    </div>
  );
}
