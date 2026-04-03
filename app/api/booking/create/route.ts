import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { rateLimit } from '@/lib/helpers/rate-limit';

import type { NextRequest } from 'next/server';

// Create admin client for database operations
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

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'
    const { success } = rateLimit(`booking-create:${ip}`, 20, 15 * 60 * 1000)
    if (!success) return apiError(API_ERRORS.RATE_LIMITED, 429)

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
      pilgrims_count,
      discount_code_id, // Discount code ID (nullable)
      discount_amount, // Discount amount (nullable, defaults to 0)
    } = body;

    if (!trip_id || !organisation_id || !main_booker || !room_selection || !calculated_amounts) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Get trip to retrieve reiscode
    const { data: trip, error: tripError } = await supabaseAdmin
      .from('trips')
      .select('reiscode')
      .eq('id', trip_id)
      .eq('organisatie_id', organisation_id)
      .single();

    if (tripError || !trip) {
      console.error('[booking/create] Trip not found:', tripError);
      return NextResponse.json(
        { error: 'Trip not found or does not belong to organisation' },
        { status: 404 },
      );
    }

    // Transform main_booker data to match RPC function expectations
    const transformedMainBooker = {
      first_name: main_booker.voornaam || main_booker.first_name || '',
      last_name: main_booker.achternaam || main_booker.last_name || '',
      birthdate: main_booker.geboortedatum || main_booker.birthdate || null,
      gender:
        main_booker.gender ||
        (main_booker.aanhef === 'heer'
          ? 'man'
          : main_booker.aanhef === 'mevrouw'
            ? 'vrouw'
            : 'unknown'),
      email: main_booker.emailadres || main_booker.email || '',
      phone: main_booker.telefoon || main_booker.phone || null,
      address: main_booker.adres || main_booker.address || null,
      postcode: main_booker.postcode || null,
      city: main_booker.plaats || main_booker.city || null,
      country: main_booker.land || main_booker.country || null,
    };

    // Validate required fields
    if (
      !transformedMainBooker.first_name ||
      !transformedMainBooker.last_name ||
      !transformedMainBooker.email ||
      !transformedMainBooker.gender
    ) {
      return NextResponse.json(
        { error: 'Missing required main booker fields (first_name, last_name, email, gender)' },
        { status: 400 },
      );
    }

    // Normalize payment_method to database values
    // Database only accepts 'full' or 'deposit'
    // All payment methods (ideal, bancontact, creditcard, cash, etc.) are stored as 'full'
    // Only explicit 'deposit' payments are stored as 'deposit'
    let normalizedPaymentMethod: string;
    if (payment_method === 'deposit') {
      normalizedPaymentMethod = 'deposit';
    } else if (payment_method === 'cash' || payment_method === 'Contant betalen op kantoor') {
      normalizedPaymentMethod = 'full';
    } else {
      // All other payment methods (ideal, bancontact, creditcard, etc.) are stored as 'full'
      normalizedPaymentMethod = 'full';
    }

    // Calculate pilgrims_count if not provided
    const calculatedPilgrimsCount =
      pilgrims_count ||
      (() => {
        // Sum all travelers except babies
        const total = Object.entries(travelers || {}).reduce(
          (sum: number, [name, count]: [string, any]) => {
            // Exclude babies from count
            if (name.toLowerCase().includes('baby') || name.toLowerCase().includes("baby's")) {
              return sum;
            }
            return sum + (typeof count === 'number' ? count : 0);
          },
          0,
        );
        return total;
      })();

    // Validate pilgrims_count
    if (!calculatedPilgrimsCount || calculatedPilgrimsCount <= 0) {
      return NextResponse.json({ error: 'Pilgrims count must be greater than 0' }, { status: 400 });
    }

    // Validate room_selection
    if (!Array.isArray(room_selection) || room_selection.length === 0) {
      return NextResponse.json(
        { error: 'Room selection is required and must be an array' },
        { status: 400 },
      );
    }

    // =====================================================
    // Step: Get room type counts for pricing (snapshot)
    // =====================================================
    const roomTypeCountIds = room_selection.map((r: any) => r.room_type_count_id).filter(Boolean);

    if (roomTypeCountIds.length === 0) {
      return NextResponse.json(
        { error: 'No valid room_type_count_id found in room_selection' },
        { status: 400 },
      );
    }

    const { data: roomTypeCountsData, error: roomTypeCountsError } = await supabaseAdmin
      .from('room_type_counts')
      .select('id, room_type, price_per_person, is_bookable, count, price_label')
      .in('id', roomTypeCountIds);

    if (roomTypeCountsError) {
      console.error('[booking/create] Error fetching room type counts:', roomTypeCountsError);
      return NextResponse.json(
        { error: 'Failed to fetch room type counts', details: roomTypeCountsError.message },
        { status: 500 },
      );
    }

    if (!roomTypeCountsData || roomTypeCountsData.length === 0) {
      return NextResponse.json(
        { error: 'No room type counts found for the selected rooms' },
        { status: 404 },
      );
    }

    // Build map for quick lookup
    const roomTypeCountsMap = new Map();
    for (const rtc of roomTypeCountsData) {
      roomTypeCountsMap.set(rtc.id, rtc);
    }

    // =====================================================
    // Step: Get extras config for pricing (snapshot)
    // =====================================================
    // Get organization booking settings
    const { data: orgSettings, error: orgSettingsError } = await supabaseAdmin
      .from('organization_booking_settings')
      .select('extras_config')
      .eq('organisatie_id', organisation_id)
      .single();

    if (orgSettingsError && orgSettingsError.code !== 'PGRST116') {
      console.error('[booking/create] Error fetching org settings:', orgSettingsError);
    }

    // Get trip booking settings
    const { data: tripSettings, error: tripSettingsError } = await supabaseAdmin
      .from('trip_booking_settings')
      .select('extras_config_override')
      .eq('trip_id', trip_id)
      .single();

    if (tripSettingsError && tripSettingsError.code !== 'PGRST116') {
      console.error('[booking/create] Error fetching trip settings:', tripSettingsError);
    }

    // Merge extras config (trip override takes precedence)
    let extrasConfig: any[] = [];
    if (tripSettings?.extras_config_override) {
      extrasConfig = Array.isArray(tripSettings.extras_config_override)
        ? tripSettings.extras_config_override
        : [];
    } else if (orgSettings?.extras_config) {
      extrasConfig = Array.isArray(orgSettings.extras_config) ? orgSettings.extras_config : [];
    }

    // Build map for quick lookup
    const extrasConfigMap = new Map();

    // DEBUG: Log de ruwe config om te zien wat er binnenkomt
    console.log('[booking/create] Raw extras config from DB:', JSON.stringify(extrasConfig));

    for (const extra of extrasConfig) {
      // FIX 1: Gebruik name als code als code ontbreekt
      const code = extra.code || extra.name;

      // FIX 2: Gebruik price_per_person als unit_price ontbreekt
      // (Sommige oude records gebruiken price_per_person)
      const unitPrice =
        extra.unit_price !== undefined ? extra.unit_price : extra.price_per_person || 0;

      if (code && extra.is_active !== false) {
        extrasConfigMap.set(code, {
          code: code,
          name: extra.name,
          description: extra.description,
          price_type: extra.price_type || 'per_person', // Default fallback
          unit_price: unitPrice,
          max_quantity: extra.max_quantity,
          is_default_selected: extra.is_default_selected,
          is_active: extra.is_active !== false, // Default true als undefined
        });
      }
    }

    console.log('[booking/create] Built extras map keys:', Array.from(extrasConfigMap.keys()));

    // =====================================================
    // Step: Enrich room_selection with prices (snapshot)
    // =====================================================
    const roomSelectionWithPrice = room_selection.map((room: any) => {
      const roomTypeCount = roomTypeCountsMap.get(room.room_type_count_id);
      if (!roomTypeCount) {
        throw new Error(`Room type count not found: ${room.room_type_count_id}`);
      }

      return {
        room_type_count_id: room.room_type_count_id,
        room_type: roomTypeCount.room_type, // Snapshot from database
        room_type_label: room.room_type_label,
        quantity: room.quantity,
        occupancy: room.occupancy || room.quantity, // Metadata only
        unit_price_per_person: roomTypeCount.price_per_person || 0, // Snapshot from database
      };
    });

    // =====================================================
    // Step: Enrich extras_selection with prices (snapshot)
    // =====================================================
    const extrasSelectionWithPrice =
      extras_selection && Array.isArray(extras_selection) && extras_selection.length > 0
        ? extras_selection.map((extra: any) => {
            // Try to find config by extra_code first, then by name (fallback)
            const lookupKey = extra.extra_code || extra.name || extra.code;
            let extraConfig = extrasConfigMap.get(lookupKey);

            // If not found, try with name as fallback
            if (!extraConfig && extra.name) {
              extraConfig = extrasConfigMap.get(extra.name);
            }

            if (!extraConfig) {
              console.error(
                `[booking/create] ERROR: Extra config not found for lookup key: ${lookupKey}`,
              );
              console.error(`[booking/create] Extra object:`, JSON.stringify(extra));
              console.error(
                `[booking/create] Available extra codes in config:`,
                Array.from(extrasConfigMap.keys()),
              );
              throw new Error(
                `Extra config not found for code: ${lookupKey}. Available codes: ${Array.from(extrasConfigMap.keys()).join(', ')}`,
              );
            }

            // Get snapshot values from database config
            const unitPrice = extraConfig.unit_price;
            const priceType = extraConfig.price_type;

            // Validate unit_price exists
            if (unitPrice === null || unitPrice === undefined) {
              throw new Error(`Unit price is missing for extra: ${lookupKey}`);
            }

            // Calculate total_price based on price_type
            const totalPrice = priceType === 'per_person' ? unitPrice * extra.quantity : unitPrice;

            // Round to 2 decimal places
            const roundedTotalPrice = Math.round(totalPrice * 100) / 100;

            // Return enriched object with price snapshots
            return {
              extra_code: extra.extra_code,
              name: extraConfig.name, // Use name from config (snapshot)
              unit_price: unitPrice, // Snapshot from database
              price_type: priceType, // Snapshot from database
              quantity: extra.quantity,
              total_price: roundedTotalPrice, // Calculated snapshot
            };
          })
        : null;

    // =====================================================
    // Step: Call RPC function to create booking
    // CRITICAL: Use enriched data with price snapshots
    // =====================================================
    console.log('[booking/create] --- PAYLOAD CHECK ---');
    console.log(
      '[booking/create] Room Selection (Enriched):',
      JSON.stringify(roomSelectionWithPrice?.[0] || 'Empty'),
    );
    console.log(
      '[booking/create] Extras Selection (Enriched):',
      JSON.stringify(extrasSelectionWithPrice?.[0] || 'Empty'),
    );

    // Call RPC function to create booking
    console.log('[booking/create] Calling RPC with params:', {
      p_organisation_id: organisation_id,
      p_trip_id: trip_id,
      p_pilgrims_count: calculatedPilgrimsCount,
      p_payment_method: normalizedPaymentMethod,
      p_payment_provider: payment_provider || null,
      room_selection_count: roomSelectionWithPrice?.length || 0,
      extras_selection_count: extrasSelectionWithPrice?.length || 0,
    });

    // Check if we accidentally use the original input instead of enriched data
    if (JSON.stringify(roomSelectionWithPrice) === JSON.stringify(room_selection)) {
      console.error(
        '[booking/create] WAARSCHUWING: Enriched room data is identiek aan input! Dit klopt niet.',
      );
    }

    if (
      extras_selection &&
      extrasSelectionWithPrice &&
      JSON.stringify(extrasSelectionWithPrice) === JSON.stringify(extras_selection)
    ) {
      console.error(
        '[booking/create] WAARSCHUWING: Enriched extras data is identiek aan input! Dit klopt niet.',
      );
    }

    // Verify that enriched data contains price information
    if (
      roomSelectionWithPrice.length > 0 &&
      !roomSelectionWithPrice[0].hasOwnProperty('unit_price_per_person')
    ) {
      console.error('[booking/create] ERROR: Room selection missing unit_price_per_person!');
      throw new Error('Room selection enrichment failed: missing unit_price_per_person');
    }

    if (extrasSelectionWithPrice && extrasSelectionWithPrice.length > 0) {
      const firstExtra = extrasSelectionWithPrice[0];
      if (
        !firstExtra.hasOwnProperty('unit_price') ||
        !firstExtra.hasOwnProperty('price_type') ||
        !firstExtra.hasOwnProperty('total_price')
      ) {
        console.error(
          '[booking/create] ERROR: Extras selection missing price information!',
          firstExtra,
        );
        throw new Error(
          'Extras selection enrichment failed: missing unit_price, price_type, or total_price',
        );
      }
    }

    const { data: bookingResult, error: rpcError } = await supabaseAdmin.rpc(
      'rpc_create_booking_with_pilgrims',
      {
        p_organisation_id: organisation_id,
        p_trip_id: trip_id,
        p_trip_reiscode: trip.reiscode || '',
        p_main_booker: transformedMainBooker,
        p_room_selection: roomSelectionWithPrice, // CRITICAL: Use enriched data with unit_price_per_person
        p_pilgrims_count: calculatedPilgrimsCount,
        p_payment_method: normalizedPaymentMethod,
        p_calculated_amounts: calculated_amounts,
        p_extras_selection: extrasSelectionWithPrice || null, // CRITICAL: Use enriched data with unit_price, price_type, total_price
        p_payment_provider: payment_provider || null,
        p_travelers: travelers || null, // NEW: Travelers object with person type counts (e.g., {"Volwassenen": 2, "Kinderen": 1})
        p_discount_code_id: discount_code_id || null, // Discount code ID (nullable)
        p_discount_amount: discount_amount || 0, // Discount amount (defaults to 0 if not provided)
      },
    );

    if (rpcError) {
      console.error('[booking/create] RPC error:', rpcError);
      console.error('[booking/create] RPC error details:', JSON.stringify(rpcError, null, 2));
      console.error('[booking/create] RPC error code:', rpcError.code);
      console.error('[booking/create] RPC error message:', rpcError.message);
      console.error('[booking/create] RPC error hint:', rpcError.hint);

      // Translate error messages to user-friendly Dutch
      let errorMessage = rpcError.message || 'Failed to create booking';
      if (
        errorMessage.includes('DISCOUNT_LIMIT_REACHED') ||
        errorMessage === 'DISCOUNT_LIMIT_REACHED'
      ) {
        errorMessage = 'Het limiet voor deze kortingscode is bereikt.';
      }

      console.error('[booking/create] RPC error details:', { details: rpcError.details, hint: rpcError.hint, code: rpcError.code })
      return NextResponse.json(
        { error: errorMessage },
        { status: 500 }
      )
    }

    if (!bookingResult || bookingResult.length === 0) {
      return NextResponse.json({ error: 'Booking creation returned no result' }, { status: 500 });
    }

    const booking = bookingResult[0];

    // ------------------------------------------------------------------
    // Trigger Alert voor Contante Betalingen
    // ------------------------------------------------------------------
    const isCash =
      payment_provider === 'cash' ||
      payment_provider === 'Contant betalen op kantoor' ||
      (typeof payment_provider === 'string' && payment_provider.toLowerCase().includes('contant'));

    if (isCash) {
      try {
        await supabaseAdmin.from('org_alerts').insert({
          organisatie_id: organisation_id,
          trip_id: trip_id,
          booking_id: booking.booking_id,
          category: 'financieel',
          urgency: 'middel',
          title: 'Contante boeking verificatie',
          message: `Nieuwe boeking #${booking.booking_number} geplaatst met 'Contant betalen'. Verifieer betaling.`,
          action_link: `/dashboard/organisator/boekingen/${booking.booking_id}`,
          is_resolved: false,
        });
      } catch (alertError) {
        // Log alleen als het misgaat, maar laat de boeking niet falen
        console.error('[booking/create] Failed to create alert for cash booking:', alertError);
      }
    }
    // ------------------------------------------------------------------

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
    return apiError(API_ERRORS.INTERNAL, 500, error, 'booking/create')
  }
}
