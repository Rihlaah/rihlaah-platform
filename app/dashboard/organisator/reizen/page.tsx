'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { subscriptionPlanService, tripService, userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import { getTripStatusColor, getTripStatusText } from '@/lib/helpers/trip-utils';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageTitle from '@/components/layout/PageTitle';
import StandardModal from '@/components/modals/StandardModal';
import TripSettingsModal from '@/components/modals/TripSettingsModal';

import type { Trip } from '@/lib/types';

export default function ReizenPage() {
  const [user, setUser] = useState<any>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewTrip, setShowNewTrip] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [maxActieveReizen, setMaxActieveReizen] = useState<number | null>(null);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const router = useRouter();

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }

        const userData = await userService.getById(authUser.id);
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  useEffect(() => {
    if (user) {
      loadTrips();
    }
  }, [user]);

  const loadTrips = async () => {
    if (!user?.organisatie_id) {
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Load trips from database
      const tripsData = await tripService.getByOrganisatieId(user.organisatie_id);
      setTrips(tripsData);
    } catch (error) {
      console.error('Error loading trips:', error);
      setError('Er is een fout opgetreden bij het laden van de reizen');
    } finally {
      setLoading(false);
    }
  };

  const filteredTrips = trips.filter((trip) => {
    if (!searchTerm.trim()) {
      return true; // Show all trips if search is empty
    }

    const search = searchTerm.toLowerCase().trim();
    const reisnaam = (trip.reisnaam || '').toLowerCase().trim();

    // Search only in reisnaam using includes()
    return reisnaam.includes(search);
  });

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortedTrips = [...filteredTrips].sort((a, b) => {
    if (!sortField) {
      return 0;
    }

    let aValue: any;
    let bValue: any;

    switch (sortField) {
      case 'startdatum':
        aValue = new Date(a.startdatum);
        bValue = new Date(b.startdatum);
        break;
      case 'einddatum':
        aValue = new Date(a.einddatum);
        bValue = new Date(b.einddatum);
        break;
      case 'status':
        // Use status from database
        const statusOrder = { gepland: 0, op_reis: 1, gearchiveerd: 2 };
        aValue = statusOrder[a.status as keyof typeof statusOrder] ?? 3;
        bValue = statusOrder[b.status as keyof typeof statusOrder] ?? 3;
        break;
      default:
        return 0;
    }

    if (aValue < bValue) {
      return sortDirection === 'asc' ? -1 : 1;
    }
    if (aValue > bValue) {
      return sortDirection === 'asc' ? 1 : -1;
    }
    return 0;
  });

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  // Define columns for DashboardTable
  const columns: Column<Trip>[] = [
    {
      header: 'Reisnaam',
      render: (trip) => <span className="font-medium">{trip.reisnaam}</span>,
    },
    {
      header: 'Startdatum',
      render: (trip) => formatDate(trip.startdatum),
      sortable: true,
      field: 'startdatum',
    },
    {
      header: 'Einddatum',
      render: (trip) => formatDate(trip.einddatum),
      sortable: true,
      field: 'einddatum',
    },
    {
      header: 'Groepen',
      render: (trip) => trip.groups_count || 0,
    },
    {
      header: 'Pelgrims',
      render: (trip) => trip.pelgrims_count || 0,
    },
    {
      header: 'Begeleiders',
      render: (trip) => trip.begeleiders_info || '-',
    },
    {
      header: 'Status',
      render: (trip) => {
        const status = trip.status as 'gepland' | 'op_reis' | 'gearchiveerd';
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

  const handleNewTripClick = async () => {
    if (!user?.organisatie_id) {
      return;
    }

    try {
      // Get access token for API call
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        // On error, allow navigation (don't block user if check fails)
        router.push('/dashboard/organisator/reizen/nieuw');
        return;
      }

      // Check trip limit before navigating via API route
      const activeTripsCount = await tripService.getActiveTripsCount(user.organisatie_id);

      // Get limits via API route (server-side)
      const limitsResponse = await fetch(
        `/api/subscription-plans/limits?organisatie_id=${user.organisatie_id}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        },
      );

      if (!limitsResponse.ok) {
        // On error, allow navigation (don't block user if check fails)
        router.push('/dashboard/organisator/reizen/nieuw');
        return;
      }

      const { limits } = await limitsResponse.json();

      if (limits) {
        // If maxActieveReizen is -1, it means unlimited
        if (limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen) {
          setMaxActieveReizen(limits.maxActieveReizen);
          setShowLimitModal(true);
          return;
        }
      } else {
        // No active subscription found - show error
        setMaxActieveReizen(0);
        setShowLimitModal(true);
        return;
      }

      // Limit not reached, navigate to new trip page
      router.push('/dashboard/organisator/reizen/nieuw');
    } catch (error) {
      console.error('Error checking trip limit:', error);
      // On error, allow navigation (don't block user if check fails)
      router.push('/dashboard/organisator/reizen/nieuw');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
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
        <OrganisatorHeader currentPage="reizen" />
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
      <OrganisatorHeader currentPage="reizen" />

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

        {sortedTrips.length === 0 && !loading && (
          <div className="py-12 text-center">
            {searchTerm.trim() ? (
              <p className="text-base text-gray-500">
                Geen reizen gevonden met "{searchTerm}" in de reisnaam
              </p>
            ) : trips.length === 0 ? (
              <p className="text-base text-gray-500">Geen reizen gevonden</p>
            ) : null}
          </div>
        )}
      </div>

      {/* Trip Settings Modal */}
      {user && (
        <TripSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          organisatieId={user.organisatie_id}
          onSettingsUpdated={() => {
            // Optionally reload trips or show success message
            console.log('Trip settings updated');
          }}
        />
      )}

      {/* Trip Limit Modal */}
      <StandardModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title="Maximum aantal reizen bereikt"
      >
        <p className="text-center text-gray-600">
          {maxActieveReizen !== null && maxActieveReizen > 0
            ? `Het maximum van ${maxActieveReizen} actieve reizen is bereikt. Nieuwe reizen kunnen niet worden aangemaakt. Neem contact op met uw accountmanager om uw licentie aan te passen.`
            : 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.'}
        </p>
      </StandardModal>
    </div>
  );
}
