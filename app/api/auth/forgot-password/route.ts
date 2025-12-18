import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendPasswordResetEmail } from '@/lib/email'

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

export async function POST(request: Request) {
  try {
    const { email } = await request.json()

    if (!email) {
      return NextResponse.json(
        { error: 'E-mailadres is verplicht' },
        { status: 400 }
      )
    }

    const normalizedEmail = email.trim().toLowerCase()
    console.log(`[forgot-password] Processing request for: ${normalizedEmail}`)

    // 1. Check if user exists in auth.users
    const { data: authUsers, error: authError } = await supabaseAdmin.auth.admin.listUsers()
    
    if (authError) {
      console.error('[forgot-password] Error listing users:', authError)
      // Don't reveal that we couldn't find users - security best practice
      return NextResponse.json({ success: true })
    }

    const authUser = authUsers.users.find(u => u.email?.toLowerCase() === normalizedEmail)
    
    if (!authUser) {
      console.log(`[forgot-password] No auth user found for: ${normalizedEmail}`)
      // Don't reveal that user doesn't exist - security best practice
      return NextResponse.json({ success: true })
    }

    // 2. Find the user's organisation from public.users table
    const { data: publicUser, error: publicUserError } = await supabaseAdmin
      .from('users')
      .select('id, organisatie_id, voornaam, achternaam')
      .eq('auth_user_id', authUser.id)
      .maybeSingle()

    if (publicUserError) {
      console.error('[forgot-password] Error fetching public user:', publicUserError)
    }

    // 3. Get organisation details (if user has one)
    let organisation = {
      name: 'Rihlaah',
      email: 'info@rihlaah.com',
      phone: undefined as string | undefined,
    }

    if (publicUser?.organisatie_id) {
      const { data: org, error: orgError } = await supabaseAdmin
        .from('organisaties')
        .select('bedrijfsnaam, email, telefoon')
        .eq('id', publicUser.organisatie_id)
        .single()

      if (!orgError && org) {
        organisation = {
          name: org.bedrijfsnaam,
          email: org.email,
          phone: org.telefoon,
        }
      }
    }

    // 4. Generate recovery link
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
    const redirectTo = `${siteUrl}/auth/update-password`

    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: normalizedEmail,
      options: {
        redirectTo: redirectTo,
      },
    })

    if (linkError || !linkData?.properties?.action_link) {
      console.error('[forgot-password] Error generating recovery link:', linkError)
      return NextResponse.json(
        { error: 'Er is een fout opgetreden. Probeer het later opnieuw.' },
        { status: 500 }
      )
    }

    const resetLink = linkData.properties.action_link
    console.log(`[forgot-password] Recovery link generated for: ${normalizedEmail}`)

    // 5. Determine first name for email
    let firstName = 'Gebruiker'
    if (publicUser?.voornaam) {
      firstName = publicUser.voornaam
    } else if (authUser.user_metadata?.first_name) {
      firstName = authUser.user_metadata.first_name
    }

    // 6. Send custom password reset email
    const emailResult = await sendPasswordResetEmail({
      to: normalizedEmail,
      firstName: firstName,
      resetLink: resetLink,
      organisation: organisation,
    })

    if (!emailResult.success) {
      console.error('[forgot-password] Error sending email:', emailResult.error)
      return NextResponse.json(
        { error: 'Er is een fout opgetreden bij het versturen van de e-mail.' },
        { status: 500 }
      )
    }

    console.log(`[forgot-password] Password reset email sent to: ${normalizedEmail}`)
    return NextResponse.json({ success: true })

  } catch (error: any) {
    console.error('[forgot-password] Unexpected error:', error)
    return NextResponse.json(
      { error: 'Er is een onverwachte fout opgetreden.' },
      { status: 500 }
    )
  }
}

