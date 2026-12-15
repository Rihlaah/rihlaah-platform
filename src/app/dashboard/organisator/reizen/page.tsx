'use client';

import React, { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { tripService } from '@/lib/database';
import { calculateTripStatus, getTripStatusColor } from '@/lib/helpers/trip-utils';
import { supabase } from '@/lib/supabase/client';
import { formatDateNumeric } from '@/lib/utils/date-time';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import LoadErrorPanel from '@/components/dashboard/LoadErrorPanel';
import TripGuidesCell from '@/components/dashboard/TripGuidesCell';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import StandardModal from '@/components/modals/StandardModal';
import TripSettingsModal from '@/components/modals/TripSettingsModal';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useTripSummaries } from '@/hooks/queries/useTrips';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Translate } from '@/lib/i18n/translate';
import type { Trip } from '@/lib/types';

interface NewTripNavigationContext {
  organizationId: string;
  router: ReturnType<typeof useRouter>;
  onLimitReached: (maxTrips: number) => void;
}

async function navigateToNewTrip(context: NewTripNavigationContext): Promise<void> {
  const { organizationId, router, onLimitReached } = context;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      router.push('/dashboard/organisator/reizen/nieuw');
      return;
    }
    const result = await checkTripLimit(organizationId, session.access_token);
    if ('error' in result || result.allowed) {
      router.push('/dashboard/organisator/reizen/nieuw');
      return;
    }
    onLimitReached(result.maxTrips);
  } catch {
    router.push('/dashboard/organisator/reizen/nieuw');
  }
}

function getLimitModalMessage(maxActieveReizen: number | null, translate: Translate): string {
  if (maxActieveReizen !== null && maxActieveReizen > 0) {
    return translate('limitReached', { maxTrips: maxActieveReizen });
  }
  return translate('noSubscription');
}

// Reads the organization id off the current user with a safe fallback.
// Extracted so the optional-chaining/nullish-coalescing lookup lives in one
// place instead of being duplicated (once for the query hook, once for the
// settings modal) directly inside ReizenPage.
function resolveOrganizationId(user: { organization_id?: string } | null | undefined): string {
  return user?.organization_id ?? '';
}

interface EmptyStateFlags {
  showSearchEmpty: boolean;
  showNoTrips: boolean;
}

interface TripsEmptyStateProps extends EmptyStateFlags {
  searchTerm: string;
  loading: boolean;
}

function TripsEmptyState({
  showSearchEmpty,
  showNoTrips,
  searchTerm,
  loading,
}: TripsEmptyStateProps) {
  const translate = useTranslations('trips.list');
  if (loading || (!showSearchEmpty && !showNoTrips)) {
    return null;
  }
  return (
    <div className="py-12 text-center">
      {showSearchEmpty && (
        <p className="text-base text-gray-500">{translate('emptySearch', { searchTerm })}</p>
      )}
      {showNoTrips && <p className="text-base text-gray-500">{translate('empty')}</p>}
    </div>
  );
}

function resolveEmptyStateFlags(
  sortedTrips: Trip[],
  allTrips: Trip[],
  searchTerm: string,
): EmptyStateFlags {
  const hasNoResults = sortedTrips.length === 0;
  const hasSearch = Boolean(searchTerm.trim());
  return {
    showSearchEmpty: hasNoResults && hasSearch,
    showNoTrips: hasNoResults && !hasSearch && allTrips.length === 0,
  };
}

const STATUS_SORT_ORDER = { planned: 0, on_trip: 1, archived: 2 };

function getTripSortValue(trip: Trip, field: string): Date | number {
  if (field === 'start_date') {
    return new Date(trip.start_date);
  }
  if (field === 'end_date') {
    return new Date(trip.end_date);
  }
  if (field === 'status') {
    return STATUS_SORT_ORDER[trip.status as keyof typeof STATUS_SORT_ORDER] ?? 3;
  }
  return 0;
}

function buildTripComparator(
  sortField: string | null,
  sortDirection: 'asc' | 'desc',
): (tripA: Trip, tripB: Trip) => number {
  return (tripA: Trip, tripB: Trip): number => {
    if (!sortField) {
      return 0;
    }
    const valueA = getTripSortValue(tripA, sortField);
    const valueB = getTripSortValue(tripB, sortField);
    if (valueA < valueB) {
      return sortDirection === 'asc' ? -1 : 1;
    }
    if (valueA > valueB) {
      return sortDirection === 'asc' ? 1 : -1;
    }
    return 0;
  };
}

function filterTripsBySearch(trips: Trip[], searchTerm: string): Trip[] {
  const trimmed = searchTerm.trim();
  if (!trimmed) {
    return trips;
  }
  const search = trimmed.toLowerCase();
  return trips.filter((trip) => (trip.trip_name || '').toLowerCase().includes(search));
}

function formatDate(dateString: string): string {
  return formatDateNumeric(dateString) || '-';
}

type TripLimitCheckResult =
  { allowed: true } | { allowed: false; maxTrips: number } | { error: true };

async function checkTripLimit(
  organizationId: string,
  accessToken: string,
): Promise<TripLimitCheckResult> {
  // Perf: the active-trips count and the subscription-limits HTTP call are
  // independent. Issuing both concurrently halves the perceived wait on the
  // "Nieuwe reis aanmaken" button click.
  const [activeTripsCount, response] = await Promise.all([
    tripService.getActiveTripsCount(organizationId),
    fetch(`/api/subscription-plans/limits?organization_id=${organizationId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  ]);
  if (!response.ok) {
    return { error: true };
  }
  const { limits } = await response.json();
  if (!limits) {
    return { allowed: false, maxTrips: 0 };
  }
  const limitExceeded =
    limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen;
  if (limitExceeded) {
    return { allowed: false, maxTrips: limits.maxActieveReizen };
  }
  return { allowed: true };
}

export default function ReizenPage() {
  const router = useRouter();
  const translate = useTranslations('trips.list');
  const translateStatus = useTranslations('trips.status');
  const translateSettings = useTranslations('trips.settings');
  const translateCommon = useTranslations('common');

  const {
    data: user,
    isPending: userPending,
    error: userError,
    refetch: refetchUser,
  } = useCurrentUser();
  const organizationId = resolveOrganizationId(user);

  // Perf: list view only needs summary fields. getSummaryByOrganizationId
  // skips trip_pilgrims/groups/trip_accommodations nested selects.
  const {
    data: tripsData,
    isPending: tripsPending,
    error: tripsError,
    refetch: refetchTrips,
  } = useTripSummaries(organizationId);
  const trips = tripsData ?? [];
  const loading = !userError && (userPending || tripsPending);
  const error = userError || tripsError ? translate('loadError') : null;
  // The trips query stays disabled until the user is known, so retry both.
  const retryLoading = () => {
    void refetchUser();
    void refetchTrips();
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [maxActieveReizen, setMaxActieveReizen] = useState<number | null>(null);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  useDashboardGuard();

  const filteredTrips = filterTripsBySearch(trips, searchTerm);
  const sortedTrips = [...filteredTrips].sort(buildTripComparator(sortField, sortDirection));
  const emptyState = resolveEmptyStateFlags(sortedTrips, trips, searchTerm);
  const limitModalMessage = getLimitModalMessage(maxActieveReizen, translate);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Define columns for DashboardTable
  const columns: Column<Trip>[] = [
    {
      header: translate('columns.tripName'),
      render: (trip) => (
        <span className="font-medium">
          <bdi>{trip.trip_name}</bdi>
        </span>
      ),
    },
    {
      header: translate('columns.startDate'),
      render: (trip) => formatDate(trip.start_date),
      sortable: true,
      field: 'start_date',
    },
    {
      header: translate('columns.endDate'),
      render: (trip) => formatDate(trip.end_date),
      sortable: true,
      field: 'end_date',
    },
    {
      header: translate('columns.groups'),
      render: (trip) => trip.groups_count || 0,
    },
    {
      header: translate('columns.pilgrims'),
      render: (trip) => trip.pilgrim_count || 0,
    },
    {
      header: translate('columns.guides'),
      render: (trip) => <TripGuidesCell guidesInfo={trip.guides_info} />,
    },
    {
      header: translate('columns.status'),
      render: (trip) => {
        const status = calculateTripStatus(trip.start_date, trip.end_date);
        return (
          <span
            className={`inline-flex rounded-full px-3 py-1 text-base font-semibold ${getTripStatusColor(status)}`}
          >
            {translateStatus(status)}
          </span>
        );
      },
      sortable: true,
      field: 'status',
    },
  ];

  const handleTripClick = (trip: Trip) => {
    // Navigate to trip details page
    router.push(`/dashboard/organisator/reizen/${trip.id}`);
  };

  const handleNewTripClick = useCallback(async () => {
    if (!user?.organization_id) {
      return;
    }
    await navigateToNewTrip({
      organizationId: user.organization_id,
      router,
      onLimitReached: (maxTrips) => {
        setMaxActieveReizen(maxTrips);
        setShowLimitModal(true);
      },
    });
  }, [user?.organization_id, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="reizen" />
        <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="mb-6 h-10 w-1/3 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white shadow">
              <div className="h-12 rounded-t-lg bg-gray-200"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 border-b border-gray-200 bg-gray-100"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="reizen" />
        <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
          <LoadErrorPanel message={error} onRetry={retryLoading} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title={translate('title')} />

          <div className="flex items-center gap-4">
            {/* Search */}
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
                <svg
                  className="h-5 w-5 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <input
                type="text"
                placeholder={translateCommon('actions.search')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 rounded-lg border border-gray-300 py-2 ps-10 pe-3 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              />
            </div>

            {/* New Trip Button */}
            <button
              onClick={handleNewTripClick}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              {translate('newTrip')}
            </button>

            {/* Settings Icon */}
            <button
              onClick={() => setShowSettingsModal(true)}
              className="p-2 text-yellow-400 transition-colors hover:text-yellow-500"
              aria-label={translateSettings('title')}
            >
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Trips Table */}
        <DashboardTable
          data={sortedTrips}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handleTripClick}
          loading={false}
        />

        <TripsEmptyState
          showSearchEmpty={emptyState.showSearchEmpty}
          showNoTrips={emptyState.showNoTrips}
          searchTerm={searchTerm}
          loading={loading}
        />
      </div>

      {/* Trip Settings Modal */}
      <TripSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        organizationId={organizationId}
        onSettingsUpdated={() => {
          // Settings updated — no action needed currently
        }}
      />

      {/* Trip Limit Modal */}
      <StandardModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title={translate('limitTitle')}
      >
        <p className="text-center text-gray-600">{limitModalMessage}</p>
      </StandardModal>
    </div>
  );
}
