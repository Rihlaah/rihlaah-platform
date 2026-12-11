import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Load-gate PR 8 (P3.1): the branding, tracking, template and favicon columns
// every public booking page needs, read in one select and kept per instance
// for at most 60 seconds. Only these page settings may be cached here: prices,
// capacity, deposit and payment settings are always read fresh.
//
// Not unstable_cache / 'use cache': those serve a stale value after the limit
// and refresh in the background, and the admin app that saves the template and
// favicon cannot clear a platform cache tag.

export interface OrgPageSettings {
  checkoutTemplate: string | null;
  faviconUrl: string | null;
  gaMeasurementId: string | null;
  gtmContainerId: string | null;
  metaPixelId: string | null;
}

interface OrgPageSettingsRow {
  checkout_template?: string | null;
  favicon_url?: string | null;
  ga_measurement_id?: string | null;
  gtm_container_id?: string | null;
  meta_pixel_id?: string | null;
}

interface CacheEntry {
  expiresAt: number;
  settings: Promise<OrgPageSettings | null>;
}

export const ORG_PAGE_SETTINGS_TTL_MS = 60_000;
export const ORG_PAGE_SETTINGS_MAX_ENTRIES = 500;

const PAGE_SETTINGS_COLUMNS =
  'checkout_template, favicon_url, ga_measurement_id, gtm_container_id, meta_pixel_id';

const NO_PAGE_SETTINGS: OrgPageSettings = Object.freeze({
  checkoutTemplate: null,
  faviconUrl: null,
  gaMeasurementId: null,
  gtmContainerId: null,
  metaPixelId: null,
});

const cache = new Map<string, CacheEntry>();

function toPageSettings(row: OrgPageSettingsRow): OrgPageSettings {
  return Object.freeze({
    checkoutTemplate: row.checkout_template ?? null,
    faviconUrl: row.favicon_url ?? null,
    gaMeasurementId: row.ga_measurement_id ?? null,
    gtmContainerId: row.gtm_container_id ?? null,
    metaPixelId: row.meta_pixel_id ?? null,
  });
}

// null means the read failed; an organization without a settings row gets
// all-null settings, which is a valid answer and may be cached.
async function readOrgPageSettings(organizationId: string): Promise<OrgPageSettings | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select(PAGE_SETTINGS_COLUMNS)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) {
    return null;
  }
  return data ? toPageSettings(data as OrgPageSettingsRow) : NO_PAGE_SETTINGS;
}

function forgetEntry(organizationId: string, entry: CacheEntry): void {
  if (cache.get(organizationId) === entry) {
    cache.delete(organizationId);
  }
}

function removeExpiredEntries(now: number): void {
  for (const [organizationId, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(organizationId);
    }
  }
}

// Map iteration follows insertion order, so the first key is the oldest entry.
function makeRoomForEntry(now: number): void {
  if (cache.size < ORG_PAGE_SETTINGS_MAX_ENTRIES) {
    return;
  }
  removeExpiredEntries(now);
  while (cache.size >= ORG_PAGE_SETTINGS_MAX_ENTRIES) {
    cache.delete(cache.keys().next().value as string);
  }
}

// A failed read is never kept: the entry is dropped as soon as it settles
// with an error, so the next call reads again.
function startRead(organizationId: string, now: number): CacheEntry {
  const settings = readOrgPageSettings(organizationId);
  const entry: CacheEntry = { expiresAt: now + ORG_PAGE_SETTINGS_TTL_MS, settings };
  settings.then(
    (result) => (result === null ? forgetEntry(organizationId, entry) : undefined),
    () => forgetEntry(organizationId, entry),
  );
  return entry;
}

function findFreshEntry(organizationId: string, now: number): CacheEntry | undefined {
  const entry = cache.get(organizationId);
  if (entry && entry.expiresAt > now) {
    return entry;
  }
  cache.delete(organizationId);
  return undefined;
}

// Concurrent callers for the same organization share one in-flight read.
// The 60 s limit is hard: once it has passed, the caller waits for a new read.
export function fetchOrgPageSettings(organizationId: string): Promise<OrgPageSettings | null> {
  const now = Date.now();
  const fresh = findFreshEntry(organizationId, now);
  if (fresh) {
    return fresh.settings;
  }
  makeRoomForEntry(now);
  const entry = startRead(organizationId, now);
  cache.set(organizationId, entry);
  return entry.settings;
}

export function clearOrgPageSettingsCache(): void {
  cache.clear();
}
