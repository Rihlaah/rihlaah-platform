import 'server-only';

import { findHajjOrganizationSettings } from '@/lib/repositories/hajj-season-repository';
import { buildPublicHajjSeasonView } from '@/lib/services/hajj/build-public-season-view';
import { loadPublicPackagesOverview } from '@/lib/services/hajj-overview/public-overview';
import { loadPublishedHajjSeasonOfOrganization } from '@/lib/services/hajj-registration/public-season-gate';

import { siteSeasonLanguage } from './site-hajj-language';
import { toSiteHajjSeasonView } from './site-hajj-view-mappers';

import type { SiteHajjPage } from './site-hajj-page';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { siteHajjSeasonResponseSchema } from '@/lib/validations/sites-v1-hajj-response.schema';
import type { z } from 'zod';

// Card #756: GET /hajj/seasons/{slug}. The view the public season page renders, for a published
// season of the key's organization only (no staff preview of a draft here).

type SiteHajjSeasonView = z.input<typeof siteHajjSeasonResponseSchema>;

export async function loadSiteHajjSeasonView(input: {
  organizationId: string;
  seasonSlug: string;
  locale: EnabledLocale;
  page: SiteHajjPage;
}): Promise<SiteHajjSeasonView | null> {
  const gate = await loadPublishedHajjSeasonOfOrganization(input.organizationId, input.seasonSlug);
  if (!gate) {
    return null;
  }
  const [settings, language, packages] = await Promise.all([
    findHajjOrganizationSettings(gate.organization.id),
    siteSeasonLanguage(input.locale),
    loadPublicPackagesOverview(gate.season),
  ]);
  const view = buildPublicHajjSeasonView({
    organization: gate.organization,
    settings,
    season: gate.season,
    basePath: input.page.basePath,
    isPreview: false,
    language,
    packages,
  });
  return toSiteHajjSeasonView(view, input.page.seasonUrl);
}
