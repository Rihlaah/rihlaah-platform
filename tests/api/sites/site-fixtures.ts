import { createHash } from 'node:crypto';

import { NextRequest } from 'next/server';

// Card #756: fixed ids and keys for the site API tests. The keys follow the
// contract format (rsk_ + 43 base64url characters).

export const ORG_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222';
export const SITE_ID = '33333333-3333-4333-8333-333333333333';
export const KEY_ID = '44444444-4444-4444-8444-444444444444';

export const SITE_KEY = `rsk_${'A'.repeat(40)}abc`;
export const UNKNOWN_SITE_KEY = `rsk_${'B'.repeat(40)}xyz`;

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function siteTables(
  overrides: {
    key?: Record<string, unknown>;
    site?: Record<string, unknown>;
    organization?: Record<string, unknown>;
  } = {},
) {
  return {
    site_api_keys: [
      {
        id: KEY_ID,
        site_id: SITE_ID,
        organization_id: ORG_ID,
        key_hash: sha256Hex(SITE_KEY),
        revoked_at: null,
        last_used_at: null,
        ...overrides.key,
      },
    ],
    sites: [
      {
        id: SITE_ID,
        organization_id: ORG_ID,
        name: 'DemoTravel',
        integration_mode: 'api',
        base_urls: ['https://test.demotravel.nl'],
        status: 'active',
        ...overrides.site,
      },
    ],
    organizations: [
      { id: ORG_ID, status: 'active', default_locale: 'nl', ...overrides.organization },
    ],
  };
}

let ipCounter = 0;

export function uniqueIp(): string {
  ipCounter += 1;
  return `198.51.100.${ipCounter % 250}`;
}

export interface SiteRequestInit {
  method?: string;
  key?: string | null;
  body?: unknown;
  headers?: Record<string, string>;
}

export function siteRequest(path: string, init: SiteRequestInit = {}): NextRequest {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': uniqueIp(),
    ...init.headers,
  };
  const key = init.key === undefined ? SITE_KEY : init.key;
  if (key !== null) {
    headers.authorization = `Bearer ${key}`;
  }
  return new NextRequest(`https://app.rihlaah.test/api/sites/v1${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

export function segment<Params>(params: Params): { params: Promise<Params> } {
  return { params: Promise.resolve(params) };
}
