import { cache } from 'react';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';

// not-found.tsx receives no route params. The booking page records the active
// organization it resolved before calling notFound(); React's cache() shares
// that record with the not-found render of the same request, so an unknown trip
// slug is answered inside the organization's own branding (card #431).
const readNotFoundOrganizationRecord = cache((): { organizationId: string | null } => ({
  organizationId: null,
}));

export function rememberOrganizationForNotFound(organizationId: string): void {
  readNotFoundOrganizationRecord().organizationId = organizationId;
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

/** Organization branding for the 404 of this request; neutral Rihlaah when no active org was resolved. */
export async function resolveBookingNotFoundBranding(): Promise<BookingNotFoundBranding> {
  const { organizationId } = readNotFoundOrganizationRecord();
  if (!organizationId) {
    return NEUTRAL_NOT_FOUND;
  }
  try {
    return await loadBrandedNotFound(organizationId);
  } catch {
    return NEUTRAL_NOT_FOUND;
  }
}
