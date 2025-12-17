import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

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
 * API Route: Save booking draft
 * Allows users to save their progress without completing the booking
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { token, pilgrims } = body

    // Validate input
    if (!token || typeof token !== 'string') {
      return NextResponse.json(
        { error: 'Token is required' },
        { status: 400 }
      )
    }

    if (!pilgrims || !Array.isArray(pilgrims) || pilgrims.length === 0) {
      return NextResponse.json(
        { error: 'Pilgrims data is required' },
        { status: 400 }
      )
    }

    // Call RPC function to save draft
    const { data, error } = await supabaseAdmin.rpc('rpc_save_booking_draft', {
      p_token: token,
      p_pilgrims_data: pilgrims,
    })

    if (error) {
      console.error('[save-draft] RPC error:', error)
      
      // Handle specific error messages
      if (error.message?.includes('TOKEN_NOT_FOUND') || error.message?.includes('TOKEN_EXPIRED')) {
        return NextResponse.json(
          { error: 'Ongeldige of verlopen link' },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: error.message || 'Er is een fout opgetreden bij het opslaan van de gegevens' },
        { status: 500 }
      )
    }

    if (!data || data.length === 0) {
      return NextResponse.json(
        { error: 'Geen data teruggekregen van de server' },
        { status: 500 }
      )
    }

    const result = data[0]

    return NextResponse.json({
      ok: true,
      booking_id: result.booking_id,
      pilgrims_updated: result.pilgrims_updated,
      message: 'Gegevens tijdelijk opgeslagen',
    })
  } catch (error: any) {
    console.error('[save-draft] Unexpected error:', error)
    return NextResponse.json(
      { error: error?.message || 'Er is een onverwachte fout opgetreden' },
      { status: 500 }
    )
  }
}

