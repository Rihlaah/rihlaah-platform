import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Create admin client
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
)

export async function GET(req: NextRequest) {
  try {
    // Get query parameters
    const searchParams = req.nextUrl.searchParams
    const month = searchParams.get('month')
    const year = searchParams.get('year')

    if (!month || !year) {
      return NextResponse.json(
        { error: 'month and year are required' },
        { status: 400 }
      )
    }

    const monthNum = parseInt(month, 10)
    const yearNum = parseInt(year, 10)

    if (isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
      return NextResponse.json(
        { error: 'Invalid month. Must be between 1 and 12' },
        { status: 400 }
      )
    }

    if (isNaN(yearNum) || yearNum < 2020 || yearNum > 2100) {
      return NextResponse.json(
        { error: 'Invalid year' },
        { status: 400 }
      )
    }

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 }
      )
    }

    const accessToken = authHeader.substring(7)

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    const supabase = createClient(supabaseUrl, supabaseAnonKey)
    
    // Verify user with access token
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken)
    
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 }
      )
    }

    // Check if user is admin
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', user.id)
      .single()

    const { hasRole } = await import('@/lib/roleUtils')
    if (dbError || !dbUser || !hasRole(dbUser.role, 'admin')) {
      return NextResponse.json(
        { error: 'Unauthorized - Admin access required' },
        { status: 403 }
      )
    }

    // Calculate date range for the selected month/year
    const startDate = new Date(yearNum, monthNum - 1, 1)
    const endDate = new Date(yearNum, monthNum, 0, 23, 59, 59, 999) // Last day of month

    const startDateISO = startDate.toISOString()
    const endDateISO = endDate.toISOString()

    console.log(`[admin/finance] Fetching finance data for ${monthNum}/${yearNum} (${startDateISO} to ${endDateISO})`)

    // 1. Get all active organizations with logo from booking settings
    const { data: organizations, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select(`
        id,
        bedrijfsnaam,
        organization_booking_settings!left (
          branding_logo_url
        )
      `)
      .order('bedrijfsnaam', { ascending: true })

    if (orgError) {
      console.error('[admin/finance] Error fetching organizations:', {
        message: orgError.message,
        details: orgError.details,
        hint: orgError.hint,
        code: orgError.code
      })
      return NextResponse.json(
        { error: 'Failed to fetch organizations', details: orgError.message },
        { status: 500 }
      )
    }

    if (!organizations || organizations.length === 0) {
      return NextResponse.json({ data: [] })
    }

    // 2. For each organization, calculate financial data
    const financeData = await Promise.all(
      organizations.map(async (org) => {
        // 2a. Get fixed costs (subscription plan price)
        // Find active subscription that covers the selected month
        const { data: subscription, error: subError } = await supabaseAdmin
          .from('organization_subscriptions')
          .select(`
            id,
            plan_id,
            subscription_plans!inner (
              id,
              prijs,
              price_per_pax
            )
          `)
          .eq('organisatie_id', org.id)
          .eq('status', 'actief')
          .lte('start_datum', endDateISO) // Subscription started before or during the month
          .gte('eind_datum', startDateISO) // Subscription ends after or during the month
          .order('start_datum', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (subError) {
          console.error(`[admin/finance] Error fetching subscription for org ${org.id}:`, subError)
        }

        // Handle subscription data - subscription_plans is an array from the join
        const subscriptionPlan = subscription?.subscription_plans as unknown as { prijs?: number } | { prijs?: number }[] | null
        const fixedCosts = Array.isArray(subscriptionPlan)
          ? (subscriptionPlan[0]?.prijs || 0)
          : (subscriptionPlan?.prijs || 0)

        // 2b. Calculate variable costs (sum of total_fee for confirmed bookings in this month)
        const { data: bookings, error: bookingsError } = await supabaseAdmin
          .from('bookings')
          .select('id, total_fee, pilgrims_count')
          .eq('organisation_id', org.id)
          .eq('booking_status', 'confirmed')
          .gte('created_at', startDateISO)
          .lte('created_at', endDateISO)

        if (bookingsError) {
          console.error(`[admin/finance] Error fetching bookings for org ${org.id}:`, bookingsError)
        }

        const bookingsList = bookings || []
        const aantalBoekingen = bookingsList.length
        const aantalPelgrims = bookingsList.reduce((sum, b) => sum + (b.pilgrims_count || 0), 0)
        const variabeleKosten = bookingsList.reduce((sum, b) => sum + (Number(b.total_fee) || 0), 0)

        // 2c. Get payment status from organization_invoice_payments
        const { data: paymentStatus, error: statusError } = await supabaseAdmin
          .from('organization_invoice_payments')
          .select('status')
          .eq('organisation_id', org.id)
          .eq('month', monthNum)
          .eq('year', yearNum)
          .maybeSingle()

        // Default to 'open' if no record exists
        const invoiceStatus = paymentStatus?.status || 'open'

        // 2d. Calculate total
        const totaalBedrag = fixedCosts + variabeleKosten

        // Extract logo_url from booking settings (can be array or object)
        const bookingSettings = org.organization_booking_settings as unknown as { branding_logo_url?: string | null } | { branding_logo_url?: string | null }[] | null
        const logoUrl = Array.isArray(bookingSettings)
          ? (bookingSettings[0]?.branding_logo_url || null)
          : (bookingSettings?.branding_logo_url || null)

        return {
          organization_id: org.id, // Keep as organization_id for frontend consistency
          bedrijfsnaam: org.bedrijfsnaam,
          logo_url: logoUrl,
          aantal_boekingen: aantalBoekingen,
          aantal_pelgrims: aantalPelgrims,
          vaste_kosten: fixedCosts,
          variabele_kosten: variabeleKosten,
          totaal_bedrag: totaalBedrag,
          invoice_status: invoiceStatus
        }
      })
    )

    return NextResponse.json({ data: financeData })
  } catch (error: any) {
    console.error('[admin/finance] Unexpected error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}

