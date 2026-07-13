'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { tripService, userService } from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import BookingImportButton from '@/components/dashboard/BookingImportButton';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import SelectField from '@/components/forms/SelectField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';

import type { User } from '@/lib/types';

interface Booking {
  id: string;
  booking_number: string;
  booking_status: string;
  payment_status: string;
  created_at: string;
  total_amount: number;
  deposit_amount: number | null;
  trip: {
    id: string;
    trip_name: string;
  } | null;
  main_booker: {
    first_name: string;
    last_name: string;
  } | null;
}

interface Trip {
  id: string;
  trip_name: string;
}

interface BookingsApiResponse {
  bookings: Booking[];
}

interface ApiErrorResponse {
  error?: {
    message?: string;
  };
}

export default function BoekingenOverzichtPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
        </div>
      }
    >
      <BoekingenOverzichtContent />
    </Suspense>
  );
}

interface BuildApiUrlParams {
  baseUrl: string;
  organizationId: string;
  searchQuery: string;
  selectedTripId: string;
}

function buildApiUrl({
  baseUrl,
  organizationId,
  searchQuery,
  selectedTripId,
}: BuildApiUrlParams): string {
  const params = new URLSearchParams();
  params.append('organization_id', organizationId);
  if (searchQuery.trim()) {
    params.append('search', searchQuery.trim());
  }
  if (selectedTripId && selectedTripId !== 'all') {
    params.append('trip_id', selectedTripId);
  }
  const cleanUrl = baseUrl.replace(/\/$/, '');
  return `${cleanUrl}/functions/v1/organizer-bookings-list?${params.toString()}`;
}

async function resolveErrorMessage(response: Response): Promise<string> {
  const fallback = `HTTP ${response.status}: ${response.statusText}`;
  try {
    const errorData: ApiErrorResponse = await response.json();
    return errorData.error?.message ?? fallback;
  } catch {
    return fallback;
  }
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getPaymentStatusBadge(status: string): React.ReactElement {
  switch (status) {
    case 'paid':
      return <span className="text-base font-medium text-gray-900">Betaald</span>;
    case 'deposit_paid':
      return <span className="text-base font-medium text-orange-600">Aanbetaald</span>;
    case 'unpaid':
    case 'awaiting_payment':
      return <span className="text-base font-medium text-red-600">Niet betaald</span>;
    default:
      return <span className="text-base font-medium text-gray-700">{status}</span>;
  }
}

function getBookingStatusText(status: string): React.ReactElement {
  switch (status) {
    case 'confirmed':
      return <span className="text-base text-gray-900">Bevestigd</span>;
    case 'cancelled':
      return <span className="text-base text-gray-900">Geannuleerd</span>;
    case 'pending':
      return <span className="text-base font-medium text-orange-600">In behandeling</span>;
    default:
      return <span className="text-base text-gray-900">{status}</span>;
  }
}

function getMainBookerName(booking: Booking): string {
  if (booking.main_booker) {
    return `${booking.main_booker.first_name} ${booking.main_booker.last_name}`;
  }
  return 'Onbekend';
}

function buildBookingColumns(): Column<Booking>[] {
  return [
    {
      header: 'Boekingsnummer',
      render: (booking) => <span className="font-medium">{booking.booking_number}</span>,
    },
    {
      header: 'Hoofdboeker',
      render: (booking) => getMainBookerName(booking),
    },
    {
      header: 'Boekingsdatum',
      render: (booking) => formatDate(booking.created_at),
    },
    {
      header: 'Betaalstatus',
      render: (booking) => getPaymentStatusBadge(booking.payment_status),
    },
    {
      header: 'Boekingsstatus',
      render: (booking) => getBookingStatusText(booking.booking_status),
    },
  ];
}

function BoekingenOverzichtContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<User | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string>('');

  const loadBookings = useCallback(async () => {
    if (!user?.organization_id) {
      return;
    }

    try {
      setLoading(true);
      setPageError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
      }

      const url = buildApiUrl({
        baseUrl: supabaseUrl,
        organizationId: user.organization_id,
        searchQuery,
        selectedTripId,
      });
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorMessage = await resolveErrorMessage(response);
        throw new Error(errorMessage);
      }

      const data: BookingsApiResponse = await response.json();
      setBookings(data.bookings || []);
    } catch (err: unknown) {
      console.error('Error loading bookings:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het laden van de boekingen';
      setPageError(message);
    } finally {
      setLoading(false);
    }
  }, [user, searchQuery, selectedTripId]);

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

        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  // Load trips when user is available
  useEffect(() => {
    const loadTrips = async () => {
      if (!user?.organization_id) {
        return;
      }

      try {
        const allTrips = await tripService.getByOrganizationId(user.organization_id);
        setTrips(allTrips);
      } catch (err: unknown) {
        console.error('Error loading trips:', err);
      }
    };

    if (user) {
      loadTrips();
    }
  }, [user]);

  // Initialize tripId from URL on mount
  useEffect(() => {
    const tripIdFromUrl = searchParams.get('tripId');
    if (tripIdFromUrl) {
      setSelectedTripId(tripIdFromUrl);
    }
  }, [searchParams]);

  useEffect(() => {
    if (user) {
      loadBookings();
    }
  }, [user, loadBookings]);

  const handleBookingClick = (booking: Booking) => {
    router.push(`/dashboard/organisator/boekingen/${booking.id}`);
  };

  const handleTripFilterChange = (tripId: string) => {
    setSelectedTripId(tripId);

    const params = new URLSearchParams(searchParams.toString());
    if (tripId && tripId !== 'all') {
      params.set('tripId', tripId);
    } else {
      params.delete('tripId');
    }

    const newUrl = params.toString()
      ? `/dashboard/organisator/boekingen/overzicht?${params.toString()}`
      : '/dashboard/organisator/boekingen/overzicht';
    router.push(newUrl, { scroll: false });
  };

  const columns = buildBookingColumns();

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="boekingen" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Boekingen" />

          {/* Filters: Trip Select + Search Bar + Dev Import */}
          <div className="flex items-center gap-3">
            <BookingImportButton onImportComplete={loadBookings} />
            {/* Trip Filter Dropdown */}
            <SelectField
              value={selectedTripId || 'all'}
              onChange={handleTripFilterChange}
              options={[
                { value: 'all', label: 'Alle reizen' },
                ...trips.map((trip) => ({
                  value: trip.id,
                  label: trip.trip_name,
                })),
              ]}
              className="min-w-[200px]"
            />

            {/* Search Bar */}
            <div className="relative">
              <input
                type="text"
                placeholder="Zoeken"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="rounded-lg border border-gray-300 py-2 pr-4 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              />
              <svg
                className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 transform text-gray-400"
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
          </div>
        </div>

        {/* Bookings Table */}
        {pageError ? (
          <div className="rounded-lg bg-white p-8 text-center shadow">
            <p className="text-red-600">{pageError}</p>
            <button
              type="button"
              onClick={loadBookings}
              className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
            >
              Opnieuw proberen
            </button>
          </div>
        ) : (
          <>
            <DashboardTable
              data={bookings}
              columns={columns}
              onRowClick={handleBookingClick}
              loading={loading}
            />
            {bookings.length === 0 && !loading && (
              <div className="py-12 text-center">
                <p className="text-lg text-gray-500">Geen boekingen gevonden</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
