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

/**
 * Check for visa requirements and create alerts
 * Finds pilgrims on trips starting within the next 14 days with invalid or missing visa documents
 */
async function checkVisaRequirements(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting visa requirements check...')

  // Calculate date range (today to 14 days from now, start of day)
  const now = new Date()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const todayString = today.toISOString().split('T')[0] // YYYY-MM-DD

  const fourteenDaysFromNow = new Date(now)
  fourteenDaysFromNow.setDate(fourteenDaysFromNow.getDate() + 14)
  fourteenDaysFromNow.setHours(23, 59, 59, 999) // End of day
  const fourteenDaysFromNowString = fourteenDaysFromNow.toISOString().split('T')[0] // YYYY-MM-DD

  console.log(`[DailyChecks] Looking for trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  // Fetch trips that start within the next 14 days (excluding cancelled trips)
  const { data: trips, error: tripsError } = await supabaseAdmin
    .from('trips')
    .select(`
      id,
      reisnaam,
      startdatum,
      einddatum,
      organisatie_id,
      status
    `)
    .gte('startdatum', todayString)
    .lte('startdatum', fourteenDaysFromNowString)
    .neq('status', 'geannuleerd')

  if (tripsError) {
    console.error('[DailyChecks] Error fetching trips:', tripsError)
    return {
      success: false,
      error: tripsError.message,
      alertsCreated: 0,
    }
  }

  if (!trips || trips.length === 0) {
    console.log('[DailyChecks] No trips found to check')
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    }
  }

  console.log(`[DailyChecks] Found ${trips.length} trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  let alertsCreated = 0
  let alertsSkipped = 0
  let pilgrimsChecked = 0

  // Process each trip
  for (const trip of trips) {
    try {
      // Fetch all pilgrims for this trip via trip_pilgrims
      const { data: tripPilgrims, error: tripPilgrimsError } = await supabaseAdmin
        .from('trip_pilgrims')
        .select(`
          pilgrim_id,
          pilgrim:pilgrims(
            id,
            voornaam,
            achternaam,
            visum_status,
            visum_vervaldatum,
            organisatie_id
          )
        `)
        .eq('trip_id', trip.id)

      if (tripPilgrimsError) {
        console.error(`[DailyChecks] Error fetching pilgrims for trip ${trip.id}:`, tripPilgrimsError)
        continue
      }

      if (!tripPilgrims || tripPilgrims.length === 0) {
        console.log(`[DailyChecks] No pilgrims found for trip ${trip.id}`)
        continue
      }

      // Process each pilgrim
      for (const tripPilgrim of tripPilgrims) {
        const pilgrim = tripPilgrim.pilgrim as any
        if (!pilgrim) continue

        pilgrimsChecked++

        // Validate visa requirements
        const issues: string[] = []

        // Check A: visum_status must be 'Geldig'
        if (pilgrim.visum_status !== 'Geldig') {
          issues.push(`Visumstatus is '${pilgrim.visum_status}' in plaats van 'Geldig'`)
        }

        // Check B: visum_vervaldatum must be filled AND after trip.einddatum
        if (!pilgrim.visum_vervaldatum) {
          issues.push('Visum vervaldatum ontbreekt')
        } else {
          const visaExpiryDate = new Date(pilgrim.visum_vervaldatum)
          visaExpiryDate.setHours(0, 0, 0, 0)
          const tripEndDate = new Date(trip.einddatum)
          tripEndDate.setHours(0, 0, 0, 0)

          if (visaExpiryDate <= tripEndDate) {
            issues.push(`Visum vervalt op ${pilgrim.visum_vervaldatum}, maar reis eindigt op ${trip.einddatum}`)
          }
        }

        // Check C: There must be a document in pilgrim_documents with document_type = 'visum'
        const { data: visaDocuments, error: documentsError } = await supabaseAdmin
          .from('pilgrim_documents')
          .select('id')
          .eq('pilgrim_id', pilgrim.id)
          .eq('document_type', 'visum')
          .limit(1)

        if (documentsError) {
          console.error(`[DailyChecks] Error checking documents for pilgrim ${pilgrim.id}:`, documentsError)
          // Continue processing, but log the error
        }

        if (!visaDocuments || visaDocuments.length === 0) {
          issues.push('Visum document ontbreekt in documenten')
        }

        // If there are issues, check if alert already exists
        if (issues.length > 0) {
          // Check if there's already an open (unresolved) alert for this pilgrim and trip
          const { data: existingAlert, error: checkError } = await supabaseAdmin
            .from('org_alerts')
            .select('id')
            .eq('trip_id', trip.id)
            .eq('pilgrim_id', pilgrim.id)
            .eq('category', 'documentatie')
            .eq('title', 'Visum ontbreekt of ongeldig')
            .eq('is_resolved', false)
            .maybeSingle()

          if (checkError) {
            console.error(`[DailyChecks] Error checking existing alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`, checkError)
            continue
          }

          // If there's already an open alert, skip (don't create duplicate)
          if (existingAlert) {
            console.log(`[DailyChecks] Open alert already exists for pilgrim ${pilgrim.id} on trip ${trip.id}, skipping`)
            alertsSkipped++
            continue
          }

          // Create alert
          const pilgrimName = `${pilgrim.voornaam} ${pilgrim.achternaam}`.trim()
          const issuesText = issues.join('; ')

          const { error: insertError } = await supabaseAdmin
            .from('org_alerts')
            .insert({
              organisatie_id: trip.organisatie_id,
              trip_id: trip.id,
              pilgrim_id: pilgrim.id,
              category: 'documentatie',
              urgency: 'hoog',
              title: 'Visum ontbreekt of ongeldig',
              message: `Voor pelgrim ${pilgrimName} is de visumstatus niet in orde voor reis: ${trip.reisnaam}. ${issuesText}`,
              action_link: `/dashboard/organisator/pelgrims/${pilgrim.id}`,
              is_resolved: false,
            })

          if (insertError) {
            console.error(`[DailyChecks] Error creating alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`, insertError)
            continue
          }

          console.log(`[DailyChecks] ✅ Alert created for pilgrim ${pilgrimName} (${pilgrim.id}) on trip ${trip.reisnaam}`)
          alertsCreated++
        }
      }
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing trip ${trip.id}:`, error)
      continue
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: pilgrimsChecked,
  }
}

/**
 * Check for passport validity and create alerts
 * Finds pilgrims on trips starting within the next 14 days with invalid or missing passport documents
 * Validates that passport expires at least 6 months after trip end date
 */
async function checkPassportValidity(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting passport validity check...')

  // Calculate date range (today to 14 days from now, start of day)
  const now = new Date()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const todayString = today.toISOString().split('T')[0] // YYYY-MM-DD

  const fourteenDaysFromNow = new Date(now)
  fourteenDaysFromNow.setDate(fourteenDaysFromNow.getDate() + 14)
  fourteenDaysFromNow.setHours(23, 59, 59, 999) // End of day
  const fourteenDaysFromNowString = fourteenDaysFromNow.toISOString().split('T')[0] // YYYY-MM-DD

  console.log(`[DailyChecks] Looking for trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  // Fetch trips that start within the next 14 days (excluding cancelled trips)
  const { data: trips, error: tripsError } = await supabaseAdmin
    .from('trips')
    .select(`
      id,
      reisnaam,
      startdatum,
      einddatum,
      organisatie_id,
      status
    `)
    .gte('startdatum', todayString)
    .lte('startdatum', fourteenDaysFromNowString)
    .neq('status', 'geannuleerd')

  if (tripsError) {
    console.error('[DailyChecks] Error fetching trips:', tripsError)
    return {
      success: false,
      error: tripsError.message,
      alertsCreated: 0,
    }
  }

  if (!trips || trips.length === 0) {
    console.log('[DailyChecks] No trips found to check')
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    }
  }

  console.log(`[DailyChecks] Found ${trips.length} trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  let alertsCreated = 0
  let alertsSkipped = 0
  let pilgrimsChecked = 0

  // Process each trip
  for (const trip of trips) {
    try {
      // Fetch all pilgrims for this trip via trip_pilgrims
      const { data: tripPilgrims, error: tripPilgrimsError } = await supabaseAdmin
        .from('trip_pilgrims')
        .select(`
          pilgrim_id,
          pilgrim:pilgrims(
            id,
            voornaam,
            achternaam,
            paspoort_vervaldatum,
            organisatie_id
          )
        `)
        .eq('trip_id', trip.id)

      if (tripPilgrimsError) {
        console.error(`[DailyChecks] Error fetching pilgrims for trip ${trip.id}:`, tripPilgrimsError)
        continue
      }

      if (!tripPilgrims || tripPilgrims.length === 0) {
        console.log(`[DailyChecks] No pilgrims found for trip ${trip.id}`)
        continue
      }

      // Calculate required passport expiry date (trip end date + 6 months)
      const tripEndDate = new Date(trip.einddatum)
      tripEndDate.setHours(0, 0, 0, 0)
      const requiredPassportExpiryDate = new Date(tripEndDate)
      requiredPassportExpiryDate.setMonth(requiredPassportExpiryDate.getMonth() + 6)

      // Process each pilgrim
      for (const tripPilgrim of tripPilgrims) {
        const pilgrim = tripPilgrim.pilgrim as any
        if (!pilgrim) continue

        pilgrimsChecked++

        // Validate passport requirements
        const issues: string[] = []

        // Check A: paspoort_vervaldatum must be filled AND must be after (trip.einddatum + 6 months)
        if (!pilgrim.paspoort_vervaldatum) {
          issues.push('Paspoort vervaldatum ontbreekt')
        } else {
          const passportExpiryDate = new Date(pilgrim.paspoort_vervaldatum)
          passportExpiryDate.setHours(0, 0, 0, 0)

          if (passportExpiryDate <= requiredPassportExpiryDate) {
            issues.push(`Paspoort vervalt op ${pilgrim.paspoort_vervaldatum}, maar moet minimaal 6 maanden na reis einde (${requiredPassportExpiryDate.toISOString().split('T')[0]}) geldig zijn`)
          }
        }

        // Check B: There must be a document in pilgrim_documents with document_type = 'passport'
        const { data: passportDocuments, error: documentsError } = await supabaseAdmin
          .from('pilgrim_documents')
          .select('id')
          .eq('pilgrim_id', pilgrim.id)
          .eq('document_type', 'passport')
          .limit(1)

        if (documentsError) {
          console.error(`[DailyChecks] Error checking documents for pilgrim ${pilgrim.id}:`, documentsError)
          // Continue processing, but log the error
        }

        if (!passportDocuments || passportDocuments.length === 0) {
          issues.push('Paspoort document ontbreekt in documenten')
        }

        // If there are issues, check if alert already exists
        if (issues.length > 0) {
          // Check if there's already an open (unresolved) alert for this pilgrim and trip
          const { data: existingAlert, error: checkError } = await supabaseAdmin
            .from('org_alerts')
            .select('id')
            .eq('trip_id', trip.id)
            .eq('pilgrim_id', pilgrim.id)
            .eq('category', 'documentatie')
            .eq('title', 'Paspoort probleem')
            .eq('is_resolved', false)
            .maybeSingle()

          if (checkError) {
            console.error(`[DailyChecks] Error checking existing alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`, checkError)
            continue
          }

          // If there's already an open alert, skip (don't create duplicate)
          if (existingAlert) {
            console.log(`[DailyChecks] Open alert already exists for pilgrim ${pilgrim.id} on trip ${trip.id}, skipping`)
            alertsSkipped++
            continue
          }

          // Create alert
          const pilgrimName = `${pilgrim.voornaam} ${pilgrim.achternaam}`.trim()

          const { error: insertError } = await supabaseAdmin
            .from('org_alerts')
            .insert({
              organisatie_id: trip.organisatie_id,
              trip_id: trip.id,
              pilgrim_id: pilgrim.id,
              category: 'documentatie',
              urgency: 'hoog',
              title: 'Paspoort probleem',
              message: `Voor pelgrim ${pilgrimName} verloopt het paspoort binnen 6 maanden na reis of het document ontbreekt.`,
              action_link: `/dashboard/organisator/pelgrims/${pilgrim.id}`,
              is_resolved: false,
            })

          if (insertError) {
            console.error(`[DailyChecks] Error creating alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`, insertError)
            continue
          }

          console.log(`[DailyChecks] ✅ Alert created for pilgrim ${pilgrimName} (${pilgrim.id}) on trip ${trip.reisnaam}`)
          alertsCreated++
        }
      }
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing trip ${trip.id}:`, error)
      continue
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: pilgrimsChecked,
  }
}

/**
 * Check for missing guides in groups and create alerts
 * Finds groups on trips starting within the next 14 days without assigned guides
 */
async function checkMissingGuides(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting missing guides check...')

  // Calculate date range (today to 14 days from now, start of day)
  const now = new Date()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const todayString = today.toISOString().split('T')[0] // YYYY-MM-DD

  const fourteenDaysFromNow = new Date(now)
  fourteenDaysFromNow.setDate(fourteenDaysFromNow.getDate() + 14)
  fourteenDaysFromNow.setHours(23, 59, 59, 999) // End of day
  const fourteenDaysFromNowString = fourteenDaysFromNow.toISOString().split('T')[0] // YYYY-MM-DD

  console.log(`[DailyChecks] Looking for trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  // Fetch trips that start within the next 14 days (excluding cancelled trips)
  const { data: trips, error: tripsError } = await supabaseAdmin
    .from('trips')
    .select(`
      id,
      reisnaam,
      startdatum,
      organisatie_id,
      status
    `)
    .gte('startdatum', todayString)
    .lte('startdatum', fourteenDaysFromNowString)
    .neq('status', 'geannuleerd')

  if (tripsError) {
    console.error('[DailyChecks] Error fetching trips:', tripsError)
    return {
      success: false,
      error: tripsError.message,
      alertsCreated: 0,
    }
  }

  if (!trips || trips.length === 0) {
    console.log('[DailyChecks] No trips found to check')
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    }
  }

  console.log(`[DailyChecks] Found ${trips.length} trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  let alertsCreated = 0
  let alertsSkipped = 0
  let groupsChecked = 0

  // Process each trip
  for (const trip of trips) {
    try {
      // Fetch all groups for this trip without a guide
      const { data: groups, error: groupsError } = await supabaseAdmin
        .from('groups')
        .select(`
          id,
          group_name,
          guide_id
        `)
        .eq('trip_id', trip.id)
        .is('guide_id', null)

      if (groupsError) {
        console.error(`[DailyChecks] Error fetching groups for trip ${trip.id}:`, groupsError)
        continue
      }

      if (!groups || groups.length === 0) {
        console.log(`[DailyChecks] All groups for trip ${trip.id} have guides assigned`)
        continue
      }

      // Calculate days until trip start
      const tripStartDate = new Date(trip.startdatum)
      tripStartDate.setHours(0, 0, 0, 0)
      const todayDate = new Date(today)
      todayDate.setHours(0, 0, 0, 0)
      
      const timeDiff = tripStartDate.getTime() - todayDate.getTime()
      const daysUntilStart = Math.ceil(timeDiff / (1000 * 60 * 60 * 24))

      // Determine urgency based on days until start
      const urgency = daysUntilStart <= 7 ? 'hoog' : 'middel'

      // Process each group without a guide
      for (const group of groups) {
        groupsChecked++

        // Check if there's already an open (unresolved) alert for this trip and group
        const { data: existingAlert, error: checkError } = await supabaseAdmin
          .from('org_alerts')
          .select('id')
          .eq('trip_id', trip.id)
          .eq('category', 'operationeel')
          .eq('title', 'Geen begeleider toegewezen')
          .eq('is_resolved', false)
          .like('message', `%Groep '${group.group_name}'%`)
          .maybeSingle()

        if (checkError) {
          console.error(`[DailyChecks] Error checking existing alert for group ${group.id} on trip ${trip.id}:`, checkError)
          continue
        }

        // If there's already an open alert, skip (don't create duplicate)
        if (existingAlert) {
          console.log(`[DailyChecks] Open alert already exists for group ${group.group_name} on trip ${trip.id}, skipping`)
          alertsSkipped++
          continue
        }

        // Create alert
        const { error: insertError } = await supabaseAdmin
          .from('org_alerts')
          .insert({
            organisatie_id: trip.organisatie_id,
            trip_id: trip.id,
            category: 'operationeel',
            urgency: urgency,
            title: 'Geen begeleider toegewezen',
            message: `Groep '${group.group_name}' van reis '${trip.reisnaam}' heeft nog geen begeleider. Vertrek over ${daysUntilStart} dagen.`,
            action_link: `/dashboard/organisator/reizen/${trip.id}`,
            is_resolved: false,
          })

        if (insertError) {
          console.error(`[DailyChecks] Error creating alert for group ${group.id} on trip ${trip.id}:`, insertError)
          continue
        }

        console.log(`[DailyChecks] ✅ Alert created for group ${group.group_name} (${group.id}) on trip ${trip.reisnaam} (urgency: ${urgency})`)
        alertsCreated++
      }
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing trip ${trip.id}:`, error)
      continue
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: groupsChecked,
  }
}

/**
 * Check for incomplete room assignments and create alerts
 * Finds trips starting within the next 14 days where not all pilgrims are assigned to rooms for all accommodations
 */
async function checkRoomingStatus(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting rooming status check...')

  // Calculate date range (today to 14 days from now, start of day)
  const now = new Date()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const todayString = today.toISOString().split('T')[0] // YYYY-MM-DD

  const fourteenDaysFromNow = new Date(now)
  fourteenDaysFromNow.setDate(fourteenDaysFromNow.getDate() + 14)
  fourteenDaysFromNow.setHours(23, 59, 59, 999) // End of day
  const fourteenDaysFromNowString = fourteenDaysFromNow.toISOString().split('T')[0] // YYYY-MM-DD

  console.log(`[DailyChecks] Looking for trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  // Fetch trips that start within the next 14 days (excluding cancelled trips)
  const { data: trips, error: tripsError } = await supabaseAdmin
    .from('trips')
    .select(`
      id,
      reisnaam,
      startdatum,
      organisatie_id,
      status
    `)
    .gte('startdatum', todayString)
    .lte('startdatum', fourteenDaysFromNowString)
    .neq('status', 'geannuleerd')

  if (tripsError) {
    console.error('[DailyChecks] Error fetching trips:', tripsError)
    return {
      success: false,
      error: tripsError.message,
      alertsCreated: 0,
    }
  }

  if (!trips || trips.length === 0) {
    console.log('[DailyChecks] No trips found to check')
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    }
  }

  console.log(`[DailyChecks] Found ${trips.length} trips starting between ${todayString} and ${fourteenDaysFromNowString}`)

  let alertsCreated = 0
  let alertsSkipped = 0
  let accommodationsChecked = 0

  // Process each trip
  for (const trip of trips) {
    try {
      // Fetch all pilgrims for this trip
      const { data: allPilgrims, error: pilgrimsError } = await supabaseAdmin
        .from('trip_pilgrims')
        .select('pilgrim_id')
        .eq('trip_id', trip.id)

      if (pilgrimsError) {
        console.error(`[DailyChecks] Error fetching pilgrims for trip ${trip.id}:`, pilgrimsError)
        continue
      }

      if (!allPilgrims || allPilgrims.length === 0) {
        console.log(`[DailyChecks] No pilgrims found for trip ${trip.id}, skipping rooming check`)
        continue
      }

      const pilgrimIds = allPilgrims.map((p: any) => p.pilgrim_id).filter(Boolean)

      // Fetch all accommodations for this trip
      const { data: accommodations, error: accommodationsError } = await supabaseAdmin
        .from('trip_accommodations')
        .select(`
          id,
          hotel_name,
          city
        `)
        .eq('trip_id', trip.id)

      if (accommodationsError) {
        console.error(`[DailyChecks] Error fetching accommodations for trip ${trip.id}:`, accommodationsError)
        continue
      }

      if (!accommodations || accommodations.length === 0) {
        console.log(`[DailyChecks] No accommodations found for trip ${trip.id}, skipping rooming check`)
        continue
      }

      // Calculate days until trip start for urgency
      const tripStartDate = new Date(trip.startdatum)
      tripStartDate.setHours(0, 0, 0, 0)
      const todayDate = new Date(today)
      todayDate.setHours(0, 0, 0, 0)
      
      const timeDiff = tripStartDate.getTime() - todayDate.getTime()
      const daysUntilStart = Math.ceil(timeDiff / (1000 * 60 * 60 * 24))

      // Determine urgency based on days until start
      const urgency = daysUntilStart <= 7 ? 'hoog' : 'middel'

      // Check if there's already an open alert for this trip
      const { data: existingAlert, error: checkError } = await supabaseAdmin
        .from('org_alerts')
        .select('id')
        .eq('trip_id', trip.id)
        .eq('category', 'operationeel')
        .eq('title', 'Kamerindeling incompleet')
        .eq('is_resolved', false)
        .maybeSingle()

      if (checkError) {
        console.error(`[DailyChecks] Error checking existing alert for trip ${trip.id}:`, checkError)
        // Continue processing, but log the error
      }

      // If there's already an open alert, skip (one alert per trip is enough)
      if (existingAlert) {
        console.log(`[DailyChecks] Open rooming alert already exists for trip ${trip.id}, skipping`)
        alertsSkipped++
        accommodationsChecked += accommodations.length
        continue
      }

      // Process each accommodation
      let hasIncompleteRooming = false
      let incompleteAccommodations: Array<{ hotel_name: string; city: string; missingCount: number }> = []

      for (const accommodation of accommodations) {
        accommodationsChecked++

        // Step 1: Fetch all room_availability IDs for this accommodation
        const { data: roomAvailabilities, error: roomAvailError } = await supabaseAdmin
          .from('room_availability')
          .select('id')
          .eq('accommodation_id', accommodation.id)

        if (roomAvailError) {
          console.error(`[DailyChecks] Error fetching room availability for accommodation ${accommodation.id}:`, roomAvailError)
          continue
        }

        if (!roomAvailabilities || roomAvailabilities.length === 0) {
          // No rooms available for this accommodation, all pilgrims are missing
          hasIncompleteRooming = true
          incompleteAccommodations.push({
            hotel_name: accommodation.hotel_name,
            city: accommodation.city,
            missingCount: pilgrimIds.length
          })
          continue
        }

        const roomAvailabilityIds = roomAvailabilities.map((ra: any) => ra.id)

        // Step 2: Fetch all room assignments for these room availability IDs
        const { data: assignments, error: assignmentsError } = await supabaseAdmin
          .from('room_assignments')
          .select('pilgrim_id')
          .in('room_availability_id', roomAvailabilityIds)

        if (assignmentsError) {
          console.error(`[DailyChecks] Error fetching room assignments for accommodation ${accommodation.id}:`, assignmentsError)
          continue
        }

        // Get list of assigned pilgrim IDs for this accommodation
        const assignedPilgrimIds = (assignments || []).map((a: any) => a.pilgrim_id).filter(Boolean)

        // Find missing pilgrims (pilgrims in trip_pilgrims but not in assignments)
        const missingPilgrimIds = pilgrimIds.filter((pid: string) => !assignedPilgrimIds.includes(pid))

        if (missingPilgrimIds.length > 0) {
          hasIncompleteRooming = true
          incompleteAccommodations.push({
            hotel_name: accommodation.hotel_name,
            city: accommodation.city,
            missingCount: missingPilgrimIds.length
          })
        }
      }

      // Create alert if any accommodation has incomplete rooming
      if (hasIncompleteRooming) {
        // Create a summary message for all incomplete accommodations
        const accommodationMessages = incompleteAccommodations.map(acc => 
          `${acc.hotel_name} (${acc.city}): ${acc.missingCount} pelgrim(s)`
        ).join('; ')

        const { error: insertError } = await supabaseAdmin
          .from('org_alerts')
          .insert({
            organisatie_id: trip.organisatie_id,
            trip_id: trip.id,
            category: 'operationeel',
            urgency: urgency,
            title: 'Kamerindeling incompleet',
            message: `Kamerindeling is niet compleet voor reis '${trip.reisnaam}'. ${accommodationMessages} nog niet ingedeeld.`,
            action_link: `/dashboard/organisator/reizen/${trip.id}`,
            is_resolved: false,
          })

        if (insertError) {
          console.error(`[DailyChecks] Error creating rooming alert for trip ${trip.id}:`, insertError)
          continue
        }

        console.log(`[DailyChecks] ✅ Rooming alert created for trip ${trip.reisnaam} (${incompleteAccommodations.length} accommodations incomplete)`)
        alertsCreated++
      }
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing trip ${trip.id}:`, error)
      continue
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: accommodationsChecked,
  }
}

/**
 * Check for unpriced rooms and create notifications
 * Finds room_type_counts with count > 0 but price_per_person <= 0 or NULL
 * Only for active trips (status != 'gearchiveerd' and != 'geannuleerd')
 */
async function checkUnpricedRooms(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting unpriced rooms check...')

  // Fetch room_type_counts with count > 0 but no valid price
  const { data: unpricedRooms, error: roomsError } = await supabaseAdmin
    .from('room_type_counts')
    .select(`
      id,
      room_type,
      count,
      price_per_person,
      accommodation_id,
      trip_accommodations!inner(
        id,
        trip_id,
        trips!inner(
          id,
          reisnaam,
          organisatie_id,
          status
        )
      )
    `)
    .gt('count', 0)
    .or('price_per_person.is.null,price_per_person.lte.0')

  if (roomsError) {
    console.error('[DailyChecks] Error fetching unpriced rooms:', roomsError)
    return {
      success: false,
      error: roomsError.message,
      notificationsCreated: 0,
    }
  }

  if (!unpricedRooms || unpricedRooms.length === 0) {
    console.log('[DailyChecks] No unpriced rooms found')
    return {
      success: true,
      notificationsCreated: 0,
      notificationsSkipped: 0,
      checked: 0,
    }
  }

  console.log(`[DailyChecks] Found ${unpricedRooms.length} unpriced room types`)

  // Filter out archived and cancelled trips
  const activeUnpricedRooms = unpricedRooms.filter((room: any) => {
    const trip = room.trip_accommodations?.trips
    return trip && 
           trip.status !== 'gearchiveerd' && 
           trip.status !== 'geannuleerd'
  })

  console.log(`[DailyChecks] Found ${activeUnpricedRooms.length} unpriced rooms in active trips`)

  if (activeUnpricedRooms.length === 0) {
    return {
      success: true,
      notificationsCreated: 0,
      notificationsSkipped: 0,
      checked: unpricedRooms.length,
    }
  }

  let notificationsCreated = 0
  let notificationsSkipped = 0

  // Process each unpriced room
  for (const room of activeUnpricedRooms) {
    try {
      const trip = room.trip_accommodations?.trips
      if (!trip) {
        console.warn(`[DailyChecks] No trip data for room ${room.id}, skipping`)
        continue
      }

      // Check if there's already an unread notification for this trip and room type
      // We check for notifications with matching trip_id AND room_type in metadata
      const { data: existingNotifications, error: checkError } = await supabaseAdmin
        .from('notifications')
        .select('id')
        .eq('organization_id', trip.organisatie_id)
        .eq('title', 'Kamertype mist prijs')
        .eq('is_read', false)
      
      if (checkError) {
        console.error(`[DailyChecks] Error checking existing notifications for trip ${trip.id}:`, checkError)
        // Continue processing other rooms even if check fails
        continue
      }

      // Filter in-memory to check metadata for trip_id and room_type match
      const existingNotification = existingNotifications?.find((notif: any) => {
        const metadata = notif.metadata || {}
        return metadata.trip_id === trip.id && metadata.room_type === room.room_type
      })

      // If there's already an unread notification, skip (anti-spam)
      if (existingNotification) {
        console.log(`[DailyChecks] Unread notification already exists for trip ${trip.id} room ${room.room_type}, skipping`)
        notificationsSkipped++
        continue
      }

      // Create notification
      const { error: insertError } = await supabaseAdmin
        .from('notifications')
        .insert({
          organization_id: trip.organisatie_id,
          type: 'financial',
          urgency: 'medium',
          title: 'Kamertype mist prijs',
          message: `Let op: Kamertype '${room.room_type}' bij reis '${trip.reisnaam}' heeft voorraad maar geen prijs. Kamertype wordt nu niet getoond op boekingpagina.`,
          link: `/dashboard/organisator/reizen/${trip.id}/instellingen/boeking`,
          is_read: false,
          metadata: {
            trip_id: trip.id,
            room_type: room.room_type,
            accommodation_id: room.accommodation_id,
            room_type_count_id: room.id,
          },
        })

      if (insertError) {
        console.error(`[DailyChecks] Error creating notification for trip ${trip.id} room ${room.room_type}:`, insertError)
        continue
      }

      console.log(`[DailyChecks] ✅ Notification created for trip ${trip.reisnaam} room type ${room.room_type}`)
      notificationsCreated++
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing unpriced room ${room.id}:`, error)
      continue
    }
  }

  return {
    success: true,
    notificationsCreated,
    notificationsSkipped,
    checked: activeUnpricedRooms.length,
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
    // Step 2: Check Visa Requirements (Melding #4)
    // =====================================================
    const visaCheckResult = await checkVisaRequirements(supabaseAdmin)

    // =====================================================
    // Step 3: Check Passport Validity (Melding #5)
    // =====================================================
    const passportCheckResult = await checkPassportValidity(supabaseAdmin)

    // =====================================================
    // Step 4: Check Missing Guides (Melding #6)
    // =====================================================
    const missingGuidesResult = await checkMissingGuides(supabaseAdmin)

    // =====================================================
    // Step 5: Check Rooming Status (Melding #7)
    // =====================================================
    const roomingStatusResult = await checkRoomingStatus(supabaseAdmin)

    // =====================================================
    // Step 6: Check Unpriced Rooms (Melding #8)
    // =====================================================
    const unpricedRoomsResult = await checkUnpricedRooms(supabaseAdmin)

    const duration = Date.now() - startTime

    return NextResponse.json(
      {
        success: true,
        message: 'Daily checks completed',
        duration: `${duration}ms`,
        results: {
          overduePayments: paymentCheckResult,
          visaRequirements: visaCheckResult,
          passportValidity: passportCheckResult,
          missingGuides: missingGuidesResult,
          roomingStatus: roomingStatusResult,
          unpricedRooms: unpricedRoomsResult,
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

