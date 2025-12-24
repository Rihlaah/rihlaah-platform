import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendBrandedPasswordResetEmail } from '@/lib/email'
import { getOrganizationBranding } from '@/lib/actions/branding'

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
    
    // === DEBUG LOGGING ===
    console.log('[DEBUG] Forgot Password Route Hit')
    console.log('[DEBUG] Env Site URL:', process.env.NEXT_PUBLIC_SITE_URL)
    // ===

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

    // 3. Get organisation branding (if user has one)
    let branding

    if (publicUser?.organisatie_id) {
      const { branding: orgBranding, error: brandingError } = await getOrganizationBranding(publicUser.organisatie_id)
      
      if (brandingError) {
        console.warn(`[forgot-password] Could not load branding for org ${publicUser.organisatie_id}: ${brandingError}`)
      }
      // Always use the branding (even if error, it will be DEFAULT_BRANDING)
      branding = orgBranding
    } else {
      // No organisation - use default branding
      const { branding: defaultBranding } = await getOrganizationBranding('')
      branding = defaultBranding
    }

    // 4. Generate recovery link
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
    
    // FIX: Stuur gebruiker eerst naar de callback route om in te loggen (PKCE flow),
    // daarna pas doorsturen naar de update-password pagina.
    const redirectTo = `${siteUrl}/auth/callback?next=/auth/update-password`
    
    // === DEBUG LOGGING ===
    // De correcte redirect URL die we verwachten
    const expectedRedirect = `${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/auth/callback?next=/auth/update-password`
    console.log('[DEBUG] Constructing redirect URL:', expectedRedirect)
    console.log('[DEBUG] Actual redirectTo variable:', redirectTo)
    // ===

    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: normalizedEmail,
      options: {
        redirectTo: redirectTo,
      },
    })
    
    // === DEBUG LOGGING ===
    console.log('[DEBUG] Generated Link Action Link:', linkData?.properties?.action_link)
    console.log('[DEBUG] Generated Link Redirect To:', linkData?.properties?.redirect_to)
    if (linkData?.properties?.action_link) {
      // Parse de URL om te zien wat de daadwerkelijke redirect_to is
      try {
        const actionLinkUrl = new URL(linkData.properties.action_link)
        const redirectToParam = actionLinkUrl.searchParams.get('redirect_to')
        console.log('[DEBUG] Redirect To from action_link URL:', redirectToParam)
      } catch (e) {
        console.log('[DEBUG] Could not parse action_link URL:', e)
      }
    }
    // ===

    if (linkError || !linkData?.properties?.action_link) {
      console.error('[forgot-password] Error generating recovery link:', linkError)
      return NextResponse.json(
        { error: 'Er is een fout opgetreden. Probeer het later opnieuw.' },
        { status: 500 }
      )
    }

    const resetLink = linkData.properties.action_link
    console.log(`[forgot-password] Recovery link generated for: ${normalizedEmail}`)

    // 5. Determine user name for email
    let userName = 'Beste gebruiker'
    if (publicUser?.voornaam) {
      userName = publicUser.voornaam
    } else if (authUser.user_metadata?.first_name) {
      userName = authUser.user_metadata.first_name
    }

    // 6. Send branded password reset email
    const emailResult = await sendBrandedPasswordResetEmail({
      to: normalizedEmail,
      userName: userName,
      resetLink: resetLink,
      branding,
      organisationId: publicUser?.organisatie_id || null, // Publieke actie: organisatie kan null zijn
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

