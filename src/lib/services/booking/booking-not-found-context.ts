import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';

async function findActiveOrganizationId(organizationSlug: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organizations')
    .select('id')
    .eq('slug', organizationSlug)
    .eq('status', 'active')
    .maybeSingle();
  return data?.id ?? null;
}

export interface BookingNotFoundBranding {
  organization: { company_name: string; website: string | null };
  branding: typeof DEFAULT_BRANDING;
}

const NEUTRAL_NOT_FOUND: BookingNotFoundBranding = {
  organization: DEFAULT_ORG_INFO,
  branding: DEFAULT_BRANDING,
};

async function loadBrandedNotFound(organizationId: string): Promise<BookingNotFoundBranding> {
  const supabase = getSupabaseAdmin();
  const [organizationResult, settingsResult] = await Promise.all([
    supabase.from('organizations').select('company_name').eq('id', organizationId).maybeSingle(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_background_color, branding_header_background_color, branding_logo_url, branding_button_color',
      )
      .eq('organization_id', organizationId)
      .maybeSingle(),
  ]);
  if (!organizationResult.data?.company_name) {
    return NEUTRAL_NOT_FOUND;
  }
  return {
    organization: { company_name: organizationResult.data.company_name, website: null },
    branding: { ...DEFAULT_BRANDING, ...dropNullValues(settingsResult.data) },
  };
}

function dropNullValues(settings: Record<string, string | null> | null): Record<string, string> {
  const entries = Object.entries(settings ?? {}).filter(([, value]) => Boolean(value));
  return Object.fromEntries(entries) as Record<string, string>;
}

/** Organization branding for the 404 of this request; neutral Rihlaah when no active org matches the slug. */
export async function resolveBookingNotFoundBranding(
  organizationSlug: string | null,
): Promise<BookingNotFoundBranding> {
  if (!organizationSlug) {
    return NEUTRAL_NOT_FOUND;
  }
  try {
    const organizationId = await findActiveOrganizationId(organizationSlug);
    return organizationId ? await loadBrandedNotFound(organizationId) : NEUTRAL_NOT_FOUND;
  } catch {
    return NEUTRAL_NOT_FOUND;
  }
}
