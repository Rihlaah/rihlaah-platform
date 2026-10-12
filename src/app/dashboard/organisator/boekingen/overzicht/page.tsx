'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import BookingImportButton from '@/components/dashboard/BookingImportButton';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import SelectField from '@/components/forms/SelectField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import { useBookings } from '@/hooks/queries/useBookings';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useTripSummaries } from '@/hooks/queries/useTrips';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

interface Booking {
  id: string;
  booking_number: string;
  external_reference?: string | null;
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

function buildTripFilterUrl(searchParams: URLSearchParams, tripId: string): string {
  const params = new URLSearchParams(searchParams.toString());
  if (tripId && tripId !== 'all') {
    params.set('tripId', tripId);
  } else {
    params.delete('tripId');
  }
  return params.toString()
    ? `/dashboard/organisator/boekingen/overzicht?${params.toString()}`
    : '/dashboard/organisator/boekingen/overzicht';
}

interface BookingsResultsSectionProps {
  pageError: string | null;
  bookings: Booking[];
  columns: Column<Booking>[];
  loading: boolean;
  onRowClick: (booking: Booking) => void;
  onRetry: () => void;
}

function BookingsResultsSection({
  pageError,
  bookings,
  columns,
  loading,
  onRowClick,
  onRetry,
}: BookingsResultsSectionProps) {
  if (pageError) {
    return (
      <div className="rounded-lg bg-white p-8 text-center shadow">
        <p className="text-red-600">{pageError}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
        >
          Opnieuw proberen
        </button>
      </div>
    );
  }

  return (
    <>
      <DashboardTable data={bookings} columns={columns} onRowClick={onRowClick} loading={loading} />
      {bookings.length === 0 && !loading && (
        <div className="py-12 text-center">
          <p className="text-lg text-gray-500">Geen boekingen gevonden</p>
        </div>
      )}
    </>
  );
}

function BookingReferenceBadge({ reference }: { reference?: string | null }) {
  const trimmedReference = reference?.trim();
  if (!trimmedReference) {
    return null;
  }

  return (
    <span
      className="inline-flex max-w-[12rem] items-center gap-1.5 rounded-md bg-gray-100 px-2 py-0.5 text-sm text-gray-600"
      title={`Referentie: ${trimmedReference}`}
    >
      <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">Ref.</span>
      <span className="truncate font-mono tabular-nums">{trimmedReference}</span>
    </span>
  );
}

function buildBookingColumns(): Column<Booking>[] {
  return [
    {
      header: 'Boekingsnummer',
      render: (booking) => (
        <div className="flex flex-col items-start gap-1">
          <span className="font-medium">{booking.booking_number}</span>
          <BookingReferenceBadge reference={booking.external_reference} />
        </div>
      ),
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string>('');

  const { data: user } = useCurrentUser();

  useDashboardGuard();

  const tripsQuery = useTripSummaries(user?.organization_id ?? '');
  const trips = tripsQuery.data ?? [];

  const bookingsQuery = useBookings({
    organizationId: user?.organization_id,
    search: searchQuery,
    tripId: selectedTripId,
  });
  const bookings = bookingsQuery.data ?? [];
  const loading = bookingsQuery.isPending;
  const pageError = bookingsQuery.error ? bookingsQuery.error.message : null;

  // Initialize tripId from URL on mount
  useEffect(() => {
    const tripIdFromUrl = searchParams.get('tripId');
    if (tripIdFromUrl) {
      setSelectedTripId(tripIdFromUrl);
    }
  }, [searchParams]);

  const handleBookingClick = (booking: Booking) => {
    router.push(`/dashboard/organisator/boekingen/${booking.id}`);
  };

  const handleTripFilterChange = (tripId: string) => {
    setSelectedTripId(tripId);
    router.push(buildTripFilterUrl(searchParams, tripId), { scroll: false });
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
            <BookingImportButton onImportComplete={() => bookingsQuery.refetch()} />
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
        <BookingsResultsSection
          pageError={pageError}
          bookings={bookings}
          columns={columns}
          loading={loading}
          onRowClick={handleBookingClick}
          onRetry={() => bookingsQuery.refetch()}
        />
      </div>
    </div>
  );
}
