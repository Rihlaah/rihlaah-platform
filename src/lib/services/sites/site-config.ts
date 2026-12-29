import 'server-only';

import { fetchOrgAnalyticsConfig } from '@/lib/analytics/fetch-org-analytics-config';
import {
  type OrgAnalyticsConfig,
  resolveMetaPixelId,
  resolveOrgAnalyticsMode,
} from '@/lib/analytics/org-analytics-mode';
import { findSiteCompleteProfileUrl } from '@/lib/repositories/sites/site-complete-profile-repository';
import {
  findOrganizationProfile,
  type SiteOrganizationProfileRow,
} from '@/lib/repositories/sites/site-organization-repository';
import { findOrganizationBookingSettings } from '@/lib/repositories/sites/site-trip-repository';
import {
  type OrgSettings,
  resolveBrandingValues,
} from '@/lib/services/booking/booking-page-config';
import { fetchOrgFavicon } from '@/lib/services/booking/fetch-org-favicon';
import {
  isOnlinePaymentAvailable,
  processorOf,
} from '@/lib/services/payment/online-payment-availability';
import { fetchProcessorMethodSettings } from '@/lib/services/payments/fetch-processor-method-settings';

import type { SiteContext } from './site-auth';
import type { ProcessorMethodSettings } from '@/lib/utils/payment-provider-enablement';
import type { siteConfigResponseSchema } from '@/lib/validations/sites-v1-response.schema';
import type { z } from 'zod';

// Card #756: GET /config. The site, its organization's public profile and
// branding, the validated analytics ids (they end up in inline scripts, so
// a malformed id is dropped exactly as the booking page drops it) and
// whether online payment works.

type SiteConfig = z.input<typeof siteConfigResponseSchema>;

function toAnalytics(config: OrgAnalyticsConfig) {
  const mode = resolveOrgAnalyticsMode(config);
  return {
    ga4_measurement_id: mode?.mode === 'gtag' ? mode.id : null,
    gtm_container_id: mode?.mode === 'gtm' ? mode.id : null,
    meta_pixel_id: resolveMetaPixelId(config),
  };
}

function toPayment(settings: ProcessorMethodSettings | null) {
  if (!settings) {
    return { processor: null, online_ready: false };
  }
  return { processor: processorOf(settings), online_ready: isOnlinePaymentAvailable(settings) };
}

const EMPTY_PROFILE: SiteOrganizationProfileRow = {
  company_name: null,
  slug: null,
  default_locale: null,
  email: null,
  phone: null,
  hajj_enabled: null,
};

function toOrganization(found: SiteOrganizationProfileRow | null) {
  const profile = found ?? EMPTY_PROFILE;
  return {
    name: profile.company_name ?? '',
    slug: profile.slug,
    default_locale: profile.default_locale,
    email: profile.email,
    phone: profile.phone,
    hajj_enabled: profile.hajj_enabled === true,
  };
}

function toBranding(orgSettings: OrgSettings | null, faviconUrl: string | null) {
  const branding = resolveBrandingValues(orgSettings);
  return {
    logo_url: branding.logoUrl,
    header_image_url: branding.headerImageUrl,
    favicon_url: faviconUrl,
    background_color: branding.backgroundColor,
    header_background_color: branding.headerBackgroundColor,
    secondary_color: branding.secondaryColor,
    text_color: branding.textColor,
    button_color: branding.buttonColor,
  };
}

export async function loadSiteConfig(site: SiteContext): Promise<SiteConfig> {
  const [profile, orgSettings, analytics, faviconUrl, processor, completeProfileUrl] =
    await Promise.all([
      findOrganizationProfile(site.organizationId),
      findOrganizationBookingSettings(site.organizationId),
      fetchOrgAnalyticsConfig(site.organizationId),
      fetchOrgFavicon(site.organizationId),
      fetchProcessorMethodSettings(site.organizationId),
      findSiteCompleteProfileUrl(site.organizationId),
    ]);
  return {
    site: { id: site.siteId, name: site.siteName, integration_mode: 'api' },
    organization: toOrganization(profile),
    branding: toBranding(orgSettings, faviconUrl),
    analytics: toAnalytics(analytics),
    payment: toPayment(processor),
    complete_profile: { url: completeProfileUrl },
  };
}
