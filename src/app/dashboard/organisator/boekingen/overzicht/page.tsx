'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import {
  ALL_BOOKING_STATUSES,
  BOOKING_STATUS_FILTER_OPTIONS,
  toBookingStatusQuery,
} from '@/lib/utils/booking-status-filter';
import { formatDateNumeric } from '@/lib/utils/date-time';
import { bookingRowPaymentStatusLabel, bookingStatusLabel } from '@/lib/utils/payment-labels';
import {
  ALL_PAYMENT_STATUSES,
  PAYMENT_STATUS_FILTER_OPTIONS,
  toPaymentStatusQuery,
} from '@/lib/utils/payment-status-filter';
import { isUuid } from '@/lib/utils/uuid';
import BookingImportButton from '@/components/dashboard/BookingImportButton';
import BookingReferenceBadge from '@/components/dashboard/BookingReferenceBadge';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import SelectField from '@/components/forms/SelectField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import { useBookings } from '@/hooks/queries/useBookings';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useTripSummaries } from '@/hooks/queries/useTrips';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;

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
  return formatDateNumeric(dateString) || '-';
}

function getPaymentStatusBadge(status: string): React.ReactElement {
  const label = bookingRowPaymentStatusLabel(status);
  switch (status) {
    case 'paid':
      return <span className="text-base font-medium text-gray-900">{label}</span>;
    case 'deposit_paid':
      return <span className="text-base font-medium text-orange-600">{label}</span>;
    case 'overpaid':
      return <span className="text-base font-medium text-blue-600">{label}</span>;
    case 'unpaid':
    case 'awaiting_payment':
      return <span className="text-base font-medium text-red-600">{label}</span>;
    default:
      return <span className="text-base font-medium text-gray-700">{label}</span>;
  }
}

function getBookingStatusText(status: string): React.ReactElement {
  const tone = status === 'pending' ? 'font-medium text-orange-600' : 'text-gray-900';
  return <span className={`text-base ${tone}`}>{bookingStatusLabel(status)}</span>;
}

function getMainBookerName(booking: Booking): string {
  if (booking.main_booker) {
    return `${booking.main_booker.first_name} ${booking.main_booker.last_name}`;
  }
  return 'Onbekend';
}

function paginationButtonClass(disabled: boolean): string {
  return `rounded-lg px-4 py-2 font-medium transition-colors ${
    disabled
      ? 'cursor-not-allowed bg-gray-200 text-gray-400'
      : 'bg-yellow-400 text-white hover:bg-yellow-500'
  }`;
}

interface BookingsPagerProps {
  page: number;
  totalCount: number;
  onPageChange: (page: number) => void;
}

function BookingsPager({ page, totalCount, onPageChange }: BookingsPagerProps) {
  if (totalCount <= PAGE_SIZE) {
    return null;
  }
  const isFirstPage = page === 0;
  const isLastPage = (page + 1) * PAGE_SIZE >= totalCount;
  return (
    <div className="mt-6 flex items-center justify-center gap-4">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={isFirstPage}
        className={paginationButtonClass(isFirstPage)}
      >
        Vorige
      </button>
      <span className="font-medium text-gray-700">
        Pagina {page + 1} van {Math.ceil(totalCount / PAGE_SIZE)}
      </span>
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={isLastPage}
        className={paginationButtonClass(isLastPage)}
      >
        Volgende
      </button>
    </div>
  );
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
      <DashboardTable
        maskRows
        data={bookings}
        columns={columns}
        onRowClick={onRowClick}
        loading={loading}
      />
      {bookings.length === 0 && !loading && (
        <div className="py-12 text-center">
          <p className="text-lg text-gray-500">Geen boekingen gevonden</p>
        </div>
      )}
    </>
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

/** Debounces `value`; `onSettled` fires when the debounced value updates (e.g. to reset paging). */
function useDebouncedValue(value: string, onSettled: () => void): string {
  const [debounced, setDebounced] = useState(value);
  const onSettledRef = useRef(onSettled);
  useEffect(() => {
    onSettledRef.current = onSettled;
  });
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebounced(value);
      onSettledRef.current();
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handler);
  }, [value]);
  return debounced;
}

/** Search text, trip filter and page index; any filter change returns to page 1. */
function useBookingsOverviewPaging(searchParams: URLSearchParams) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>(ALL_BOOKING_STATUSES);
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState<string>(ALL_PAYMENT_STATUSES);
  const [page, setPage] = useState(0);
  const debouncedSearchQuery = useDebouncedValue(searchQuery, () => setPage(0));

  // Initialize tripId from URL on mount
  useEffect(() => {
    const tripIdFromUrl = searchParams.get('tripId');
    if (isUuid(tripIdFromUrl)) {
      setSelectedTripId(tripIdFromUrl);
      setPage(0);
    }
  }, [searchParams]);

  const selectTrip = (tripId: string) => {
    setSelectedTripId(tripId);
    setPage(0);
  };

  const selectStatus = (status: string) => {
    setSelectedStatus(status);
    setPage(0);
  };

  const selectPaymentStatus = (status: string) => {
    setSelectedPaymentStatus(status);
    setPage(0);
  };

  return {
    searchQuery,
    setSearchQuery,
    debouncedSearchQuery,
    selectedTripId,
    selectTrip,
    selectedStatus,
    selectStatus,
    selectedPaymentStatus,
    selectPaymentStatus,
    page,
    setPage,
  };
}

function useBookingsPage(options: Omit<Parameters<typeof useBookings>[0], 'pageSize'>) {
  const bookingsQuery = useBookings({ ...options, pageSize: PAGE_SIZE });
  return {
    bookingsQuery,
    bookings: bookingsQuery.data?.bookings ?? [],
    totalCount: bookingsQuery.data?.total ?? 0,
    loading: bookingsQuery.isPending,
    pageError: bookingsQuery.error ? bookingsQuery.error.message : null,
  };
}

function BoekingenOverzichtContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    searchQuery,
    setSearchQuery,
    debouncedSearchQuery,
    selectedTripId,
    selectTrip,
    selectedStatus,
    selectStatus,
    selectedPaymentStatus,
    selectPaymentStatus,
    page,
    setPage,
  } = useBookingsOverviewPaging(searchParams);

  const { data: user } = useCurrentUser();

  useDashboardGuard();

  const tripsQuery = useTripSummaries(user?.organization_id ?? '');
  const trips = tripsQuery.data ?? [];

  const { bookingsQuery, bookings, totalCount, loading, pageError } = useBookingsPage({
    organizationId: user?.organization_id,
    search: debouncedSearchQuery,
    tripId: selectedTripId,
    bookingStatus: toBookingStatusQuery(selectedStatus),
    paymentStatus: toPaymentStatusQuery(selectedPaymentStatus),
    page,
  });

  const handleBookingClick = (booking: Booking) => {
    router.push(`/dashboard/organisator/boekingen/${booking.id}`);
  };

  const handleTripFilterChange = (tripId: string) => {
    selectTrip(tripId);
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

            <SelectField
              value={selectedStatus}
              onChange={selectStatus}
              options={BOOKING_STATUS_FILTER_OPTIONS}
              className="min-w-[160px]"
            />

            <SelectField
              value={selectedPaymentStatus}
              onChange={selectPaymentStatus}
              options={PAYMENT_STATUS_FILTER_OPTIONS}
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
        {!pageError && <BookingsPager page={page} totalCount={totalCount} onPageChange={setPage} />}
      </div>
    </div>
  );
}
