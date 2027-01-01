import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GuideIsLeadGuideError } from '@/lib/services/guide/guide-manage-service';
import { GuideConversionRefusedError } from '@/lib/services/guide/guide-to-companion-service';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type * as CompanionService from '@/lib/services/guide/guide-to-companion-service';

import { POST } from '@/app/api/guides/[id]/travel-companion/route';

const mocks = vi.hoisted(() => ({ access: vi.fn(), convert: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/guide/guide-org-access', () => ({ assertGuideOrgAccess: mocks.access }));
vi.mock('@/lib/services/guide/guide-to-companion-service', async (importActual) => ({
  ...(await importActual<typeof CompanionService>()),
  convertGuideToCompanion: mocks.convert,
}));

function post(body: unknown) {
  const request = new NextRequest('https://preview.test/api/guides/guide-1/travel-companion', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return POST(request, { params: Promise.resolve({ id: 'guide-1' }) });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.convert.mockResolvedValue('pilgrim-1');
});

describe('POST /api/guides/[id]/travel-companion', () => {
  it.each(['2-persoons', null])('converts the guide with room type %s', async (roomType) => {
    const response = await post({ room_type: roomType });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, pilgrim_id: 'pilgrim-1' });
    expect(mocks.convert).toHaveBeenCalledWith('guide-1', roomType);
  });

  it('never converts for another organization', async () => {
    mocks.access.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    expect((await post({ room_type: null })).status).toBe(403);
    expect(mocks.convert).not.toHaveBeenCalled();
  });

  it.each([{}, { room_type: '9-persoons' }])('refuses the body %j', async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(mocks.convert).not.toHaveBeenCalled();
  });

  it.each([
    [new GuideConversionRefusedError('pilgrim_exists'), 'PILGRIM_EXISTS', /bestaat al een pelgrim/],
    [new GuideConversionRefusedError('date_of_birth_missing'), 'DATE_OF_BIRTH_MISSING', /geboorte/],
    [new GuideIsLeadGuideError(['Umrah mei']), 'GUIDE_IS_LEAD_GUIDE', /Umrah mei/],
  ])('explains a refusal: %s', async (error, code, text) => {
    mocks.convert.mockRejectedValue(error);

    const response = await post({ room_type: null });

    expect(response.status).toBe(409);
    const body = (await response.json()) as { code: string; error: string };
    expect(body.code).toBe(code);
    expect(body.error).toMatch(text);
  });

  it('never shows a technical error', async () => {
    mocks.convert.mockRejectedValue(new Error('relation "x" does not exist'));

    const response = await post({ room_type: null });

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('relation');
  });
});
