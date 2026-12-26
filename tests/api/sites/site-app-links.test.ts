// @vitest-environment node
import { NextResponse } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { ORG_ID } from './site-fixtures';

// Card #831: a website of a company with its own app gets photo links on that app's API hostname.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const { withAppLinks } = await import('@/lib/services/sites/site-app-links');

const STORAGE = 'https://projectref.supabase.co';
const PHOTO = '/storage/v1/object/public/trips/a%20b.jpg?v=1';
const PAYLOAD = {
  cover: `${STORAGE}${PHOTO}`,
  html: `<img src="${STORAGE}${PHOTO}"> 'and' ${STORAGE}`,
  other: `https://other.example${PHOTO}`,
  none: null,
};

function companyWith(app: { status: string; api_host: string | null } | null) {
  mocks.db = createFakeDb({
    organizations: [{ id: ORG_ID, client_app_id: app ? 'demotravel' : null }],
    client_apps: app ? [{ id: 'demotravel', ...app }] : [],
  });
}

const linksOf = (response: NextResponse<unknown> = NextResponse.json(PAYLOAD, { status: 201 })) =>
  withAppLinks(response, ORG_ID);

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
  companyWith({ status: 'active', api_host: 'api.client.example' });
});

describe('withAppLinks', () => {
  it('moves our storage links to the API hostname of the app, and nothing else', async () => {
    const response = await linksOf();
    expect(response.status).toBe(201);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({
      cover: `https://api.client.example${PHOTO}`,
      html: `<img src="https://api.client.example${PHOTO}"> 'and' ${STORAGE}`,
      other: `https://other.example${PHOTO}`,
      none: null,
    });
  });

  it.each([
    ['no app', null],
    ['a draft app', { status: 'draft', api_host: 'api.client.example' }],
    ['no API hostname', { status: 'active', api_host: null }],
  ])('keeps the stored links with %s', async (_label, app) => {
    companyWith(app);
    expect(await (await linksOf()).json()).toEqual(PAYLOAD);
  });

  it('leaves an answer without links, or that is no JSON, as it is', async () => {
    const plain = NextResponse.json({ ok: true });
    expect(await linksOf(plain)).toBe(plain);
    const file = new NextResponse(`${STORAGE}${PHOTO}`, {
      headers: { 'content-type': 'image/jpeg' },
    });
    expect(await linksOf(file)).toBe(file);
  });
});
