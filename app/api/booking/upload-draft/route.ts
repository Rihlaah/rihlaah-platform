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
 * API Route: Upload draft document for booking pilgrim
 * Uploads passport documents to drafts/ folder during draft phase
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const token = formData.get('token') as string
    const bookingPilgrimId = formData.get('booking_pilgrim_id') as string
    const file = formData.get('file') as File

    // Validate input
    if (!token || typeof token !== 'string') {
      return NextResponse.json(
        { error: 'Token is required' },
        { status: 400 }
      )
    }

    if (!bookingPilgrimId || typeof bookingPilgrimId !== 'string') {
      return NextResponse.json(
        { error: 'Booking pilgrim ID is required' },
        { status: 400 }
      )
    }

    if (!file) {
      return NextResponse.json(
        { error: 'Geen bestand geüpload' },
        { status: 400 }
      )
    }

    // Validate token
    const { data: tokenData, error: tokenError } = await supabaseAdmin
      .from('booking_completion_tokens')
      .select('booking_id, expires_at, used_at')
      .eq('token', token)
      .single()

    if (tokenError || !tokenData) {
      return NextResponse.json(
        { error: 'Ongeldige of verlopen link' },
        { status: 400 }
      )
    }

    if (tokenData.expires_at && new Date(tokenData.expires_at) < new Date()) {
      return NextResponse.json(
        { error: 'Link is verlopen' },
        { status: 400 }
      )
    }

    // Verify booking_pilgrim belongs to this booking
    const { data: bookingPilgrim, error: pilgrimError } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('id, booking_id')
      .eq('id', bookingPilgrimId)
      .eq('booking_id', tokenData.booking_id)
      .single()

    if (pilgrimError || !bookingPilgrim) {
      return NextResponse.json(
        { error: 'Booking pilgrim niet gevonden' },
        { status: 404 }
      )
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ]

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: 'Alleen PDF en afbeeldingen zijn toegestaan' },
        { status: 400 }
      )
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024 // 10MB
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: 'Bestand is te groot. Maximum grootte is 10MB' },
        { status: 400 }
      )
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop()
    const timestamp = Date.now()
    const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const fileName = `${timestamp}_${sanitizedFileName}`
    const filePath = `drafts/${bookingPilgrimId}/${fileName}`

    // Convert file to buffer
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Upload to Supabase Storage using admin client
    console.log('[upload-draft] Uploading to:', filePath)
    
    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from('pilgrim-documents')
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false, // Don't overwrite existing files
      })

    if (uploadError) {
      console.error('[upload-draft] Upload error:', uploadError)
      return NextResponse.json(
        { error: `Fout bij het uploaden van het document: ${uploadError.message}` },
        { status: 500 }
      )
    }

    // Get public URL
    const { data: urlData } = supabaseAdmin.storage
      .from('pilgrim-documents')
      .getPublicUrl(filePath)

    const publicUrl = urlData.publicUrl

    // Update booking_pilgrim with document URL
    const { error: updateError } = await supabaseAdmin
      .from('booking_pilgrims')
      .update({
        paspoort_document_url: publicUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', bookingPilgrimId)

    if (updateError) {
      console.error('[upload-draft] Error updating booking_pilgrim:', updateError)
      // Try to clean up uploaded file
      await supabaseAdmin.storage
        .from('pilgrim-documents')
        .remove([filePath])
      
      return NextResponse.json(
        { error: `Fout bij het opslaan van de document URL: ${updateError.message}` },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      fileName: file.name,
      filePath: filePath,
    })
  } catch (error: any) {
    console.error('[upload-draft] Unexpected error:', error)
    return NextResponse.json(
      { error: error?.message || 'Er is een onverwachte fout opgetreden' },
      { status: 500 }
    )
  }
}

