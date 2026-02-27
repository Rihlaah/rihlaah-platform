import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { getSupabaseAdmin } from '@/lib/database';

import type { NextRequest} from 'next/server';

const supabaseAdmin = getSupabaseAdmin();

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const { bookingId } = await params;

    if (!bookingId) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7);

    // Verify user with access token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Get user's organisation_id
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser || !dbUser.organisatie_id) {
      return NextResponse.json({ error: 'User organisation not found' }, { status: 403 });
    }

    // Verify booking belongs to user's organisation
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, organisation_id')
      .eq('id', bookingId)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // Get all invoices for this booking
    const { data: invoices, error: invoicesError } = await supabaseAdmin
      .from('invoices')
      .select('id, invoice_number, type, created_at')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false });

    if (invoicesError) {
      console.error('[invoices] Error fetching invoices:', invoicesError);
      return NextResponse.json(
        { error: 'Failed to fetch invoices', details: invoicesError.message },
        { status: 500 },
      );
    }

    return NextResponse.json({ invoices: invoices || [] });
  } catch (error: any) {
    console.error('[invoices] Exception:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message || 'Unknown error' },
      { status: 500 },
    );
  }
}
