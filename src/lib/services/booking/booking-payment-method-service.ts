import { fetchProcessorMethodSettings } from '@/lib/services/payments/fetch-processor-method-settings';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  filterMethodsForProcessor,
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';

import { type PaymentProvidersConfig, resolvePaymentProviders } from './booking-cancel-view-model';
import { BookingConflictError, BookingNotFoundError } from './booking-errors';
import { canRetryBookingPayment } from './booking-retry-eligibility';
import { assertTripNotDeparted } from './creation/bookability-guard';
import { createCashBookingAlert } from './creation/cash-alert-creator';

// Card #270: lets the booking-failed retry page switch which payment method
// a still-unpaid booking checks out with. booking-checkout-service.ts's
// resolvePaymentMethodTypes() reads the booking's persisted payment_provider
// column, so the chosen method must be written here before the existing
// POST /api/booking/[bookingId]/checkout endpoint is called again.
//
// Two gates protect that write:
//   1. The chosen provider must actually be offered by the trip/org's
//      resolved payment_providers config (reuses resolvePaymentProviders —
//      the same resolution BookingCancelPage.tsx uses to render the radio
//      list), not just be one of the 4 canonical values the request schema
//      accepts. Otherwise anyone with a booking_id could switch to a method
//      the organization never enabled.
//   2. The UPDATE itself is scoped to id + pending + unpaid, so a Stripe
//      webhook that settles the booking between the initial read and this
//      write can never be overridden by a late retry request.
//
// Switching to cash also confirms the booking: rpc_create_booking_with_pilgrims
// inserts a fresh cash booking as booking_status='confirmed' (no webhook will
// ever settle it), so a retry to cash must reach the same end state. The
// pending→confirmed UPDATE fires trigger_create_invoice_on_confirm, which
// creates the invoice the RPC would have created.
interface BookingRetryRow {
  booking_status: string;
  payment_status: string;
  trip_id: string;
  organization_id: string;
  booking_number: string;
}

async function fetchBooking(bookingId: string): Promise<BookingRetryRow> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('bookings')
    .select('booking_status, payment_status, trip_id, organization_id, booking_number')
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    throw new BookingNotFoundError('Booking not found');
  }
  return data as BookingRetryRow;
}

function assertRetryable(booking: BookingRetryRow): void {
  if (!canRetryBookingPayment(booking)) {
    throw new BookingConflictError('Booking can no longer be retried');
  }
}

interface TripPaymentSettingsRow {
  payment_providers: PaymentProvidersConfig;
}

interface OrgPaymentSettingsRow {
  payment_providers_default: PaymentProvidersConfig;
}

async function fetchTripPaymentProviders(tripId: string): Promise<PaymentProvidersConfig> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('trip_booking_settings')
    .select('payment_providers')
    .eq('trip_id', tripId)
    .maybeSingle();
  return (data as TripPaymentSettingsRow | null)?.payment_providers ?? null;
}

async function fetchOrgPaymentProviders(organizationId: string): Promise<PaymentProvidersConfig> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organization_booking_settings')
    .select('payment_providers_default')
    .eq('organization_id', organizationId)
    .maybeSingle();
  return (data as OrgPaymentSettingsRow | null)?.payment_providers_default ?? null;
}

// Card #307: a Mollie organization only offers the methods Mollie has
// activated, so the PATCH guard filters exactly like the checkout page does.
async function resolveOfferedProviders(booking: BookingRetryRow): Promise<PaymentProviders> {
  const [tripProviders, orgProviders, processorSettings] = await Promise.all([
    fetchTripPaymentProviders(booking.trip_id),
    fetchOrgPaymentProviders(booking.organization_id),
    fetchProcessorMethodSettings(booking.organization_id),
  ]);
  const offeredProviders = resolvePaymentProviders(tripProviders, orgProviders);
  return filterMethodsForProcessor(offeredProviders, processorSettings) ?? offeredProviders;
}

// Canonical radio values CelebrityHolidaysHadjPayment.tsx's PAYMENT_METHODS use, mapped
// to the same enablement predicates that list renders with — a provider
// counts as "offered" here exactly when the UI would have shown it.
const PROVIDER_ENABLEMENT_CHECKS: Record<string, (providers: PaymentProviders) => boolean> = {
  ideal: isIdealEnabled,
  bancontact: isBancontactEnabled,
  creditcard: isCreditCardEnabled,
  online: isOnlineEnabled,
  cash: isCashEnabled,
};

function assertProviderOffered(paymentProvider: string, offeredProviders: PaymentProviders): void {
  const isEnabled = PROVIDER_ENABLEMENT_CHECKS[paymentProvider];
  if (!isEnabled || !isEnabled(offeredProviders)) {
    throw new BookingConflictError('Payment method is not offered for this booking');
  }
}

function buildPaymentProviderUpdate(paymentProvider: string): Record<string, string> {
  if (paymentProvider === 'cash') {
    return { payment_provider: paymentProvider, booking_status: 'confirmed' };
  }
  return { payment_provider: paymentProvider };
}

async function persistPaymentProvider(bookingId: string, paymentProvider: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('bookings')
    .update(buildPaymentProviderUpdate(paymentProvider))
    .eq('id', bookingId)
    .eq('booking_status', 'pending')
    .eq('payment_status', 'unpaid')
    .select('id');

  if (error) {
    throw new BookingConflictError('Failed to update payment method');
  }
  // Atomic guard: a webhook could settle the booking between the
  // assertRetryable() read above and this write. Scoping the UPDATE itself
  // to pending/unpaid means a settled booking matches 0 rows here instead of
  // silently being overwritten.
  if (!data || data.length === 0) {
    throw new BookingConflictError('Booking can no longer be retried');
  }
}

async function alertOrganizationOfCashBooking(
  bookingId: string,
  booking: BookingRetryRow,
): Promise<void> {
  await createCashBookingAlert({
    organizationId: booking.organization_id,
    tripId: booking.trip_id,
    bookingId,
    bookingNumber: booking.booking_number,
  });
}

export async function updateBookingPaymentProvider(
  bookingId: string,
  paymentProvider: string,
): Promise<void> {
  const booking = await fetchBooking(bookingId);
  assertRetryable(booking);
  await assertTripNotDeparted(booking.trip_id);
  const offeredProviders = await resolveOfferedProviders(booking);
  assertProviderOffered(paymentProvider, offeredProviders);
  await persistPaymentProvider(bookingId, paymentProvider);
  if (paymentProvider === 'cash') {
    await alertOrganizationOfCashBooking(bookingId, booking);
  }
}
