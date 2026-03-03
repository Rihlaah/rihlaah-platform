import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { DEFAULT_BRANDING } from '@/lib/constants/branding';
import { sendBrandedActivationEmail } from '@/lib/email';

import type { NextRequest} from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { email, firstName } = await request.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Create admin client with service role key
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

    // Generate magic link for password reset
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('/supabase', '') ||
      'https://rihlaah.com';

    const redirectUrl = `${siteUrl}/reset-password`;

    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: email,
      options: {
        redirectTo: redirectUrl,
      },
    });

    if (linkError || !linkData?.properties?.action_link) {
      console.error('[send-organizer-activation] Error generating activation link:', linkError);
      return NextResponse.json(
        { error: `Failed to generate activation link: ${linkError?.message || 'Unknown error'}` },
        { status: 500 },
      );
    }

    // Send activation email with Rihlaah branding
    const emailResult = await sendBrandedActivationEmail({
      to: email,
      firstName: firstName || 'Beste gebruiker',
      tripName: undefined, // No trip name for organizers
      activationLink: linkData.properties.action_link,
      branding: DEFAULT_BRANDING,
      organisationId: null, // Rihlaah organisatoren hebben geen organisatie context
    });

    if (!emailResult.success) {
      console.error(
        '[send-organizer-activation] Failed to send activation email:',
        emailResult.error,
      );
      return NextResponse.json({ error: 'Failed to send activation email' }, { status: 500 });
    }

    console.log('[send-organizer-activation] Activation email sent successfully to:', email);

    return NextResponse.json({
      success: true,
      message: 'Activation email sent successfully',
    });
  } catch (error: any) {
    console.error('[send-organizer-activation] Exception:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
