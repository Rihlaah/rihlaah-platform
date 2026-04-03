'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedBookingCancellationEmail, sendBrandedPaymentReminder } from '@/lib/email';
import { hasRole } from '@/lib/helpers/role-utils';

import type { RefundDetails } from '@/emails/BookingCancellationEmail';

// Initialize Supabase admin client (service role for server actions)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

interface ResendEmailResult {
  success: boolean;
  message: string;
  error?: string;
}

/**
 * Server action to resend the booking completion email.
 * Creates a new token and sends the email to the main booker.
 */
export async function resendBookingCompletionEmail(bookingId: string): Promise<ResendEmailResult> {
  try {
    console.log('[resendBookingCompletionEmail] Starting for booking:', bookingId);

    // Step 1: Fetch booking with organisation info
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        organisation_id,
        total_amount,
        deposit_amount,
        payment_status,
        trip:trips!left(
          id,
          reisnaam,
          startdatum,
          einddatum
        ),
        booking_pilgrims(
          id,
          first_name,
          last_name,
          email,
          type
        )
      `,
      )
      .eq('id', bookingId)
      .single();

    if (bookingError || !booking) {
      console.error('[resendBookingCompletionEmail] Booking fetch error:', bookingError);
      return {
        success: false,
        message: 'Boeking niet gevonden',
        error: bookingError?.message,
      };
    }

    // Step 2: Check if token is already used
    const { data: existingToken } = await supabaseAdmin
      .from('booking_completion_tokens')
      .select('id, used_at')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (existingToken?.used_at) {
      return {
        success: false,
        message: 'De pelgrim heeft het formulier al ingevuld. Een nieuwe email is niet nodig.',
      };
    }

    // Step 3: Get main booker email
    const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main');
    if (!mainBooker || !mainBooker.email) {
      return {
        success: false,
        message: 'Geen e-mailadres gevonden voor de hoofdboeker',
      };
    }

    // Step 4: Create a new token (or reuse existing if not used)
    const newToken = crypto.randomUUID();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 14); // 14 days validity

    const { error: tokenError } = await supabaseAdmin.from('booking_completion_tokens').insert({
      booking_id: bookingId,
      token: newToken,
      expires_at: expiresAt.toISOString(),
    });

    if (tokenError) {
      console.error('[resendBookingCompletionEmail] Token creation error:', tokenError);
      return {
        success: false,
        message: 'Kon geen nieuwe token aanmaken',
        error: tokenError.message,
      };
    }

    // Step 5: Call the internal API to send the email
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    const adminSecret = process.env.ADMIN_SECRET;
    if (!adminSecret) throw new Error('ADMIN_SECRET environment variable is not configured');

    const emailResponse = await fetch(`${siteUrl}/api/internal/send-booking-confirmation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-secret': adminSecret,
      },
      body: JSON.stringify({
        bookingId: booking.id,
        token: newToken,
        organisationId: booking.organisation_id,
      }),
    });

    if (!emailResponse.ok) {
      const errorData = await emailResponse.json().catch(() => ({}));
      console.error('[resendBookingCompletionEmail] Email API error:', errorData);
      return {
        success: false,
        message: 'Kon de email niet versturen',
        error: errorData.error || 'Unknown error',
      };
    }

    console.log('[resendBookingCompletionEmail] Email sent successfully to:', mainBooker.email);

    // Revalidate the booking page to refresh data
    revalidatePath(`/dashboard/organisator/boekingen/${bookingId}`);

    return {
      success: true,
      message: `Boekingsbevestiging gestuurd naar ${mainBooker.email}`,
    };
  } catch (error: any) {
    console.error('[resendBookingCompletionEmail] Unexpected error:', error);
    return {
      success: false,
      message: 'Er is een onverwachte fout opgetreden',
      error: error.message,
    };
  }
}

/**
 * Server action to send booking cancellation email to the main booker.
 * Called after successful booking cancellation.
 */
export async function sendBookingCancellationEmail(
  bookingId: string,
  refundDetails: RefundDetails,
): Promise<ResendEmailResult> {
  try {
    console.log('[sendBookingCancellationEmail] Starting for booking:', bookingId);

    // Step 1: Fetch booking with main booker info
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        organisation_id,
        booking_pilgrims(
          id,
          first_name,
          last_name,
          email,
          type
        )
      `,
      )
      .eq('id', bookingId)
      .single();

    if (bookingError || !booking) {
      console.error('[sendBookingCancellationEmail] Booking fetch error:', bookingError);
      return {
        success: false,
        message: 'Boeking niet gevonden',
        error: bookingError?.message,
      };
    }

    // Step 2: Get main booker
    const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main');
    if (!mainBooker || !mainBooker.email) {
      console.warn('[sendBookingCancellationEmail] No main booker email found');
      return {
        success: false,
        message: 'Geen e-mailadres gevonden voor de hoofdboeker',
      };
    }

    // Step 3: Get organization branding
    const { branding, error: brandingError } = await getOrganizationBranding(
      booking.organisation_id,
    );

    if (brandingError) {
      console.warn(
        `[sendBookingCancellationEmail] Could not load branding for org ${booking.organisation_id}: ${brandingError}`,
      );
      // Continue with default branding
    }

    // Step 4: Format customer name
    const customerName =
      mainBooker.first_name && mainBooker.last_name
        ? `${mainBooker.first_name} ${mainBooker.last_name}`
        : mainBooker.first_name || 'Beste klant';

    // Step 5: Send branded cancellation email
    const emailResult = await sendBrandedBookingCancellationEmail({
      to: mainBooker.email,
      customerName,
      bookingNumber: booking.booking_number,
      refundDetails,
      branding,
      organisationId: booking.organisation_id, // From booking context
    });

    if (!emailResult.success) {
      console.error('[sendBookingCancellationEmail] Email send error:', emailResult.error);
      return {
        success: false,
        message: 'Kon de email niet versturen',
        error: emailResult.error?.toString(),
      };
    }

    console.log(
      '[sendBookingCancellationEmail] Cancellation email sent successfully to:',
      mainBooker.email,
    );

    return {
      success: true,
      message: `Annuleringsbevestiging gestuurd naar ${mainBooker.email}`,
    };
  } catch (error: any) {
    console.error('[sendBookingCancellationEmail] Unexpected error:', error);
    return {
      success: false,
      message: 'Er is een onverwachte fout opgetreden',
      error: error.message,
    };
  }
}

/**
 * Server action to manually send a payment reminder email.
 * Called from the organizer dashboard.
 * NOTE: Does NOT update payment_reminder_sent column (that's only for cronjob).
 */
export async function sendManualPaymentReminder(
  bookingId: string,
  deadline: string,
): Promise<ResendEmailResult> {
  try {
    console.log(
      '[sendManualPaymentReminder] Starting for booking:',
      bookingId,
      'deadline:',
      deadline,
    );

    // Step 1: Security check - verify user is authenticated and is organisator
    const cookieStore = await cookies();

    const supabaseAuth = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {
              // Server Actions kunnen niet altijd cookies zetten
            }
          },
        },
      },
    );

    const {
      data: { user: authUser },
      error: authError,
    } = await supabaseAuth.auth.getUser();

    if (authError || !authUser) {
      console.error('[sendManualPaymentReminder] Auth error:', authError);
      return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
    }

    // Fetch user data to check role
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .single();

    if (dbError || !dbUser) {
      console.error('[sendManualPaymentReminder] User not found:', dbError);
      return { success: false, message: 'Je gebruikersprofiel kon niet worden gevonden.' };
    }

    // Check if user is organisator or admin
    if (!hasRole(dbUser.role, 'organisator') && !hasRole(dbUser.role, 'admin')) {
      console.error('[sendManualPaymentReminder] User is not an organisator or admin');
      return {
        success: false,
        message: 'Alleen organisatoren kunnen betalingsherinneringen versturen.',
      };
    }

    // Step 2: Fetch booking with all necessary data
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        booking_status,
        total_amount,
        organisation_id,
        trip:trips!left(
          id,
          reisnaam,
          startdatum
        ),
        booking_pilgrims(
          id,
          first_name,
          last_name,
          email,
          type
        )
      `,
      )
      .eq('id', bookingId)
      .single();

    if (bookingError || !booking) {
      console.error('[sendManualPaymentReminder] Booking fetch error:', bookingError);
      return {
        success: false,
        message: 'Boeking niet gevonden',
        error: bookingError?.message,
      };
    }

    // Cast nested relation (Supabase infers array for joined tables)
    const trip = booking.trip as unknown as {
      id: string;
      reisnaam: string;
      startdatum: string;
    } | null;

    // Step 3: Verify user has access to this booking's organisation
    if (!hasRole(dbUser.role, 'admin') && dbUser.organisatie_id !== booking.organisation_id) {
      console.error('[sendManualPaymentReminder] User does not have access to this booking');
      return { success: false, message: 'Je hebt geen toegang tot deze boeking.' };
    }

    // Step 4: Validate booking status
    if (booking.booking_status !== 'confirmed') {
      return {
        success: false,
        message: 'Alleen bevestigde boekingen kunnen een betalingsherinnering krijgen.',
      };
    }

    // Step 5: Calculate outstanding balance
    const { data: payments, error: paymentsError } = await supabaseAdmin
      .from('booking_payments')
      .select('amount, stripe_status')
      .eq('booking_id', bookingId)
      .in('stripe_status', ['paid', 'succeeded']);

    if (paymentsError) {
      console.error('[sendManualPaymentReminder] Error fetching payments:', paymentsError);
      // Continue with calculation using booking data
    }

    const paidAmount = (payments || []).reduce((sum, payment) => {
      return sum + (Number(payment.amount) || 0);
    }, 0);

    const totalAmount = Number(booking.total_amount) || 0;
    const outstandingBalance = Math.max(0, totalAmount - paidAmount);

    // Step 6: Validate outstanding balance > 0
    if (outstandingBalance <= 0) {
      return {
        success: false,
        message: 'Deze boeking heeft geen openstaand bedrag.',
      };
    }

    // Step 7: Get main booker
    const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main');
    if (!mainBooker || !mainBooker.email) {
      return {
        success: false,
        message: 'Geen e-mailadres gevonden voor de hoofdboeker',
      };
    }

    // Step 8: Get organization branding
    const { branding, error: brandingError } = await getOrganizationBranding(
      booking.organisation_id,
    );

    if (brandingError) {
      console.warn(
        `[sendManualPaymentReminder] Could not load branding for org ${booking.organisation_id}: ${brandingError}`,
      );
      // Continue with default branding
    }

    // Step 9: Format customer name
    const customerName =
      mainBooker.first_name && mainBooker.last_name
        ? `${mainBooker.first_name} ${mainBooker.last_name}`
        : mainBooker.first_name || 'Beste klant';

    // Step 10: Format outstanding balance as currency
    const outstandingBalanceFormatted = new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(outstandingBalance);

    // Step 11: Format start date
    const formatDate = (dateString: string | null) => {
      if (!dateString) {
        return 'Onbekend';
      }
      const date = new Date(dateString);
      return date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
    };

    const startDate = formatDate(trip?.startdatum ?? null);

    // Step 12: Get payment link (if available)
    const { data: latestPayment } = await supabaseAdmin
      .from('booking_payments')
      .select('payment_link')
      .eq('booking_id', bookingId)
      .not('payment_link', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const paymentLink = latestPayment?.payment_link || undefined;

    // Step 13: Send branded payment reminder email
    const emailResult = await sendBrandedPaymentReminder({
      to: mainBooker.email,
      customerName,
      bookingNumber: booking.booking_number,
      tripName: trip?.reisnaam || 'Reis',
      startDate,
      outstandingBalance: outstandingBalanceFormatted,
      paymentLink,
      deadline, // Use provided deadline
      branding,
      organisationId: booking.organisation_id,
    });

    if (!emailResult.success) {
      console.error('[sendManualPaymentReminder] Email send error:', emailResult.error);
      return {
        success: false,
        message: 'Kon de email niet versturen',
        error: emailResult.error?.toString(),
      };
    }

    console.log(
      '[sendManualPaymentReminder] Payment reminder email sent successfully to:',
      mainBooker.email,
    );

    // Revalidate the booking page to refresh data
    revalidatePath(`/dashboard/organisator/boekingen/${bookingId}`);

    return {
      success: true,
      message: `Betalingsherinnering gestuurd naar ${mainBooker.email}`,
    };
  } catch (error: any) {
    console.error('[sendManualPaymentReminder] Unexpected error:', error);
    return {
      success: false,
      message: 'Er is een onverwachte fout opgetreden',
      error: error.message,
    };
  }
}
