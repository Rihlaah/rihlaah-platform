'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { resendBookingCompletionEmail, sendManualPaymentReminder } from '@/lib/actions/booking';
import { appLocaleHeaders } from '@/lib/i18n/browser-locale';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import {
  getCurrentOrganizationId,
  withSelectedOrganization,
} from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import { withFunctionRegion } from '@/lib/supabase/function-region';
import { readBackendErrorMessage } from '@/lib/utils/backend-error-message';
import { isUuid } from '@/lib/utils/uuid';

import type { BookedRoom } from '@/lib/types/booked-room';
import type { PersonTypeConfigInput } from '@/lib/types/person-type';
import type { RoomLinks } from '@/lib/types/room-links';
import type { QueryClient } from '@tanstack/react-query';

interface BookingListItem {
  id: string;
  booking_number: string;
  external_reference?: string | null;
  booking_status: string;
  payment_status: string;
  created_at: string;
  total_amount: number;
  deposit_amount: number | null;
  trip: { id: string; trip_name: string } | null;
  main_booker: { first_name: string; last_name: string } | null;
}

interface OrganizerBookingsListResponse {
  bookings?: BookingListItem[];
  // Absent on a backend that predates server-side pagination.
  total?: number;
  limit?: number;
  offset?: number;
}

export interface BookingsPage {
  bookings: BookingListItem[];
  total: number;
}

interface OrganizerBookingDetailResponse {
  booking: {
    id: string;
    booking_number: string;
    booking_status: string;
    payment_status: string;
    total_amount: number;
    payments?: unknown[];
    notes?: unknown[];
    trip?: unknown;
    // Card #240 P3: resolved person types (snapshot, or the trip's fetched
    // config for a legacy booking) — added to the organizer-booking-detail
    // edge function's payload alongside the two amount columns. Optional
    // until that backend deploy lands; the page falls back to
    // DEFAULT_PERSON_TYPES via resolvePersonTypes(null, null) until then.
    person_types?: PersonTypeConfigInput[] | null;
    // Card #865: every booked room of the booking (additive in the same edge function).
    room_inventory?: BookedRoom[] | null;
    // Card #867: the other bookings of the link group; absent on an older backend.
    room_links?: RoomLinks | null;
    persons_amount?: number;
    persons_discount_amount?: number;
    // Card #242: promo/discount-code line, mirroring the invoice page.
    // Optional until the organizer-booking-detail backend deploy lands.
    discount_amount?: number | null;
    discount_code_name?: string | null;
    // Card #632: money position from public.booking_balance. Absent on a
    // backend that predates it; the page then falls back to its own sums.
    balance?: unknown;
    [key: string]: unknown;
  };
  balance?: unknown;
}

interface BookingInvoice {
  id: string;
  type: string;
  [key: string]: unknown;
}

interface BookingsListOptions {
  organizationId: string | undefined;
  search: string;
  tripId: string;
  bookingStatus?: string;
  paymentStatus?: string;
  /** Zero-based page index. */
  page: number;
  pageSize: number;
}

interface BookingNotePayload {
  note_text: string;
  attachments?: string[] | null;
  expected_updated_at?: string | null;
}

// --- Shared helpers ---

export function invalidateRoots(
  queryClient: QueryClient,
  keys: readonly (readonly unknown[])[],
): Promise<unknown> {
  return Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export async function fetchAccessToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  return session.access_token;
}

export function buildSupabaseBaseUrl(): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
  }
  return supabaseUrl.replace(/\/$/, '');
}

export function authHeaders(accessToken: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  const organizationId = getCurrentOrganizationId();
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  return headers;
}

// --- Read helpers (copied verbatim from the boekingen pages) ---

export function buildBookingsListUrl(params: BookingsListOptions & { baseUrl: string }): string {
  const searchParams = new URLSearchParams();
  searchParams.append('organization_id', params.organizationId!);
  if (params.search.trim()) {
    searchParams.append('search', params.search.trim());
  }
  if (isUuid(params.tripId)) {
    searchParams.append('trip_id', params.tripId);
  }
  if (params.bookingStatus) {
    searchParams.append('booking_status', params.bookingStatus);
  }
  if (params.paymentStatus) {
    searchParams.append('payment_status', params.paymentStatus);
  }
  searchParams.append('limit', String(params.pageSize));
  searchParams.append('offset', String(params.page * params.pageSize));
  return withFunctionRegion(
    `${params.baseUrl}/functions/v1/organizer-bookings-list?${searchParams.toString()}`,
  );
}

/** Older backends return all rows without `total`; fall back to the row count. */
export function normalizeBookingsPage(data: OrganizerBookingsListResponse): BookingsPage {
  const bookings = data.bookings ?? [];
  return { bookings, total: data.total ?? bookings.length };
}

async function fetchBookingsList(options: BookingsListOptions): Promise<BookingsPage> {
  const accessToken = await fetchAccessToken();
  const url = buildBookingsListUrl({ ...options, baseUrl: buildSupabaseBaseUrl() });
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    throw new Error('Boekingen laden mislukt');
  }
  return normalizeBookingsPage((await response.json()) as OrganizerBookingsListResponse);
}

/** The booking id is malformed, unknown, or belongs to another organization. */
export class BookingNotFoundError extends Error {
  constructor() {
    super('Boeking niet gevonden');
    this.name = 'BookingNotFoundError';
  }
}

const NOT_FOUND_STATUSES = new Set([400, 404]);

function buildBookingDetailUrl(bookingId: string): string {
  return withFunctionRegion(
    withSelectedOrganization(
      `${buildSupabaseBaseUrl()}/functions/v1/organizer-booking-detail/${bookingId}`,
    ),
  );
}

async function fetchBookingDetail(bookingId: string): Promise<OrganizerBookingDetailResponse> {
  if (!isUuid(bookingId)) {
    throw new BookingNotFoundError();
  }
  const accessToken = await fetchAccessToken();
  const response = await fetch(buildBookingDetailUrl(bookingId), {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  });
  if (NOT_FOUND_STATUSES.has(response.status)) {
    throw new BookingNotFoundError();
  }
  if (!response.ok) {
    throw new Error('Boekingsgegevens laden mislukt');
  }
  return withBalanceOnBooking((await response.json()) as OrganizerBookingDetailResponse);
}

// The backend may put `balance` beside or inside `booking`; readers only look inside.
function withBalanceOnBooking(
  detail: OrganizerBookingDetailResponse,
): OrganizerBookingDetailResponse {
  if (detail.booking && detail.booking.balance === undefined && detail.balance !== undefined) {
    return { ...detail, booking: { ...detail.booking, balance: detail.balance } };
  }
  return detail;
}

async function fetchBookingInvoices(bookingId: string): Promise<BookingInvoice[]> {
  const accessToken = await fetchAccessToken();
  const response = await fetch(`/api/organizer/bookings/${bookingId}/invoices`, {
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error('Failed to load invoices');
  }
  const data = (await response.json()) as { invoices?: BookingInvoice[] };
  return data.invoices ?? [];
}

// --- Query hooks ---

/** One server-paginated page of the organizer bookings list (volatile — also written server-side). */
export function useBookings(options: BookingsListOptions) {
  return useQuery({
    queryKey: queryKeys.bookings.list(options.organizationId ?? '', {
      search: options.search,
      tripId: options.tripId,
      bookingStatus: options.bookingStatus ?? '',
      paymentStatus: options.paymentStatus ?? '',
      page: options.page,
      pageSize: options.pageSize,
    }),
    queryFn: () => fetchBookingsList(options),
    enabled: Boolean(options.organizationId),
    placeholderData: keepPreviousData,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Full booking detail (payments + notes embedded) via the edge function. */
export function useBooking(bookingId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.bookings.detail(bookingId ?? ''),
    queryFn: () => fetchBookingDetail(bookingId!),
    enabled: Boolean(bookingId),
    retry: (failureCount, error) => !(error instanceof BookingNotFoundError) && failureCount < 3,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Invoices + credit notes generated for a booking. */
export function useBookingInvoices(bookingId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.bookings.invoices(bookingId ?? ''),
    queryFn: () => fetchBookingInvoices(bookingId!),
    enabled: Boolean(bookingId),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

// --- Mutation helpers (write calls copied verbatim from the boekingen pages/modals) ---

interface CreatePaymentVars {
  bookingId: string;
  amount: number;
  description: string;
  provider: 'cash' | 'online';
  paymentType: string;
  /** Cash only: the organizer says that the deposit is met (#820). */
  depositReceived: boolean;
}

interface CancelBookingVars {
  bookingId: string;
  refundAmount: number;
  reason: string;
}

interface CreatedPayment {
  payment_link?: string;
  /** False: the payment is stored, the deposit was not marked as met. */
  deposit_received?: boolean;
}

async function createBookingPayment(vars: CreatePaymentVars): Promise<CreatedPayment> {
  const accessToken = await fetchAccessToken();
  const baseUrl = buildSupabaseBaseUrl();
  const response = await fetch(
    withFunctionRegion(
      withSelectedOrganization(`${baseUrl}/functions/v1/organizer-payment-create`),
    ),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...appLocaleHeaders(),
      },
      body: JSON.stringify({
        booking_id: vars.bookingId,
        amount: vars.amount,
        description: vars.description,
        provider: vars.provider,
        payment_type: vars.paymentType,
        ...(vars.depositReceived ? { deposit_received: true } : {}),
      }),
    },
  );
  if (!response.ok) {
    throw new Error(await readBackendErrorMessage(response));
  }
  return (await response.json()) as CreatedPayment;
}

async function cancelBookingRequest(vars: CancelBookingVars): Promise<unknown> {
  const accessToken = await fetchAccessToken();
  const baseUrl = buildSupabaseBaseUrl();
  const response = await fetch(
    withFunctionRegion(withSelectedOrganization(`${baseUrl}/functions/v1/cancel-booking`)),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...appLocaleHeaders(),
      },
      body: JSON.stringify({
        booking_id: vars.bookingId,
        refund_amount: vars.refundAmount,
        reason: vars.reason || undefined,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(await readBackendErrorMessage(response));
  }
  return response.json();
}

async function bookingNoteFetch(url: string, init: RequestInit): Promise<void> {
  const accessToken = await fetchAccessToken();
  const response = await fetch(url, { ...init, headers: authHeaders(accessToken) });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
  }
}

async function importBookingsCsv(vars: { file: File; dryRun: boolean }): Promise<unknown> {
  const accessToken = await fetchAccessToken();
  const formData = new FormData();
  formData.append('file', vars.file);
  formData.append('dryRun', vars.dryRun ? 'true' : 'false');
  const organizationId = getCurrentOrganizationId();
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  const response = await fetch('/api/import/bookings', { method: 'POST', body: formData, headers });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(json.error ?? 'Import mislukt');
  }
  return json;
}

export const BOOKING_WRITE_CASCADE = [
  queryKeys.bookings.root,
  queryKeys.rooms.root,
  queryKeys.trips.root,
  queryKeys.pilgrims.root,
  queryKeys.alerts.root,
] as const;

// --- Mutation hooks ---

/** Record a cash/online payment (edge function); cascades across booking data. */
export function useCreateBookingPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: CreatePaymentVars) => createBookingPayment(vars),
    onSuccess: () => invalidateRoots(queryClient, BOOKING_WRITE_CASCADE),
  });
}

/** Cancel a booking (edge function); reverses rooms/occupancy/pilgrim status. */
export function useCancelBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: CancelBookingVars) => cancelBookingRequest(vars),
    onSuccess: () => invalidateRoots(queryClient, BOOKING_WRITE_CASCADE),
  });
}

/** Create a booking note (embedded in the detail response). */
export function useCreateBookingNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { bookingId: string; noteData: BookingNotePayload }) =>
      bookingNoteFetch(`/api/organizer/bookings/${vars.bookingId}/notes`, {
        method: 'POST',
        body: JSON.stringify(vars.noteData),
      }),
    onSuccess: (_data, vars) =>
      invalidateRoots(queryClient, [
        queryKeys.bookings.notes(vars.bookingId),
        queryKeys.bookings.detail(vars.bookingId),
      ]),
  });
}

/** Edit an existing booking note. */
export function useUpdateBookingNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { bookingId: string; noteId: string; noteData: BookingNotePayload }) =>
      bookingNoteFetch(`/api/organizer/bookings/${vars.bookingId}/notes/${vars.noteId}`, {
        method: 'PATCH',
        body: JSON.stringify(vars.noteData),
      }),
    onSuccess: (_data, vars) =>
      invalidateRoots(queryClient, [
        queryKeys.bookings.notes(vars.bookingId),
        queryKeys.bookings.detail(vars.bookingId),
      ]),
  });
}

/** Delete a booking note. */
export function useDeleteBookingNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { bookingId: string; noteId: string }) =>
      bookingNoteFetch(`/api/organizer/bookings/${vars.bookingId}/notes/${vars.noteId}`, {
        method: 'DELETE',
      }),
    onSuccess: (_data, vars) =>
      invalidateRoots(queryClient, [
        queryKeys.bookings.notes(vars.bookingId),
        queryKeys.bookings.detail(vars.bookingId),
      ]),
  });
}

/** Import bookings from CSV; a dry-run preview writes nothing → no invalidation. */
export function useImportBookings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { file: File; dryRun: boolean }) => importBookingsCsv(vars),
    onSuccess: (_data, vars) =>
      vars.dryRun
        ? undefined
        : invalidateRoots(queryClient, [
            queryKeys.bookings.root,
            queryKeys.pilgrims.root,
            queryKeys.trips.root,
            queryKeys.groups.root,
            queryKeys.alerts.root,
          ]),
  });
}

/** Re-send the booking completion email (email side-effect only → no invalidation). */
export function useResendBookingCompletionEmail() {
  return useMutation({
    mutationFn: (bookingId: string) => resendBookingCompletionEmail(bookingId),
  });
}

/** Send a manual payment reminder email (email side-effect only → no invalidation). */
export function useSendManualPaymentReminder() {
  return useMutation({
    mutationFn: (vars: { bookingId: string; deadline: string }) =>
      sendManualPaymentReminder(vars.bookingId, vars.deadline),
  });
}
