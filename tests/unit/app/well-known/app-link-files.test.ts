import { NextRequest } from 'next/server';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveAndroidFingerprints } from '@/lib/app-links/app-link-associations';

import { GET as getAppleAssociation } from '@/app/.well-known/apple-app-site-association/route';
import { GET as getAssetLinks } from '@/app/.well-known/assetlinks.json/route';

// Card #618: the files Apple and Google fetch to let /activeren open the app.

const FINGERPRINT_PATTERN = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const STAGING_FINGERPRINT = Array.from({ length: 32 }, () => 'AB').join(':');

function requestOn(host: string, path: string): NextRequest {
  return new NextRequest(`https://${host}${path}`, { headers: { host } });
}

async function readJson(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('application/json');
  expect(response.headers.get('location')).toBeNull();
  return response.json();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('/.well-known/apple-app-site-association', () => {
  it.each([
    ['app.rihlaah.com', '2VNK3JBK25.com.rihlaah.app'],
    ['staging.app.rihlaah.com', '2VNK3JBK25.com.rihlaah.app.staging'],
    ['test.app.rihlaah.com', '2VNK3JBK25.com.rihlaah.app'],
  ])('answers %s with the applinks for %s, including /activeren', async (host, appId) => {
    const body = await readJson(
      getAppleAssociation(requestOn(host, '/.well-known/apple-app-site-association')),
    );

    expect(body.applinks.apps).toEqual([]);
    expect(body.applinks.details).toHaveLength(1);
    const [detail] = body.applinks.details;
    expect(detail.appIDs).toEqual([appId]);
    expect(detail.appID).toBe(appId);
    expect(detail.components).toContainEqual({ '/': '/activeren' });
    expect(detail.paths).toContain('/activeren');
  });
});

describe('/.well-known/assetlinks.json', () => {
  it.each([
    ['app.rihlaah.com', 'com.rihlaah.app'],
    ['staging.app.rihlaah.com', 'com.rihlaah.app.staging'],
    ['test.app.rihlaah.com', 'com.rihlaah.app.dev'],
  ])('answers %s with one handle_all_urls statement for %s', async (host, packageName) => {
    const body = await readJson(getAssetLinks(requestOn(host, '/.well-known/assetlinks.json')));

    expect(body).toHaveLength(1);
    expect(body[0].relation).toEqual(['delegate_permission/common.handle_all_urls']);
    expect(body[0].target.namespace).toBe('android_app');
    expect(body[0].target.package_name).toBe(packageName);
    for (const fingerprint of body[0].target.sha256_cert_fingerprints) {
      expect(fingerprint).toMatch(FINGERPRINT_PATTERN);
    }
  });

  it('adds the fingerprints of ANDROID_APP_LINK_SHA256_FINGERPRINTS', async () => {
    vi.stubEnv('ANDROID_APP_LINK_SHA256_FINGERPRINTS', ` ${STAGING_FINGERPRINT.toLowerCase()} `);

    const body = await readJson(
      getAssetLinks(requestOn('staging.app.rihlaah.com', '/.well-known/assetlinks.json')),
    );

    expect(body[0].target.sha256_cert_fingerprints).toEqual([STAGING_FINGERPRINT]);
  });
});

describe('resolveAndroidFingerprints', () => {
  it('drops malformed values and duplicates', () => {
    expect(
      resolveAndroidFingerprints('staging', `nope,${STAGING_FINGERPRINT},${STAGING_FINGERPRINT}`),
    ).toEqual([STAGING_FINGERPRINT]);
  });

  it('keeps the production upload key by default', () => {
    expect(resolveAndroidFingerprints('production', undefined)).toHaveLength(1);
  });
});
