import { dutchText } from '@/lib/i18n/dutch-text';
import { checkerOutcomeFor, raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { buildDateWindow, calculateDaysBetween } from './cron-date-utils';

const OVERDUE_CHECK_WINDOW_DAYS = 7;

export interface CheckerResult {
  success: boolean;
  alertsCreated: number;
  alertsSkipped?: number;
  alertsUpdated?: number;
  alertsResolved?: number;
  checked?: number;
  error?: string;
}

interface TripRef {
  id: string;
  start_date: string;
}

interface OverdueBooking {
  id: string;
  booking_number: string;
  total_amount: number | null;
  organization_id: string;
  trip_id: string;
  trip: TripRef | null;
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
): Promise<'created' | 'skipped' | 'ignored'> {
  const departsIn = dutchText('trips.notifications.overduePayment')('departsIn', {
    days: daysRemaining,
  });
  const outcome = await raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: booking.organization_id,
    tripId: booking.trip_id,
    bookingId: booking.id,
    category: 'financial',
    urgency: 'high',
    title: 'Betalingstermijn verstreken',
    message: `Betaling voor boeking ${booking.booking_number} nog niet volledig. ${departsIn} Neem contact op met hoofdboeker.`,
    actionLink: `/dashboard/organisator/boekingen/${booking.id}`,
  });
  return checkerOutcomeFor(outcome);
}

async function processOverdueBooking(
  booking: OverdueBooking,
  todayString: string,
): Promise<'created' | 'skipped' | 'ignored'> {
  const bookingBalance = await fetchBookingBalance(booking.id);
  // overpaid / settled (balance <= 0) is never overdue; unreadable balance is skipped.
  if (!bookingBalance || bookingBalance.balance <= 0) {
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
  return createOverduePaymentAlert(booking, daysRemaining);
}

async function fetchUnpaidConfirmedBookings(): Promise<OverdueBooking[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, total_amount, organization_id, trip_id,
       trip:trips!inner(id, start_date)`,
    )
    .eq('booking_status', 'confirmed')
    .not('payment_status', 'in', '(paid,overpaid)');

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
