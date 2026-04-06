import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { EmailBranding } from '@/emails/EmailLayout';

export interface GetOrganizationBrandingResult {
  success: boolean;
  branding: EmailBranding;
  error?: string;
}

interface OrganizationRecord {
  id: string;
  bedrijfsnaam: string;
  email: string;
  telefoon: string;
}

interface BrandingSettings {
  branding_logo_url: string | null;
  branding_header_background_color: string | null;
  branding_button_color: string | null;
}

async function fetchOrganizationRecord(organizationId: string): Promise<OrganizationRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organisaties')
    .select('id, bedrijfsnaam, email, telefoon')
    .eq('id', organizationId)
    .single();

  if (error || !data) {
    console.error('[branding] Error fetching organisation:', error);
    return null;
  }
  return data as OrganizationRecord;
}

async function fetchBrandingSettings(organizationId: string): Promise<BrandingSettings | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select('branding_logo_url, branding_header_background_color, branding_button_color')
    .eq('organisatie_id', organizationId)
    .single();

  if (error) {
    console.warn('[branding] No settings found, using defaults:', error.message);
    return null;
  }
  return data as BrandingSettings;
}

function mergeBrandingWithDefaults(
  organization: OrganizationRecord,
  settings: BrandingSettings | null,
): EmailBranding {
  return {
    logoUrl: settings?.branding_logo_url || '',
    headerBackgroundColor: normalizeColor(
      settings?.branding_header_background_color ?? null,
      DEFAULT_BRANDING.headerBackgroundColor,
    ),
    buttonColor: normalizeColor(
      settings?.branding_button_color ?? null,
      DEFAULT_BRANDING.buttonColor,
    ),
    companyName: organization.bedrijfsnaam || DEFAULT_BRANDING.companyName,
    companyEmail: organization.email || DEFAULT_BRANDING.companyEmail,
    companyPhone: organization.telefoon || '',
  };
}

export async function getOrganizationBranding(
  organizationId: string,
): Promise<GetOrganizationBrandingResult> {
  try {
    const organization = await fetchOrganizationRecord(organizationId);
    if (!organization) {
      return { success: false, branding: DEFAULT_BRANDING, error: 'Organisatie niet gevonden' };
    }

    const settings = await fetchBrandingSettings(organizationId);
    const branding = mergeBrandingWithDefaults(organization, settings);

    return { success: true, branding };
  } catch (error: unknown) {
    console.error('[branding] Unexpected error:', error);
    const message = error instanceof Error ? error.message : 'Er is een fout opgetreden';
    return { success: false, branding: DEFAULT_BRANDING, error: message };
  }
}
