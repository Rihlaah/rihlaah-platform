import { arePublicPagesOff } from '@/lib/services/sites/public-pages-rule';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  ORGANIZATION_FOOTER_COLUMNS,
  type OrganizationFooterRow,
  toOrganizationFooterDetails,
} from '@/lib/utils/organization-footer-details';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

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
  // False for the neutral Rihlaah page (unknown or inactive organization).
  isActiveOrganization: boolean;
  // The organization's checkout template key (card #558); null on the
  // neutral page, which never renders a custom template.
  checkoutTemplate: string | null;
  templateOrg: CustomTemplateOrgInfo;
}

const NEUTRAL_NOT_FOUND: BookingNotFoundBranding = {
  organization: DEFAULT_ORG_INFO,
  branding: DEFAULT_BRANDING,
  isActiveOrganization: false,
  checkoutTemplate: null,
  templateOrg: {
    companyName: DEFAULT_ORG_INFO.company_name,
    phone: null,
    email: null,
    website: null,
    logoUrl: null,
  },
};

interface OrganizationContactRow extends OrganizationFooterRow {
  company_name: string | null;
  email: string | null;
  phone: string | null;
}

interface NotFoundSettingsRow {
  branding_background_color: string | null;
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_button_color: string | null;
  checkout_template: string | null;
}

// Same mapping PublicBookingPage gives custom templates: organizations has no
// website column, so the website stays null.
function toTemplateOrg(
  organization: OrganizationContactRow & { company_name: string },
  settings: NotFoundSettingsRow | null,
): CustomTemplateOrgInfo {
  return {
    companyName: organization.company_name,
    phone: organization.phone ?? null,
    email: organization.email ?? null,
    website: null,
    logoUrl: settings?.branding_logo_url ?? null,
    ...toOrganizationFooterDetails(organization),
  };
}

async function loadBrandedNotFound(organizationId: string): Promise<BookingNotFoundBranding> {
  const supabase = getSupabaseAdmin();
  const [organizationResult, settingsResult] = await Promise.all([
    supabase
      .from('organizations')
      .select(`company_name, email, phone, ${ORGANIZATION_FOOTER_COLUMNS}`)
      .eq('id', organizationId)
      .maybeSingle<OrganizationContactRow>(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_background_color, branding_header_background_color, branding_logo_url, branding_button_color, checkout_template',
      )
      .eq('organization_id', organizationId)
      .maybeSingle<NotFoundSettingsRow>(),
  ]);
  const organization = organizationResult.data;
  if (!organization?.company_name) {
    return NEUTRAL_NOT_FOUND;
  }
  const settings = settingsResult.data;
  const { checkout_template: checkoutTemplate, ...brandingSettings } = settings ?? {};
  return {
    organization: { company_name: organization.company_name, website: null },
    branding: { ...DEFAULT_BRANDING, ...dropNullValues(brandingSettings) },
    isActiveOrganization: true,
    checkoutTemplate: checkoutTemplate ?? null,
    templateOrg: toTemplateOrg(
      { ...organization, company_name: organization.company_name },
      settings,
    ),
  };
}

function dropNullValues(settings: Record<string, string | null> | null): Record<string, string> {
  const entries = Object.entries(settings ?? {}).filter(([, value]) => Boolean(value));
  return Object.fromEntries(entries) as Record<string, string>;
}

// Card #756: the 404 of a gated page is the neutral page too, or it would show whose page it was.
async function brandedUnlessPublicPagesOff(
  organizationId: string,
): Promise<BookingNotFoundBranding> {
  return (await arePublicPagesOff(organizationId))
    ? NEUTRAL_NOT_FOUND
    : loadBrandedNotFound(organizationId);
}

/**
 * Organization branding for the 404 of this request; neutral Rihlaah when no active org matches the
 * slug, or when the organization has no public pages (its website runs on the site API).
 */
export async function resolveBookingNotFoundBranding(
  organizationSlug: string | null,
): Promise<BookingNotFoundBranding> {
  if (!organizationSlug) {
    return NEUTRAL_NOT_FOUND;
  }
  try {
    const organizationId = await findActiveOrganizationId(organizationSlug);
    return organizationId ? await brandedUnlessPublicPagesOff(organizationId) : NEUTRAL_NOT_FOUND;
  } catch {
    return NEUTRAL_NOT_FOUND;
  }
}
