'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedPasswordResetEmail } from '@/lib/email';

interface ResetPasswordResult {
  success: boolean;
  message: string;
}

interface UpdateStatusResult {
  success: boolean;
  message: string;
}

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

export async function resetPilgrimPassword(pilgrimId: string): Promise<ResetPasswordResult> {
  try {
    console.log(`[resetPilgrimPassword] Starting password reset for pilgrim: ${pilgrimId}`);

    // 1. Fetch pilgrim data
    const { data: pilgrim, error: pilgrimError } = await supabaseAdmin
      .from('pilgrims')
      .select('id, voornaam, achternaam, email, organisatie_id, auth_user_id')
      .eq('id', pilgrimId)
      .single();

    if (pilgrimError || !pilgrim) {
      console.error('[resetPilgrimPassword] Error fetching pilgrim:', pilgrimError);
      return { success: false, message: 'Pelgrim niet gevonden.' };
    }

    // 2. Check if pilgrim has an email
    if (!pilgrim.email) {
      return { success: false, message: 'Deze pelgrim heeft geen e-mailadres.' };
    }

    // 3. Check if pilgrim has an auth_user_id (linked account)
    if (!pilgrim.auth_user_id) {
      return {
        success: false,
        message: 'Deze pelgrim heeft geen gekoppeld account. Wachtwoord resetten is niet mogelijk.',
      };
    }

    // 4. Verify the user exists in public.users table
    const { data: userRecord, error: userError } = await supabaseAdmin
      .from('users')
      .select('id, auth_user_id, email')
      .eq('auth_user_id', pilgrim.auth_user_id)
      .eq('organisatie_id', pilgrim.organisatie_id)
      .maybeSingle();

    if (userError) {
      console.error('[resetPilgrimPassword] Error fetching user record:', userError);
      return { success: false, message: 'Fout bij het ophalen van gebruikersgegevens.' };
    }

    if (!userRecord) {
      return { success: false, message: 'Geen gebruikersaccount gevonden voor deze pelgrim.' };
    }

    // 5. Generate recovery link via Supabase Admin
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    // Omdat Supabase een Hash Fragment (#) stuurt en geen PKCE code,
    // kan de server-side callback dit niet verwerken. We moeten direct naar de client-side pagina.
    const redirectTo = `${siteUrl}/reset-password`;

    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: pilgrim.email,
      options: {
        redirectTo: redirectTo,
      },
    });

    if (linkError || !linkData?.properties?.action_link) {
      console.error('[resetPilgrimPassword] Error generating recovery link:', linkError);
      return { success: false, message: 'Fout bij het genereren van de reset link.' };
    }

    const resetLink = linkData.properties.action_link;
    console.log(`[resetPilgrimPassword] Recovery link generated for ${pilgrim.email}`);

    // 6. Get organisation branding for email
    const { branding, error: brandingError } = await getOrganizationBranding(
      pilgrim.organisatie_id,
    );

    if (brandingError) {
      console.warn(
        `[resetPilgrimPassword] Could not load branding for org ${pilgrim.organisatie_id}: ${brandingError}`,
      );
      // Continue with default branding
    }

    // 7. Send branded password reset email
    const emailResult = await sendBrandedPasswordResetEmail({
      to: pilgrim.email,
      userName: pilgrim.voornaam || 'Pelgrim',
      resetLink: resetLink,
      branding,
      organisationId: pilgrim.organisatie_id, // Dashboard actie: organisatie context beschikbaar
    });

    if (!emailResult.success) {
      console.error('[resetPilgrimPassword] Error sending email:', emailResult.error);
      return { success: false, message: 'Fout bij het versturen van de e-mail.' };
    }

    console.log(`[resetPilgrimPassword] Password reset email sent to ${pilgrim.email}`);
    return {
      success: true,
      message: `Wachtwoord reset e-mail verstuurd naar ${pilgrim.email}`,
    };
  } catch (error: any) {
    console.error('[resetPilgrimPassword] Unexpected error:', error);
    return { success: false, message: error.message || 'Er is een onverwachte fout opgetreden.' };
  }
}

/**
 * Update the document verification status for a pilgrim
 * @param pilgrimId - The ID of the pilgrim
 * @param status - The new status ('Compleet' | 'Incompleet')
 */
export async function updatePilgrimDocumentStatus(
  pilgrimId: string,
  status: 'Compleet' | 'Incompleet',
): Promise<UpdateStatusResult> {
  try {
    console.log(
      `[updatePilgrimDocumentStatus] Updating status for pilgrim ${pilgrimId} to ${status}`,
    );

    // Validate status value
    if (status !== 'Compleet' && status !== 'Incompleet') {
      return { success: false, message: 'Ongeldige status waarde.' };
    }

    // Update the pilgrim record
    const { error: updateError } = await supabaseAdmin
      .from('pilgrims')
      .update({
        verificatiestatus_documenten: status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', pilgrimId);

    if (updateError) {
      console.error('[updatePilgrimDocumentStatus] Error updating pilgrim:', updateError);
      return { success: false, message: 'Fout bij het bijwerken van de status.' };
    }

    // Revalidate the pilgrim page to show updated data
    revalidatePath(`/dashboard/organisator/pelgrims/${pilgrimId}`);

    console.log(`[updatePilgrimDocumentStatus] Successfully updated status to ${status}`);
    return {
      success: true,
      message: `Status bijgewerkt naar ${status}`,
    };
  } catch (error: any) {
    console.error('[updatePilgrimDocumentStatus] Unexpected error:', error);
    return { success: false, message: error.message || 'Er is een onverwachte fout opgetreden.' };
  }
}
