'use server';

import { createClient } from '@supabase/supabase-js';

import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding';

import type { EmailBranding } from '@/emails/EmailLayout';

// ============================================
// Supabase Admin Client
// ============================================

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

// ============================================
// Main Function: Get Organization Branding
// ============================================

export interface GetOrganizationBrandingResult {
  success: boolean;
  branding: EmailBranding;
  error?: string;
}

/**
 * Fetches branding data for an organization from the database.
 * Combines data from `organisaties` and `organization_booking_settings` tables.
 *
 * @param organizationId - The UUID of the organization
 * @returns EmailBranding object ready to use with EmailLayout component
 */
export async function getOrganizationBranding(
  organizationId: string,
): Promise<GetOrganizationBrandingResult> {
  try {
    console.log(`[branding] Fetching branding for organization: ${organizationId}`);

    // 1. Fetch organisation data
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', organizationId)
      .single();

    if (orgError || !organisation) {
      console.error('[branding] Error fetching organisation:', orgError);
      return {
        success: false,
        branding: DEFAULT_BRANDING,
        error: 'Organisatie niet gevonden',
      };
    }

    // 2. Fetch branding settings
    const { data: settings, error: settingsError } = await supabaseAdmin
      .from('organization_booking_settings')
      .select(
        `
        branding_logo_url,
        branding_header_background_color,
        branding_button_color
      `,
      )
      .eq('organisatie_id', organizationId)
      .single();

    if (settingsError) {
      // Settings might not exist yet - this is okay, use defaults
      console.warn('[branding] No settings found, using defaults:', settingsError.message);
    }

    // 3. Build branding object with fallbacks
    const branding: EmailBranding = {
      logoUrl: settings?.branding_logo_url || '',
      headerBackgroundColor: normalizeColor(
        settings?.branding_header_background_color,
        DEFAULT_BRANDING.headerBackgroundColor,
      ),
      buttonColor: normalizeColor(settings?.branding_button_color, DEFAULT_BRANDING.buttonColor),
      companyName: organisation.bedrijfsnaam || DEFAULT_BRANDING.companyName,
      companyEmail: organisation.email || DEFAULT_BRANDING.companyEmail,
      companyPhone: organisation.telefoon || '',
    };

    console.log('[branding] Successfully fetched branding:', {
      companyName: branding.companyName,
      hasLogo: !!branding.logoUrl,
      headerColor: branding.headerBackgroundColor,
      buttonColor: branding.buttonColor,
    });

    return {
      success: true,
      branding,
    };
  } catch (error: any) {
    console.error('[branding] Unexpected error:', error);
    return {
      success: false,
      branding: DEFAULT_BRANDING,
      error: error.message || 'Er is een fout opgetreden',
    };
  }
}

// Note: EmailBranding type should be imported directly from '@/emails/EmailLayout'
