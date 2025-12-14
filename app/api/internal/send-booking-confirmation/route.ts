import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendBookingConfirmation } from '@/lib/email';

// Initialize Supabase admin client (service role for internal API)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

export async function POST(request: NextRequest) {
  try {
    // Security check: Verify admin secret
    const adminSecret = request.headers.get('x-admin-secret');
    const expectedSecret = process.env.ADMIN_SECRET || 'internal-secret-key-change-in-production';

    if (!adminSecret || adminSecret !== expectedSecret) {
      return NextResponse.json(
        { error: 'Unauthorized: Invalid admin secret' },
        { status: 401 }
      );
    }

    // Parse request body
    const body = await request.json();
    const { bookingId, token, organisationId } = body;

    if (!bookingId || !token || !organisationId) {
      return NextResponse.json(
        { error: 'Missing required fields: bookingId, token, and organisationId are required' },
        { status: 400 }
      );
    }

    console.log(`[Internal API] Sending booking confirmation for booking ${bookingId}`);

    // Step 1: Fetch booking with related data
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(`
        id,
        booking_number,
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
      .eq('organisation_id', organisationId)
      .single();

    if (bookingError || !booking) {
      console.error('[Internal API] Error fetching booking:', bookingError);
      return NextResponse.json(
        { error: `Failed to fetch booking: ${bookingError?.message || 'Booking not found'}` },
        { status: 404 }
      );
    }

    // Step 2: Fetch organisation data
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', organisationId)
      .single();

    if (orgError || !organisation) {
      console.error('[Internal API] Error fetching organisation:', orgError);
      return NextResponse.json(
        { error: `Failed to fetch organisation: ${orgError?.message || 'Organisation not found'}` },
        { status: 404 }
      );
    }

    // Step 3: Get main booker email
    const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main');
    if (!mainBooker || !mainBooker.email) {
      console.error('[Internal API] Main booker email not found');
      return NextResponse.json(
        { error: 'Main booker email not found' },
        { status: 400 }
      );
    }

    // Step 4: Calculate outstanding amount
    const totalAmount = Number(booking.total_amount) || 0;
    const depositAmount = booking.deposit_amount ? Number(booking.deposit_amount) : undefined;
    
    // Calculate outstanding: if deposit was paid, show remaining; if full payment, show 0
    let outstandingAmount: number | undefined;
    if (booking.payment_status === 'deposit_paid' && depositAmount) {
      outstandingAmount = totalAmount - depositAmount;
    } else if (booking.payment_status === 'paid') {
      outstandingAmount = 0;
    }

    // Step 5: Format dates
    const formatDate = (date: string | Date | null | undefined): string => {
      if (!date) return 'Niet opgegeven';
      const d = new Date(date);
      return new Intl.DateTimeFormat('nl-NL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(d);
    };

    // Step 6: Construct portal link
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('/supabase', '') || 'https://rihlaah.com';
    const portalLink = `${siteUrl}/booking/complete-profile?token=${token}`;

    // Step 7: Send email
    const emailResult = await sendBookingConfirmation({
      to: mainBooker.email,
      bookingDetails: {
        customerName: mainBooker.first_name && mainBooker.last_name
          ? `${mainBooker.first_name} ${mainBooker.last_name}`
          : mainBooker.first_name || 'Geachte klant',
        bookingNumber: booking.booking_number,
        tripName: booking.trip?.reisnaam || 'Reis',
        startDate: formatDate(booking.trip?.startdatum),
        endDate: formatDate(booking.trip?.einddatum),
        pilgrimCount: booking.booking_pilgrims?.length || 0,
        totalAmount: totalAmount,
        depositAmount: depositAmount,
        outstandingAmount: outstandingAmount,
      },
      organisation: {
        name: organisation.bedrijfsnaam,
        email: organisation.email || 'info@rihlaah.com',
        phone: organisation.telefoon || undefined,
      },
      portalLink: portalLink,
    });

    if (!emailResult.success) {
      console.error('[Internal API] Failed to send email:', emailResult.error);
      return NextResponse.json(
        { error: 'Failed to send email', details: emailResult.error },
        { status: 500 }
      );
    }

    console.log(`[Internal API] Email sent successfully to ${mainBooker.email}`);

    return NextResponse.json(
      {
        success: true,
        message: 'Booking confirmation email sent successfully',
        email: mainBooker.email,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('[Internal API] Unexpected error:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error?.message || 'Unknown error',
      },
      { status: 500 }
    );
  }
}

