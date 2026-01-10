import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Beveiliging: check API key
const CRON_SECRET = process.env.CRON_SECRET

// Initialize Supabase admin client (service role for admin operations)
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

/**
 * Check for overdue payments and create alerts
 * Finds bookings with trips starting within the next 7 days that have outstanding balances
 */
async function checkOverduePayments(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting overdue payments check...')

  // Calculate date range (today to 7 days from now, start of day)
  const now = new Date()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const todayString = today.toISOString().split('T')[0] // YYYY-MM-DD

  const sevenDaysFromNow = new Date(now)
  sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7)
  sevenDaysFromNow.setHours(23, 59, 59, 999) // End of day
  const sevenDaysFromNowString = sevenDaysFromNow.toISOString().split('T')[0] // YYYY-MM-DD

  console.log(`[DailyChecks] Looking for trips starting between ${todayString} and ${sevenDaysFromNowString}`)

  // Fetch bookings that need payment checks
  const { data: bookings, error: bookingsError } = await supabaseAdmin
    .from('bookings')
    .select(`
      id,
      booking_number,
      total_amount,
      organisation_id,
      trip_id,
      trip:trips!inner(
        id,
        startdatum
      ),
      booking_payments(
        id,
        amount,
        stripe_status,
        payment_provider
      )
    `)
    .eq('booking_status', 'confirmed')
    .neq('payment_status', 'paid')

  if (bookingsError) {
    console.error('[DailyChecks] Error fetching bookings:', bookingsError)
    return {
      success: false,
      error: bookingsError.message,
      alertsCreated: 0,
    }
  }

  if (!bookings || bookings.length === 0) {
    console.log('[DailyChecks] No bookings found to check')
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    }
  }

  // Filter bookings where trip.startdatum is between today and 7 days from now
  const filteredBookings = bookings.filter((booking: any) => {
    if (!booking.trip?.startdatum) return false
    const tripStartDate = new Date(booking.trip.startdatum)
    tripStartDate.setHours(0, 0, 0, 0)
    const todayDate = new Date(today)
    todayDate.setHours(0, 0, 0, 0)
    const sevenDaysDate = new Date(sevenDaysFromNow)
    sevenDaysDate.setHours(0, 0, 0, 0)
    
    return tripStartDate >= todayDate && tripStartDate <= sevenDaysDate
  })

  console.log(`[DailyChecks] Found ${filteredBookings.length} bookings with trips starting between ${todayString} and ${sevenDaysFromNowString}`)

  let alertsCreated = 0
  let alertsSkipped = 0

  // Process each booking
  for (const booking of filteredBookings) {
    try {
      // Calculate total paid amount
      const payments = booking.booking_payments || []
      
      // Filter successful payments
      const successfulPayments = payments.filter((payment: any) => {
        // Stripe payments: check stripe_status
        if (payment.stripe_status) {
          return payment.stripe_status === 'paid' || payment.stripe_status === 'succeeded'
        }
        // Cash payments: check payment_provider
        if (payment.payment_provider === 'cash' || payment.payment_provider === 'contant') {
          return true
        }
        // If no status/provider info, assume it's a valid payment
        return true
      })

      const totalPaid = successfulPayments.reduce((sum: number, payment: any) => {
        return sum + (Number(payment.amount) || 0)
      }, 0)

      // Calculate outstanding balance
      const totalAmount = Number(booking.total_amount) || 0
      const outstandingBalance = Math.max(0, totalAmount - totalPaid)

      // Only create alert if there's an outstanding balance
      if (outstandingBalance <= 0) {
        console.log(`[DailyChecks] Booking ${booking.id} has no outstanding balance, skipping`)
        continue
      }

      // Check if there's already an open (unresolved) alert for this booking
      const { data: existingAlert, error: checkError } = await supabaseAdmin
        .from('org_alerts')
        .select('id')
        .eq('booking_id', booking.id)
        .eq('category', 'financieel')
        .eq('title', 'Betalingstermijn verstreken')
        .eq('is_resolved', false)
        .maybeSingle()

      if (checkError) {
        console.error(`[DailyChecks] Error checking existing alert for booking ${booking.id}:`, checkError)
        continue
      }

      // If there's already an open alert, skip (don't create duplicate)
      if (existingAlert) {
        console.log(`[DailyChecks] Open alert already exists for booking ${booking.id}, skipping`)
        alertsSkipped++
        continue
      }

      // Calculate days remaining until trip start
      if (!booking.trip?.startdatum) {
        console.warn(`[DailyChecks] Booking ${booking.id} has no trip start date, skipping`)
        continue
      }

      const tripStartDate = new Date(booking.trip.startdatum)
      tripStartDate.setHours(0, 0, 0, 0)
      const todayDate = new Date(today)
      todayDate.setHours(0, 0, 0, 0)
      
      const timeDiff = tripStartDate.getTime() - todayDate.getTime()
      const daysRemaining = Math.ceil(timeDiff / (1000 * 60 * 60 * 24))

      // Create alert with dynamic message
      const { error: insertError } = await supabaseAdmin
        .from('org_alerts')
        .insert({
          organisatie_id: booking.organisation_id,
          trip_id: booking.trip_id,
          booking_id: booking.id,
          category: 'financieel',
          urgency: 'hoog',
          title: 'Betalingstermijn verstreken',
          message: `Betaling voor boeking ${booking.booking_number} nog niet volledig. Reis vertrekt over ${daysRemaining} dagen. Neem contact op met hoofdboeker.`,
          action_link: `/dashboard/organisator/boekingen/${booking.id}`,
          is_resolved: false,
        })

      if (insertError) {
        console.error(`[DailyChecks] Error creating alert for booking ${booking.id}:`, insertError)
        continue
      }

      console.log(`[DailyChecks] ✅ Alert created for booking ${booking.id} (outstanding: €${outstandingBalance.toFixed(2)})`)
      alertsCreated++
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing booking ${booking.id}:`, error)
      continue
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: filteredBookings.length,
  }
}

export async function GET(req: NextRequest) {
  const startTime = Date.now()

  try {
    // =====================================================
    // SECURITY CHECK: Verify Authorization header
    // =====================================================
    const authHeader = req.headers.get('authorization')

    // Debug logging
    console.log('[DailyChecks] Auth check - Header present:', !!authHeader)
    console.log('[DailyChecks] Auth check - CRON_SECRET configured:', !!CRON_SECRET)
    if (CRON_SECRET) {
      console.log('[DailyChecks] Auth check - CRON_SECRET length:', CRON_SECRET.length)
      console.log('[DailyChecks] Auth check - CRON_SECRET first 4 chars:', CRON_SECRET.substring(0, 4))
    }

    if (!CRON_SECRET) {
      console.error('[DailyChecks] CRON_SECRET not configured')
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      )
    }

    // Normalize header (case-insensitive, trim whitespace)
    const normalizedHeader = authHeader?.trim() || ''
    const expectedAuth = `Bearer ${CRON_SECRET.trim()}`

    // Debug comparison
    console.log('[DailyChecks] Auth check - Normalized header length:', normalizedHeader.length)
    console.log('[DailyChecks] Auth check - Expected auth length:', expectedAuth.length)
    console.log('[DailyChecks] Auth check - Headers match:', normalizedHeader === expectedAuth)

    if (!normalizedHeader || normalizedHeader !== expectedAuth) {
      console.error('[DailyChecks] Unauthorized: Invalid or missing Authorization header')
      console.error('[DailyChecks] Received header:', normalizedHeader ? `${normalizedHeader.substring(0, 15)}...` : 'missing')
      console.error('[DailyChecks] Expected header:', `${expectedAuth.substring(0, 15)}...`)
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    console.log('[DailyChecks] Security check passed, starting daily checks...')

    // =====================================================
    // Step 1: Check Overdue Payments (Melding #3)
    // =====================================================
    const paymentCheckResult = await checkOverduePayments(supabaseAdmin)

    // =====================================================
    // TODO: Add more checks here in the future:
    // - Step 2: Check Visa expiration (Melding #4)
    // - Step 3: Check Passport expiration (Melding #5)
    // =====================================================

    const duration = Date.now() - startTime

    return NextResponse.json(
      {
        success: true,
        message: 'Daily checks completed',
        duration: `${duration}ms`,
        results: {
          overduePayments: paymentCheckResult,
          // Future checks will be added here
        },
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[DailyChecks] Unexpected error:', error)
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error.message,
      },
      { status: 500 }
    )
  }
}

