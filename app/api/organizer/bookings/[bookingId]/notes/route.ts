import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { bookingNoteSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string;

const supabase = createClient(supabaseUrl, supabaseAnonKey);
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const { bookingId } = await params;
    const body = await req.json();
    const validation = validateBody(bookingNoteSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    if (!bookingId) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    // Get authenticated user
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = authHeader.replace('Bearer ', '');
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user's organisation
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('id, organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Verify booking belongs to user's organisation
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, organisation_id')
      .eq('id', bookingId)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError || !booking) {
      return NextResponse.json({ error: 'Booking not found or access denied' }, { status: 404 });
    }

    // Create note
    const { data: note, error: createError } = await supabaseAdmin
      .from('booking_notes')
      .insert({
        booking_id: bookingId,
        user_id: dbUser.id,
        note_text: validation.data.note_text,
        attachments: validation.data.attachments ?? [],
      })
      .select(
        `
        *,
        user:users!booking_notes_user_id_fkey(
          voornaam,
          achternaam
        )
      `,
      )
      .single();

    if (createError) {
      return apiError(API_ERRORS.INTERNAL, 500, createError, 'booking-notes-create');
    }

    const userData = Array.isArray(note.user) ? note.user[0] : note.user;
    const authorName = userData
      ? `${userData.voornaam || ''} ${userData.achternaam || ''}`.trim()
      : 'Onbekende gebruiker';

    return NextResponse.json({
      ...note,
      author_name: authorName,
      author_id: dbUser.id,
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'booking-notes-create');
  }
}
