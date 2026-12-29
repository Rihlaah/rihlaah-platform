import 'server-only';

import {
  findSiteApiKeyByHash,
  findSiteOfOrganization,
  findSiteOrganization,
  type SiteApiKeyRow,
  type SiteOrganizationRow,
  type SiteRow,
  touchSiteApiKey,
} from '@/lib/repositories/sites/site-api-key-repository';

import { hashSiteKey, readSiteKey } from './site-key';

// Card #756 (CONTRACT §3): a key is valid when its row is found by hash and
// not revoked; the site must then be active and in `api` mode, and the
// organisation active. The organisation comes from the key row, never from
// the request.

export interface SiteContext {
  siteId: string;
  organizationId: string;
  siteName: string;
  /** The site's own origins (sites.base_urls), e.g. https://test.demotravel.nl. */
  baseUrls: string[];
}

export type SiteAuthOutcome =
  | {
      kind: 'ok';
      site: SiteContext;
      keyId: string;
      lastUsedAt: string | null;
      organizationDefaultLocale: string | null;
    }
  | { kind: 'invalid' }
  | { kind: 'disabled' }
  | { kind: 'error' };

const INVALID: SiteAuthOutcome = { kind: 'invalid' };
const DISABLED: SiteAuthOutcome = { kind: 'disabled' };
const ERROR: SiteAuthOutcome = { kind: 'error' };

const ACTIVE = 'active';
const API_MODE = 'api';

function isSiteApiEnabled(site: SiteRow, organization: SiteOrganizationRow): boolean {
  return (
    site.status === ACTIVE && site.integration_mode === API_MODE && organization.status === ACTIVE
  );
}

function toContext(site: SiteRow): SiteContext {
  return {
    siteId: site.id,
    organizationId: site.organization_id,
    siteName: site.name,
    baseUrls: Array.isArray(site.base_urls) ? site.base_urls : [],
  };
}

async function decideForKey(key: SiteApiKeyRow): Promise<SiteAuthOutcome> {
  const [site, organization] = await Promise.all([
    findSiteOfOrganization({ siteId: key.site_id, organizationId: key.organization_id }),
    findSiteOrganization(key.organization_id),
  ]);
  if (site.status === 'error' || organization.status === 'error') {
    return ERROR;
  }
  if (site.status === 'missing' || organization.status === 'missing') {
    return INVALID;
  }
  if (!isSiteApiEnabled(site.row, organization.row)) {
    return DISABLED;
  }
  return {
    kind: 'ok',
    site: toContext(site.row),
    keyId: key.id,
    lastUsedAt: key.last_used_at,
    organizationDefaultLocale: organization.row.default_locale,
  };
}

/** Decides an Authorization header. The plaintext key never leaves this function. */
export async function authenticateSiteKey(authorization: string | null): Promise<SiteAuthOutcome> {
  const siteKey = readSiteKey(authorization);
  if (!siteKey) {
    return INVALID;
  }
  const key = await findSiteApiKeyByHash(hashSiteKey(siteKey));
  if (key.status === 'error') {
    return ERROR;
  }
  if (key.status === 'missing' || key.row.revoked_at !== null) {
    return INVALID;
  }
  return decideForKey(key.row);
}

const LAST_USED_THROTTLE_MINUTES = 5;
const MS_PER_MINUTE = 60_000;
const LAST_USED_THROTTLE_MS = LAST_USED_THROTTLE_MINUTES * MS_PER_MINUTE;

export function isLastUsedStale(lastUsedAt: string | null, now: Date): boolean {
  if (!lastUsedAt) {
    return true;
  }
  const lastUsed = Date.parse(lastUsedAt);
  return Number.isNaN(lastUsed) || now.getTime() - lastUsed >= LAST_USED_THROTTLE_MS;
}

/** Writes last_used_at at most once per 5 minutes per key; never throws. */
export async function recordSiteKeyUse(
  outcome: { keyId: string; lastUsedAt: string | null },
  now: Date = new Date(),
): Promise<void> {
  if (!isLastUsedStale(outcome.lastUsedAt, now)) {
    return;
  }
  await touchSiteApiKey({
    keyId: outcome.keyId,
    now,
    staleBefore: new Date(now.getTime() - LAST_USED_THROTTLE_MS),
  });
}
