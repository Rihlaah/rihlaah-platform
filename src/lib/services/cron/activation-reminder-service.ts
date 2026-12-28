import { buildAppLoginDeepLink } from '@/lib/auth/app-deep-link';
import { sendBrandedActivationReminder } from '@/lib/email/activation-reminder';
import { findAppOfLogin } from '@/lib/repositories/login-app-repository';
import { isPlatformLogin } from '@/lib/repositories/platform-login-repository';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { calculateDaysFromNow } from './cron-date-utils';

// ============================================
// Types
// ============================================

export interface ReminderResult {
  success: boolean;
  sent: number;
  failed: number;
  skipped: number;
  error?: string;
}

type ReminderType = '3d_after_activation' | '2d_before_trip' | '1d_before_trip';

interface EligiblePilgrim {
  bookingPilgrimId: string;
  bookingId: string;
  organizationId: string;
  email: string;
  firstName: string | null;
  tripName: string | null;
  tripStartDate: string;
  authUserId: string;
  /** Card #819: the app of the login; absent: Rihlaah. */
  appId?: string;
}

// ============================================
// Constants
// ============================================

const THREE_DAYS_AGO_OFFSET = -3;
const TWO_DAYS_AGO_OFFSET = -2;

// ============================================
// Date helpers
// ============================================

function buildTargetDate(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().split('T')[0];
}

// ============================================
// Deduplication helpers
// ============================================

async function fetchAlreadySentSet(
  bookingPilgrimIds: string[],
  reminderType: ReminderType,
): Promise<Set<string>> {
  if (!bookingPilgrimIds.length) {
    return new Set();
  }

  const { data } = await getSupabaseAdmin()
    .from('activation_reminder_logs')
    .select('booking_pilgrim_id')
    .in('booking_pilgrim_id', bookingPilgrimIds)
    .eq('reminder_type', reminderType);

  return new Set((data ?? []).map((row) => row.booking_pilgrim_id));
}

async function logReminderSent(
  pilgrim: EligiblePilgrim,
  reminderType: ReminderType,
): Promise<void> {
  await getSupabaseAdmin().from('activation_reminder_logs').insert({
    booking_pilgrim_id: pilgrim.bookingPilgrimId,
    booking_id: pilgrim.bookingId,
    reminder_type: reminderType,
    recipient_email: pilgrim.email,
  });
}

// ============================================
// User last_login check
// ============================================

// Card #823: this job stops when the backend's cron-app-reminders is switched on. Until then it
// skips accounts without app access: they cannot log in.
/** The active logins that never signed in, each with its app (null: Rihlaah). */
async function fetchNeverLoggedIn(authUserIds: string[]): Promise<Map<string, string | null>> {
  if (!authUserIds.length) {
    return new Map();
  }

  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('auth_user_id, login_app_id')
    .in('auth_user_id', authUserIds)
    .eq('status', 'active')
    .is('last_login', null);

  return new Map((data ?? []).map((user) => [user.auth_user_id, user.login_app_id ?? null]));
}

// ============================================
// Email sending
// ============================================

// Card #819: an app login opens its own app, a platform login (organizer, marketer) the platform.
// Throws rather than guessing.
async function audienceOfReminder({ appId, authUserId }: EligiblePilgrim) {
  if ((appId ?? 'rihlaah') === 'rihlaah') {
    return (await isPlatformLogin(authUserId))
      ? { platformLogin: true, loginLink: `${process.env.NEXT_PUBLIC_SITE_URL}/login` }
      : { loginLink: buildAppLoginDeepLink() };
  }
  const app = await findAppOfLogin(authUserId);
  if (!app) {
    return { loginLink: buildAppLoginDeepLink() };
  }
  return { app, loginLink: app.linkScheme ? `${app.linkScheme}://reset-callback/` : '' };
}

async function sendReminder(
  pilgrim: EligiblePilgrim,
  reminderType: ReminderType,
): Promise<'sent' | 'failed'> {
  try {
    const audience = await audienceOfReminder(pilgrim);
    const daysUntilTrip = calculateDaysFromNow(pilgrim.tripStartDate);
    const { branding } = await getOrganizationBranding(pilgrim.organizationId);

    const result = await sendBrandedActivationReminder({
      to: pilgrim.email,
      firstName: pilgrim.firstName,
      tripName: pilgrim.tripName,
      ...audience,
      daysUntilTrip,
      branding,
      bookingId: pilgrim.bookingId,
      organizationId: pilgrim.organizationId,
    });

    if (!result.success) {
      return 'failed';
    }

    await logReminderSent(pilgrim, reminderType);
    return 'sent';
  } catch {
    return 'failed';
  }
}

async function processEligiblePilgrims(
  pilgrims: EligiblePilgrim[],
  reminderType: ReminderType,
): Promise<ReminderResult> {
  if (!pilgrims.length) {
    return { success: true, sent: 0, failed: 0, skipped: 0 };
  }

  // Bulk check: which have already received this reminder type?
  const alreadySentSet = await fetchAlreadySentSet(
    pilgrims.map((pilgrim) => pilgrim.bookingPilgrimId),
    reminderType,
  );

  const pending = pilgrims.filter((pilgrim) => !alreadySentSet.has(pilgrim.bookingPilgrimId));
  const skipped = pilgrims.length - pending.length;

  let sent = 0;
  let failed = 0;

  for (const pilgrim of pending) {
    const outcome = await sendReminder(pilgrim, reminderType);
    if (outcome === 'sent') {
      sent++;
    } else {
      failed++;
    }
  }

  return { success: true, sent, failed, skipped };
}

// ============================================
// Trigger 1 — 3 days after activation email
// ============================================

async function fetchEligibleForTrigger1(): Promise<EligiblePilgrim[]> {
  const threeDaysAgo = buildTargetDate(THREE_DAYS_AGO_OFFSET);
  const twoDaysAgo = buildTargetDate(TWO_DAYS_AGO_OFFSET);
  const today = buildTargetDate(0);

  // Find emails from activation mails sent exactly 3 days ago
  const { data: mailLogs, error: mailError } = await getSupabaseAdmin()
    .from('mail_logs')
    .select('recipient_email')
    .eq('category', 'account_activation')
    .gte('created_at', `${threeDaysAgo}T00:00:00.000Z`)
    .lt('created_at', `${twoDaysAgo}T00:00:00.000Z`);

  if (mailError) {
    return [];
  }
  if (!mailLogs?.length) {
    return [];
  }

  const emails = [...new Set(mailLogs.map((log) => log.recipient_email))];

  // Find booking_pilgrims with those emails that have a linked pilgrim (= user account exists)
  const { data: bpData, error: bpError } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select(
      `id, first_name, last_name, email, pilgrim_id,
       booking:bookings!inner(id, organization_id, booking_status,
         trip:trips!inner(trip_name, start_date)
       ),
       pilgrim:pilgrims!inner(auth_user_id)`,
    )
    .in('email', emails);

  if (bpError) {
    return [];
  }
  if (!bpData?.length) {
    return [];
  }

  // Filter: confirmed bookings with future trips
  const candidates = (bpData as unknown as RawBookingPilgrim[]).filter((bpItem) => {
    const booking = bpItem.booking;
    const trip = booking?.trip;
    return booking?.booking_status === 'confirmed' && trip?.start_date && trip.start_date > today;
  });

  // Bulk check: which pilgrims have never logged in?
  const authUserIds = candidates.map((bpItem) => bpItem.pilgrim.auth_user_id);
  const neverLoggedIn = await fetchNeverLoggedIn(authUserIds);

  return eligiblePilgrims(candidates, neverLoggedIn);
}

// ============================================
// Triggers 2 & 3 — N days before trip
// ============================================

async function fetchEligibleForTripDaysTrigger(daysBeforeTrip: number): Promise<EligiblePilgrim[]> {
  const targetDate = buildTargetDate(daysBeforeTrip);

  // Fetch confirmed bookings where trip starts on the target date
  const { data: bookings, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, organization_id,
       trip:trips!inner(trip_name, start_date),
       booking_pilgrims(
         id, first_name, last_name, email, pilgrim_id,
         pilgrim:pilgrims!inner(auth_user_id)
       )`,
    )
    .eq('booking_status', 'confirmed');

  if (error) {
    return [];
  }
  if (!bookings?.length) {
    return [];
  }

  // Filter to target date in JS (avoids complex PostgREST nested filter)
  const targetBookings = (bookings as unknown as RawBooking[]).filter(
    (booking) => booking.trip?.start_date?.split('T')[0] === targetDate,
  );
  if (!targetBookings.length) {
    return [];
  }

  // Flatten all pilgrims with their booking context, keeping only those with user accounts
  const candidates: RawBookingPilgrim[] = targetBookings.flatMap((booking) =>
    (booking.booking_pilgrims ?? [])
      .filter((bpItem) => bpItem.pilgrim_id && bpItem.pilgrim?.auth_user_id && bpItem.email)
      .map((bpItem) => ({
        ...bpItem,
        booking: {
          id: booking.id,
          organization_id: booking.organization_id,
          booking_status: 'confirmed',
          trip: booking.trip,
        },
      })),
  );

  if (!candidates.length) {
    return [];
  }

  // Bulk check: which pilgrims have never logged in?
  const authUserIds = candidates.map((candidate) => candidate.pilgrim.auth_user_id);
  const neverLoggedIn = await fetchNeverLoggedIn(authUserIds);

  return eligiblePilgrims(candidates, neverLoggedIn);
}

// ============================================
// Raw type helpers (Supabase nested select shape)
// ============================================

interface RawTrip {
  trip_name: string;
  start_date: string;
}

interface RawBookingContext {
  id: string;
  organization_id: string;
  booking_status: string;
  trip: RawTrip | null;
}

interface RawPilgrim {
  auth_user_id: string;
}

interface RawBookingPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  pilgrim_id: string | null;
  booking: RawBookingContext;
  pilgrim: RawPilgrim;
}

interface RawBooking {
  id: string;
  organization_id: string;
  trip: RawTrip | null;
  booking_pilgrims: Array<Omit<RawBookingPilgrim, 'booking'> & { booking?: RawBookingContext }>;
}

function eligiblePilgrims(
  candidates: RawBookingPilgrim[],
  neverLoggedIn: Map<string, string | null>,
): EligiblePilgrim[] {
  return candidates
    .filter((candidate) => neverLoggedIn.has(candidate.pilgrim.auth_user_id))
    .map((candidate) => ({
      ...mapToEligiblePilgrim(candidate),
      appId: neverLoggedIn.get(candidate.pilgrim.auth_user_id) ?? undefined,
    }));
}

function mapToEligiblePilgrim(bp: RawBookingPilgrim): EligiblePilgrim {
  return {
    bookingPilgrimId: bp.id,
    bookingId: bp.booking.id,
    organizationId: bp.booking.organization_id,
    email: bp.email!,
    firstName: bp.first_name || null,
    tripName: bp.booking.trip?.trip_name ?? null,
    tripStartDate: bp.booking.trip?.start_date ?? '',
    authUserId: bp.pilgrim.auth_user_id,
  };
}

// ============================================
// Public API — three named exports for the cron route
// ============================================

export async function sendActivationReminders3DaysAfterActivation(): Promise<ReminderResult> {
  try {
    const pilgrims = await fetchEligibleForTrigger1();
    return processEligiblePilgrims(pilgrims, '3d_after_activation');
  } catch (error) {
    return { success: false, sent: 0, failed: 0, skipped: 0, error: String(error) };
  }
}

export async function sendActivationReminders2DaysBeforeTrip(): Promise<ReminderResult> {
  try {
    const pilgrims = await fetchEligibleForTripDaysTrigger(2);
    return processEligiblePilgrims(pilgrims, '2d_before_trip');
  } catch (error) {
    return { success: false, sent: 0, failed: 0, skipped: 0, error: String(error) };
  }
}

export async function sendActivationReminders1DayBeforeTrip(): Promise<ReminderResult> {
  try {
    const pilgrims = await fetchEligibleForTripDaysTrigger(1);
    return processEligiblePilgrims(pilgrims, '1d_before_trip');
  } catch (error) {
    return { success: false, sent: 0, failed: 0, skipped: 0, error: String(error) };
  }
}
