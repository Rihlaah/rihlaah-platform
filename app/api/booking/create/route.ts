import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Create admin client for database operations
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    
    // Extract and validate required fields
    const {
      trip_id,
      organisation_id,
      main_booker,
      travelers,
      room_selection,
      extras_selection,
      calculated_amounts,
      payment_method,
      payment_provider, // NIEUW: Payment provider (ideal, bancontact, creditcard, cash, etc.)
      pilgrims_count
    } = body

    if (!trip_id || !organisation_id || !main_booker || !room_selection || !calculated_amounts) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Get trip to retrieve reiscode
    const { data: trip, error: tripError } = await supabaseAdmin
      .from('trips')
      .select('reiscode')
      .eq('id', trip_id)
      .eq('organisatie_id', organisation_id)
      .single()

    if (tripError || !trip) {
      console.error('[booking/create] Trip not found:', tripError)
      return NextResponse.json(
        { error: 'Trip not found or does not belong to organisation' },
        { status: 404 }
      )
    }

    // Transform main_booker data to match RPC function expectations
    const transformedMainBooker = {
      first_name: main_booker.voornaam || main_booker.first_name || '',
      last_name: main_booker.achternaam || main_booker.last_name || '',
      birthdate: main_booker.geboortedatum || main_booker.birthdate || null,
      gender: main_booker.gender || (main_booker.aanhef === 'heer' ? 'man' : main_booker.aanhef === 'mevrouw' ? 'vrouw' : 'unknown'),
      email: main_booker.emailadres || main_booker.email || '',
      phone: main_booker.telefoon || main_booker.phone || null,
      address: main_booker.adres || main_booker.address || null,
      postcode: main_booker.postcode || null,
      city: main_booker.plaats || main_booker.city || null,
      country: main_booker.land || main_booker.country || null
    }

    // Validate required fields
    if (!transformedMainBooker.first_name || !transformedMainBooker.last_name || !transformedMainBooker.email || !transformedMainBooker.gender) {
      return NextResponse.json(
        { error: 'Missing required main booker fields (first_name, last_name, email, gender)' },
        { status: 400 }
      )
    }

    // Normalize payment_method to database values
    // Database only accepts 'full' or 'deposit'
    // All payment methods (ideal, bancontact, creditcard, cash, etc.) are stored as 'full'
    // Only explicit 'deposit' payments are stored as 'deposit'
    let normalizedPaymentMethod: string
    if (payment_method === 'deposit') {
      normalizedPaymentMethod = 'deposit'
    } else if (payment_method === 'cash' || payment_method === 'Contant betalen op kantoor') {
      normalizedPaymentMethod = 'full'
    } else {
      // All other payment methods (ideal, bancontact, creditcard, etc.) are stored as 'full'
      normalizedPaymentMethod = 'full'
    }

    // Calculate pilgrims_count if not provided
    const calculatedPilgrimsCount = pilgrims_count || (() => {
      // Sum all travelers except babies
      const total = Object.entries(travelers || {}).reduce((sum: number, [name, count]: [string, any]) => {
        // Exclude babies from count
        if (name.toLowerCase().includes('baby') || name.toLowerCase().includes("baby's")) {
          return sum
        }
        return sum + (typeof count === 'number' ? count : 0)
      }, 0)
      return total
    })()

    // Validate pilgrims_count
    if (!calculatedPilgrimsCount || calculatedPilgrimsCount <= 0) {
      return NextResponse.json(
        { error: 'Pilgrims count must be greater than 0' },
        { status: 400 }
      )
    }

    // Validate room_selection
    if (!Array.isArray(room_selection) || room_selection.length === 0) {
      return NextResponse.json(
        { error: 'Room selection is required and must be an array' },
        { status: 400 }
      )
    }

    // Call RPC function to create booking
    console.log('[booking/create] Calling RPC with params:', {
      p_organisation_id: organisation_id,
      p_trip_id: trip_id,
      p_pilgrims_count: calculatedPilgrimsCount,
      p_payment_method: normalizedPaymentMethod,
      p_payment_provider: payment_provider || null, // DEBUG: Log payment_provider (last parameter)
      room_selection_count: room_selection?.length || 0
    })
    
    const { data: bookingResult, error: rpcError } = await supabaseAdmin.rpc(
      'rpc_create_booking_with_pilgrims',
      {
        p_organisation_id: organisation_id,
        p_trip_id: trip_id,
        p_trip_reiscode: trip.reiscode || '',
        p_main_booker: transformedMainBooker,
        p_room_selection: room_selection,
        p_pilgrims_count: calculatedPilgrimsCount,
        p_payment_method: normalizedPaymentMethod,
        p_calculated_amounts: calculated_amounts,
        p_extras_selection: extras_selection || null,
        p_payment_provider: payment_provider || null // FIXED: Must be last parameter to match RPC function signature
      }
    )

    if (rpcError) {
      console.error('[booking/create] RPC error:', rpcError)
      console.error('[booking/create] RPC error details:', JSON.stringify(rpcError, null, 2))
      console.error('[booking/create] RPC error code:', rpcError.code)
      console.error('[booking/create] RPC error message:', rpcError.message)
      console.error('[booking/create] RPC error hint:', rpcError.hint)
      return NextResponse.json(
        { 
          error: rpcError.message || 'Failed to create booking',
          details: rpcError.details || rpcError.hint || rpcError.code || 'No additional details',
          code: rpcError.code
        },
        { status: 500 }
      )
    }

    if (!bookingResult || bookingResult.length === 0) {
      return NextResponse.json(
        { error: 'Booking creation returned no result' },
        { status: 500 }
      )
    }

    const booking = bookingResult[0]

    return NextResponse.json({
      success: true,
      booking: {
        id: booking.booking_id,
        booking_number: booking.booking_number,
        created_at: booking.created_at,
        payment_status: booking.payment_status,
        booking_status: booking.booking_status,
        version: booking.version
      }
    })
  } catch (error) {
    console.error('[booking/create] Error:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

