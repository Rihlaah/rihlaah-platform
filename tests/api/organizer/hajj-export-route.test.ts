import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #683: the CSV export route. The file carries personal data, so it is never cached, and a
// season the caller may not see is a plain 404.

const mocks = vi.hoisted(() => ({ exportHajjRegistrations: vi.fn() }));

vi.mock('@/lib/services/hajj-export/hajj-export-service', async () => {
  class HajjExportTooLargeError extends Error {}
  return { ...mocks, HajjExportTooLargeError };
});

const { GET } = await import('@/app/api/organizer/hajj/registrations/export/route');
const { HajjExportTooLargeError } = await import('@/lib/services/hajj-export/hajj-export-service');

const HTTP_UNPROCESSABLE = 422;
const TOO_MANY = 6000;
const BOM_BYTES = [0xef, 0xbb, 0xbf];

function request(path: string): NextRequest {
  return new NextRequest(`https://platform.test${path}`, {
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/organizer/hajj/registrations/export', () => {
  it('returns the file with the attachment, content type and no-store headers', async () => {
    mocks.exportHajjRegistrations.mockResolvedValue({
      csv: '﻿"a"\r\n',
      filename: 'hadj-aanmeldingen-mei-2027-2026-12-10.csv',
    });

    const response = await GET(
      request('/api/organizer/hajj/registrations/export?season=mei&q=jan'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="hadj-aanmeldingen-mei-2027-2026-12-10.csv"',
    );
    expect(response.headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, BOM_BYTES.length)]).toEqual(BOM_BYTES);
    expect(mocks.exportHajjRegistrations).toHaveBeenCalledWith(
      expect.objectContaining({
        authHeader: 'Bearer token',
        organizationId: 'org-1',
        seasonSlug: 'mei',
        search: 'jan',
      }),
    );
  });

  it('passes no season and an empty search when the query has none', async () => {
    mocks.exportHajjRegistrations.mockResolvedValue({ csv: '', filename: 'x.csv' });

    await GET(request('/api/organizer/hajj/registrations/export'));

    expect(mocks.exportHajjRegistrations).toHaveBeenCalledWith(
      expect.objectContaining({ seasonSlug: null, search: '' }),
    );
  });

  it('passes the status filter on', async () => {
    mocks.exportHajjRegistrations.mockResolvedValue({ csv: 'a', filename: 'a.csv' });

    await GET(request('/api/organizer/hajj/registrations/export?status=cancelled'));

    expect(mocks.exportHajjRegistrations).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'cancelled' }),
    );
  });

  it('answers 401 without a session and 403 for a forbidden account', async () => {
    mocks.exportHajjRegistrations.mockRejectedValueOnce(new OrganizerAuthError('x'));
    expect((await GET(request('/api/organizer/hajj/registrations/export'))).status).toBe(401);

    mocks.exportHajjRegistrations.mockRejectedValueOnce(new OrganizerForbiddenError('x'));
    expect((await GET(request('/api/organizer/hajj/registrations/export'))).status).toBe(403);
  });

  it('answers 404 for a season of another organisation, uncached', async () => {
    mocks.exportHajjRegistrations.mockRejectedValue(new OrganizerNotFoundError('x'));

    const response = await GET(request('/api/organizer/hajj/registrations/export?season=foreign'));

    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('answers a Dutch error instead of a partial file above the ceiling', async () => {
    mocks.exportHajjRegistrations.mockRejectedValue(new HajjExportTooLargeError(TOO_MANY));

    const response = await GET(request('/api/organizer/hajj/registrations/export'));

    expect(response.status).toBe(HTTP_UNPROCESSABLE);
    expect((await response.json()).error).toContain('Verfijn de zoekopdracht');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('does not leak the message of an unexpected failure', async () => {
    mocks.exportHajjRegistrations.mockRejectedValue(new Error('secret db detail'));

    const response = await GET(request('/api/organizer/hajj/registrations/export'));

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('secret db detail');
  });
});
