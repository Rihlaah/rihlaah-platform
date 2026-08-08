import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { buildDateWindow, calculateDaysBetween } from './cron-date-utils';

const OVERDUE_CHECK_WINDOW_DAYS = 7;

export interface CheckerResult {
  success: boolean;
  alertsCreated: number;
  alertsSkipped?: number;
  checked?: number;
  error?: string;
}

export interface BookingPayment {
  id: string;
  amount: number | null;
  stripe_status: string | null;
  payment_type: string | null;
}

export interface TripRef {
  id: string;
  start_date: string;
}

export interface OverdueBooking {
  id: string;
  booking_number: string;
  total_amount: number | null;
  organization_id: string;
  trip_id: string;
  trip: TripRef | null;
  booking_payments: BookingPayment[];
}

// Source of truth: rpc_check_and_update_booking_payment_status
// (rihlaah-backend supabase/migrations/20240101_initial_schema.sql) counts a
// payment only when it succeeded, isn't a refund, and has a positive amount.
// Default is deny — a NULL/unknown stripe_status (e.g. an imported booking's
// payment row) never counts as paid here.
export function isPaymentSuccessful(payment: BookingPayment): boolean {
  const isSuccessfulStatus =
    payment.stripe_status === 'paid' || payment.stripe_status === 'succeeded';
  const isNotRefund = payment.payment_type !== 'refund';
  const hasPositiveAmount = (payment.amount ?? 0) > 0;
  return isSuccessfulStatus && isNotRefund && hasPositiveAmount;
}

export function calculateOutstandingBalance(booking: OverdueBooking): number {
  const successfulPayments = (booking.booking_payments ?? []).filter(isPaymentSuccessful);
  const totalPaid = successfulPayments.reduce(
    (sum, payment) => sum + (Number(payment.amount) || 0),
    0,
  );
  const totalAmount = Number(booking.total_amount) || 0;
  return Math.max(0, totalAmount - totalPaid);
}

function isTripWithinWindow(
  booking: OverdueBooking,
  todayString: string,
  futureString: string,
): boolean {
  if (!booking.trip?.start_date) {
    return false;
  }
  const start = booking.trip.start_date.split('T')[0];
  return start >= todayString && start <= futureString;
}

async function hasExistingOverdueAlert(bookingId: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin()
    .from('org_alerts')
    .select('id')
    .eq('booking_id', bookingId)
    .eq('category', 'financial')
    .eq('title', 'Betalingstermijn verstreken')
    .eq('is_resolved', false)
    .maybeSingle();
  return data !== null;
}

async function createOverduePaymentAlert(
  booking: OverdueBooking,
  daysRemaining: number,
): Promise<boolean> {
  const { error } = await getSupabaseAdmin()
    .from('org_alerts')
    .insert({
      organization_id: booking.organization_id,
      trip_id: booking.trip_id,
      booking_id: booking.id,
      category: 'financial',
      urgency: 'high',
      title: 'Betalingstermijn verstreken',
      message: `Betaling voor boeking ${booking.booking_number} nog niet volledig. Reis vertrekt over ${daysRemaining} dagen. Neem contact op met hoofdboeker.`,
      action_link: `/dashboard/organisator/boekingen/${booking.id}`,
      is_resolved: false,
    });

  if (error) {
    return false;
  }
  return true;
}

async function processOverdueBooking(
  booking: OverdueBooking,
  todayString: string,
): Promise<'created' | 'skipped' | 'ignored'> {
  const outstandingBalance = calculateOutstandingBalance(booking);
  if (outstandingBalance <= 0) {
    return 'ignored';
  }

  const alreadyAlerted = await hasExistingOverdueAlert(booking.id);
  if (alreadyAlerted) {
    return 'skipped';
  }

  if (!booking.trip?.start_date) {
    return 'ignored';
  }

  const daysRemaining = calculateDaysBetween(booking.trip.start_date, todayString);
  const created = await createOverduePaymentAlert(booking, daysRemaining);
  return created ? 'created' : 'ignored';
}

async function fetchUnpaidConfirmedBookings(): Promise<OverdueBooking[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, total_amount, organization_id, trip_id,
       trip:trips!inner(id, start_date),
       booking_payments(id, amount, stripe_status, payment_type)`,
    )
    .eq('booking_status', 'confirmed')
    .neq('payment_status', 'paid');

  if (error) {
    return null;
  }
  return (data as unknown as OverdueBooking[]) ?? [];
}

export async function checkOverduePayments(): Promise<CheckerResult> {
  const { todayString, futureString } = buildDateWindow(OVERDUE_CHECK_WINDOW_DAYS);

  const bookings = await fetchUnpaidConfirmedBookings();
  if (bookings === null) {
    return { success: false, error: 'Failed to fetch bookings', alertsCreated: 0 };
  }
  if (bookings.length === 0) {
    return { success: true, alertsCreated: 0, checked: 0 };
  }

  const windowedBookings = bookings.filter((booking) =>
    isTripWithinWindow(booking, todayString, futureString),
  );

  let alertsCreated = 0;
  let alertsSkipped = 0;

  for (const booking of windowedBookings) {
    try {
      const outcome = await processOverdueBooking(booking, todayString);
      if (outcome === 'created') {
        alertsCreated++;
      }
      if (outcome === 'skipped') {
        alertsSkipped++;
      }
    } catch {
      // intentionally ignored
    }
  }

  return { success: true, alertsCreated, alertsSkipped, checked: windowedBookings.length };
}
