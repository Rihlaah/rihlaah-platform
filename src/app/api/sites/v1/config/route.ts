import { loadSiteConfig } from '@/lib/services/sites/site-config';
import { siteJson } from '@/lib/services/sites/site-json';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteConfigResponseSchema } from '@/lib/validations/sites-v1-response.schema';

// Card #756: GET /api/sites/v1/config — the site, its organization's public
// profile, branding, analytics ids and payment readiness.
export const GET = withSiteAuth(async (_req, { site }) =>
  siteJson(siteConfigResponseSchema, await loadSiteConfig(site)),
);
