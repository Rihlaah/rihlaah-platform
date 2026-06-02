'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { tripService, userService } from '@/lib/database';
import {
  calculateTripStatus,
  getTripStatusColor,
  getTripStatusText,
} from '@/lib/helpers/trip-utils';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import StandardModal from '@/components/modals/StandardModal';
import TripSettingsModal from '@/components/modals/TripSettingsModal';

import type { Trip, User } from '@/lib/types';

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
  } catch (err: unknown) {
    console.error('Error checking trip limit:', err);
    router.push('/dashboard/organisator/reizen/nieuw');
  }
}

function getLimitModalMessage(maxActieveReizen: number | null): string {
  if (maxActieveReizen !== null && maxActieveReizen > 0) {
    return `Het maximum van ${maxActieveReizen} actieve reizen is bereikt. Nieuwe reizen kunnen niet worden aangemaakt. Neem contact op met uw accountmanager om uw licentie aan te passen.`;
  }
  return 'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.';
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
  if (loading || (!showSearchEmpty && !showNoTrips)) {
    return null;
  }
  return (
    <div className="py-12 text-center">
      {showSearchEmpty && (
        <p className="text-base text-gray-500">
          Geen reizen gevonden met &quot;{searchTerm}&quot; in de trip_name
        </p>
      )}
      {showNoTrips && <p className="text-base text-gray-500">Geen reizen gevonden</p>}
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

async function resolveAuthUser(router: ReturnType<typeof useRouter>): Promise<User | null> {
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) {
    router.push('/login');
    return null;
  }
  const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
  if (!userData) {
    router.push('/login');
    return null;
  }
  return userData;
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
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

type TripLimitCheckResult =
  | { allowed: true }
  | { allowed: false; maxTrips: number }
  | { error: true };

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
  const [user, setUser] = useState<User | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [maxActieveReizen, setMaxActieveReizen] = useState<number | null>(null);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const router = useRouter();

  useEffect(() => {
    resolveAuthUser(router)
      .then(setUser)
      .catch(() => router.push('/login'));
  }, [router]);

  const loadTrips = useCallback(async () => {
    if (!user?.organization_id) {
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Perf: list view only needs summary fields. getSummaryByOrganizationId
      // skips trip_pilgrims/groups/trip_accommodations nested selects.
      const tripsData = await tripService.getSummaryByOrganizationId(user.organization_id);
      setTrips(tripsData);
    } catch (err: unknown) {
      console.error('Error loading trips:', err);
      setError('Er is een fout opgetreden bij het laden van de reizen');
    } finally {
      setLoading(false);
    }
  }, [user?.organization_id]);

  useEffect(() => {
    if (user) {
      loadTrips();
    }
  }, [user, loadTrips]);

  const filteredTrips = filterTripsBySearch(trips, searchTerm);
  const sortedTrips = [...filteredTrips].sort(buildTripComparator(sortField, sortDirection));
  const emptyState = resolveEmptyStateFlags(sortedTrips, trips, searchTerm);
  const limitModalMessage = getLimitModalMessage(maxActieveReizen);
  const organizationId = user?.organization_id ?? '';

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
      header: 'Reisnaam',
      render: (trip) => <span className="font-medium">{trip.trip_name}</span>,
    },
    {
      header: 'Startdatum',
      render: (trip) => formatDate(trip.start_date),
      sortable: true,
      field: 'start_date',
    },
    {
      header: 'Einddatum',
      render: (trip) => formatDate(trip.end_date),
      sortable: true,
      field: 'end_date',
    },
    {
      header: 'Groepen',
      render: (trip) => trip.groups_count || 0,
    },
    {
      header: 'Pelgrims',
      render: (trip) => trip.pilgrim_count || 0,
    },
    {
      header: 'Begeleiders',
      render: (trip) => trip.guides_info || '-',
    },
    {
      header: 'Status',
      render: (trip) => {
        const status = calculateTripStatus(trip.start_date, trip.end_date);
        return (
          <span
            className={`inline-flex rounded-full px-3 py-1 text-base font-semibold ${getTripStatusColor(status)}`}
          >
            {getTripStatusText(status)}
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
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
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
          <PageTitle title="Reizen" />

          <div className="flex items-center space-x-4">
            {/* Search */}
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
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
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 rounded-lg border border-gray-300 py-2 pr-3 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              />
            </div>

            {/* New Trip Button */}
            <button
              onClick={handleNewTripClick}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Nieuwe reis aanmaken
            </button>

            {/* Settings Icon */}
            <button
              onClick={() => setShowSettingsModal(true)}
              className="p-2 text-yellow-400 transition-colors hover:text-yellow-500"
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
        title="Maximum aantal reizen bereikt"
      >
        <p className="text-center text-gray-600">{limitModalMessage}</p>
      </StandardModal>
    </div>
  );
}
