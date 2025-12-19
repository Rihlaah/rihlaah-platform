'use server'

import { createClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { sendBrandedBookingCancellationEmail } from '@/lib/email'
import { getOrganizationBranding } from '@/lib/actions/branding'
import type { RefundDetails } from '@/emails/BookingCancellationEmail'

// Initialize Supabase admin client (service role for server actions)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)

interface ResendEmailResult {
  success: boolean
  message: string
  error?: string
}

/**
 * Server action to resend the booking completion email.
 * Creates a new token and sends the email to the main booker.
 */
export async function resendBookingCompletionEmail(bookingId: string): Promise<ResendEmailResult> {
  try {
    console.log('[resendBookingCompletionEmail] Starting for booking:', bookingId)

    // Step 1: Fetch booking with organisation info
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(`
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
      `)
      .eq('id', bookingId)
      .single()

    if (bookingError || !booking) {
      console.error('[resendBookingCompletionEmail] Booking fetch error:', bookingError)
      return {
        success: false,
        message: 'Boeking niet gevonden',
        error: bookingError?.message,
      }
    }

    // Step 2: Check if token is already used
    const { data: existingToken } = await supabaseAdmin
      .from('booking_completion_tokens')
      .select('id, used_at')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (existingToken?.used_at) {
      return {
        success: false,
        message: 'De pelgrim heeft het formulier al ingevuld. Een nieuwe email is niet nodig.',
      }
    }

    // Step 3: Get main booker email
    const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main')
    if (!mainBooker || !mainBooker.email) {
      return {
        success: false,
        message: 'Geen e-mailadres gevonden voor de hoofdboeker',
      }
    }

    // Step 4: Create a new token (or reuse existing if not used)
    const newToken = crypto.randomUUID()
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + 14) // 14 days validity

    const { error: tokenError } = await supabaseAdmin
      .from('booking_completion_tokens')
      .insert({
        booking_id: bookingId,
        token: newToken,
        expires_at: expiresAt.toISOString(),
      })

    if (tokenError) {
      console.error('[resendBookingCompletionEmail] Token creation error:', tokenError)
      return {
        success: false,
        message: 'Kon geen nieuwe token aanmaken',
        error: tokenError.message,
      }
    }

    // Step 5: Call the internal API to send the email
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
    const adminSecret = process.env.ADMIN_SECRET || 'internal-secret-key-change-in-production'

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
    })

    if (!emailResponse.ok) {
      const errorData = await emailResponse.json().catch(() => ({}))
      console.error('[resendBookingCompletionEmail] Email API error:', errorData)
      return {
        success: false,
        message: 'Kon de email niet versturen',
        error: errorData.error || 'Unknown error',
      }
    }

    console.log('[resendBookingCompletionEmail] Email sent successfully to:', mainBooker.email)

    // Revalidate the booking page to refresh data
    revalidatePath(`/dashboard/organisator/boekingen/${bookingId}`)

    return {
      success: true,
      message: `Boekingsbevestiging gestuurd naar ${mainBooker.email}`,
    }
  } catch (error: any) {
    console.error('[resendBookingCompletionEmail] Unexpected error:', error)
    return {
      success: false,
      message: 'Er is een onverwachte fout opgetreden',
      error: error.message,
    }
  }
}

/**
 * Server action to send booking cancellation email to the main booker.
 * Called after successful booking cancellation.
 */
export async function sendBookingCancellationEmail(
  bookingId: string,
  refundDetails: RefundDetails
): Promise<ResendEmailResult> {
  try {
    console.log('[sendBookingCancellationEmail] Starting for booking:', bookingId)

    // Step 1: Fetch booking with main booker info
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(`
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
      `)
      .eq('id', bookingId)
      .single()

    if (bookingError || !booking) {
      console.error('[sendBookingCancellationEmail] Booking fetch error:', bookingError)
      return {
        success: false,
        message: 'Boeking niet gevonden',
        error: bookingError?.message,
      }
    }

    // Step 2: Get main booker
    const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main')
    if (!mainBooker || !mainBooker.email) {
      console.warn('[sendBookingCancellationEmail] No main booker email found')
      return {
        success: false,
        message: 'Geen e-mailadres gevonden voor de hoofdboeker',
      }
    }

    // Step 3: Get organization branding
    const { branding, error: brandingError } = await getOrganizationBranding(booking.organisation_id)
    
    if (brandingError) {
      console.warn(`[sendBookingCancellationEmail] Could not load branding for org ${booking.organisation_id}: ${brandingError}`)
      // Continue with default branding
    }

    // Step 4: Format customer name
    const customerName = mainBooker.first_name && mainBooker.last_name
      ? `${mainBooker.first_name} ${mainBooker.last_name}`
      : mainBooker.first_name || 'Beste klant'

    // Step 5: Send branded cancellation email
    const emailResult = await sendBrandedBookingCancellationEmail({
      to: mainBooker.email,
      customerName,
      bookingNumber: booking.booking_number,
      refundDetails,
      branding,
    })

    if (!emailResult.success) {
      console.error('[sendBookingCancellationEmail] Email send error:', emailResult.error)
      return {
        success: false,
        message: 'Kon de email niet versturen',
        error: emailResult.error?.toString(),
      }
    }

    console.log('[sendBookingCancellationEmail] Cancellation email sent successfully to:', mainBooker.email)

    return {
      success: true,
      message: `Annuleringsbevestiging gestuurd naar ${mainBooker.email}`,
    }
  } catch (error: any) {
    console.error('[sendBookingCancellationEmail] Unexpected error:', error)
    return {
      success: false,
      message: 'Er is een onverwachte fout opgetreden',
      error: error.message,
    }
  }
}

