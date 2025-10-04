import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string

const supabase = createClient(supabaseUrl, supabaseAnonKey)
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

export async function POST(request: NextRequest) {
  try {
    console.log('Profile photo upload API called')
    
    const formData = await request.formData()
    const file = formData.get('file') as File
    const guideId = formData.get('guideId') as string

    console.log('Form data received:', { 
      hasFile: !!file, 
      fileName: file?.name, 
      fileSize: file?.size,
      guideId 
    })

    if (!file) {
      console.error('No file provided')
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 })
    }

    if (!guideId) {
      console.error('No guide ID provided')
      return NextResponse.json({ error: 'Guide ID is vereist' }, { status: 400 })
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ 
        error: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan' 
      }, { status: 400 })
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024 // 5MB
    if (file.size > maxSize) {
      return NextResponse.json({ 
        error: 'Bestand is te groot. Maximum grootte is 5MB' 
      }, { status: 400 })
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop()
    const fileName = `${guideId}_${Date.now()}.${fileExt}`
    const filePath = `profile-photos/${fileName}`

    // Convert file to buffer
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Upload to Supabase Storage using admin client
    console.log('Attempting to upload to Supabase Storage:', { filePath, contentType: file.type })
    
    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from('guide-photos')
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false
      })

    console.log('Upload response:', { uploadData, uploadError })

    if (uploadError) {
      console.error('Upload error:', uploadError)
      return NextResponse.json({ 
        error: `Fout bij het uploaden van de foto: ${uploadError.message}` 
      }, { status: 500 })
    }

    // Get public URL
    const { data: urlData } = supabaseAdmin.storage
      .from('guide-photos')
      .getPublicUrl(filePath)

    const publicUrl = urlData.publicUrl

    // Update guide record with photo URL using admin client
    console.log('Updating guide record with photo URL:', { guideId, publicUrl })
    
    const { error: updateError } = await supabaseAdmin
      .from('guides')
      .update({ profielfoto_url: publicUrl })
      .eq('id', guideId)

    console.log('Database update response:', { updateError })

    if (updateError) {
      console.error('Update error:', updateError)
      // Try to clean up uploaded file
      await supabaseAdmin.storage
        .from('guide-photos')
        .remove([filePath])
      
      return NextResponse.json({ 
        error: `Fout bij het opslaan van de foto URL: ${updateError.message}` 
      }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      url: publicUrl,
      fileName: fileName
    })

  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json({ 
      error: 'Er is een fout opgetreden bij het uploaden' 
    }, { status: 500 })
  }
}
