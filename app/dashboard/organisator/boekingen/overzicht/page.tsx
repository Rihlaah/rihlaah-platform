'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { userService, tripService } from '@/lib/database';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import SelectField from '@/components/forms/SelectField';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import PageTitle from '@/components/layout/PageTitle';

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
    reisnaam: string;
  } | null;
  main_booker: {
    first_name: string;
    last_name: string;
  } | null;
}

interface Trip {
  id: string;
  reisnaam: string;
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

function BoekingenOverzichtContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<any>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string>('');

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

  // Load trips when user is available
  useEffect(() => {
    const loadTrips = async () => {
      if (!user?.organisatie_id) {
        return;
      }

      try {
        const allTrips = await tripService.getByOrganisatieId(user.organisatie_id);
        setTrips(allTrips);
      } catch (error) {
        console.error('Error loading trips:', error);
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
  }, [user, searchQuery, selectedTripId]);

  const loadBookings = async () => {
    if (!user?.organisatie_id) {
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Get Supabase URL from environment variable
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
      }
      // Remove trailing slash if present
      const cleanUrl = supabaseUrl.replace(/\/$/, '');

      // Build query parameters
      const params = new URLSearchParams();
      if (searchQuery.trim()) {
        params.append('search', searchQuery.trim());
      }
      if (selectedTripId && selectedTripId !== 'all') {
        params.append('trip_id', selectedTripId);
      }

      // Call Edge Function to get bookings
      const response = await fetch(
        `${cleanUrl}/functions/v1/organizer-bookings-list?${params.toString()}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        let errorMessage = 'Failed to load bookings';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      setBookings(data.bookings || []);
    } catch (error: any) {
      console.error('Error loading bookings:', error);
      setError(error.message || 'Er is een fout opgetreden bij het laden van de boekingen');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const getPaymentStatusBadge = (status: string) => {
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
  };

  const getBookingStatusText = (status: string) => {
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
  };

  const getMainBookerName = (booking: Booking) => {
    if (booking.main_booker) {
      return `${booking.main_booker.first_name} ${booking.main_booker.last_name}`;
    }
    return 'Onbekend';
  };

  // Define columns for DashboardTable
  const columns: Column<Booking>[] = [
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

  const handleBookingClick = (booking: Booking) => {
    router.push(`/dashboard/organisator/boekingen/${booking.id}`);
  };

  const handleTripFilterChange = (tripId: string) => {
    setSelectedTripId(tripId);

    // Update URL search params
    const params = new URLSearchParams(searchParams.toString());
    if (tripId && tripId !== 'all') {
      params.set('tripId', tripId);
    } else {
      params.delete('tripId');
    }

    // Update URL without page reload
    const newUrl = params.toString()
      ? `/dashboard/organisator/boekingen/overzicht?${params.toString()}`
      : '/dashboard/organisator/boekingen/overzicht';
    router.push(newUrl, { scroll: false });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="boekingen" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Boekingen" />

          {/* Filters: Trip Select + Search Bar */}
          <div className="flex items-center gap-3">
            {/* Trip Filter Dropdown */}
            <SelectField
              value={selectedTripId || 'all'}
              onChange={handleTripFilterChange}
              options={[
                { value: 'all', label: 'Alle reizen' },
                ...trips.map((trip) => ({
                  value: trip.id,
                  label: trip.reisnaam,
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
        {error ? (
          <div className="rounded-lg bg-white p-8 text-center shadow">
            <p className="text-red-600">{error}</p>
            <button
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
