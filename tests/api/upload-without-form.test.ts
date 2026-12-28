import { describe, expect, it, vi } from 'vitest';

import type { NextRequest } from 'next/server';

import { POST as uploadDraft } from '@/app/api/booking/upload-draft/route';
import { POST as uploadPhoto } from '@/app/api/booking/upload-photo/route';
import { POST as extraImage } from '@/app/api/upload/extra-image/route';
import { POST as guideDocument } from '@/app/api/upload/guide-document/route';
import { POST as guideDocumentOverwrite } from '@/app/api/upload/guide-document-overwrite/route';
import { POST as organizationHeader } from '@/app/api/upload/organization-header-image/route';
import { POST as organizationIcon } from '@/app/api/upload/organization-icon/route';
import { POST as organizationLogo } from '@/app/api/upload/organization-logo/route';
import { POST as pilgrimDocument } from '@/app/api/upload/pilgrim-document/route';
import { POST as pilgrimDocumentOverwrite } from '@/app/api/upload/pilgrim-document-overwrite/route';
import { POST as pilgrimPhoto } from '@/app/api/upload/pilgrim-photo/route';
import { POST as profilePhoto } from '@/app/api/upload/profile-photo/route';
import { POST as roomTypeImage } from '@/app/api/upload/room-type-image/route';
import { POST as tripHeader } from '@/app/api/upload/trip-header-image/route';

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: {} }));

function jsonRequest(): NextRequest {
  return new Request('https://app.test/api/upload', {
    method: 'POST',
    body: '{}',
    headers: { 'content-type': 'application/json' },
  }) as unknown as NextRequest;
}

describe('an upload that is not form data', () => {
  it.each([
    ['booking/upload-draft', uploadDraft],
    ['booking/upload-photo', uploadPhoto],
    ['upload/extra-image', extraImage],
    ['upload/guide-document', guideDocument],
    ['upload/guide-document-overwrite', guideDocumentOverwrite],
    ['upload/organization-header-image', organizationHeader],
    ['upload/organization-icon', organizationIcon],
    ['upload/organization-logo', organizationLogo],
    ['upload/pilgrim-document', pilgrimDocument],
    ['upload/pilgrim-document-overwrite', pilgrimDocumentOverwrite],
    ['upload/pilgrim-photo', pilgrimPhoto],
    ['upload/profile-photo', profilePhoto],
    ['upload/room-type-image', roomTypeImage],
    ['upload/trip-header-image', tripHeader],
  ])('is refused with 400 on %s', async (_route, post) => {
    const response = await post(jsonRequest());

    expect(response.status).toBe(400);
  });
});
