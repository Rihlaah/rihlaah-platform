// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatePilgrimMessage } from '@/lib/i18n/pilgrim-messages';
import { translatorFor } from '@/lib/i18n/server/translator';

// Card #703: the upload routes answer in the language of the request. No
// language signal keeps the Dutch text of before the card (byte for byte);
// `Accept-Language` (browser) and `x-app-locale` (mobile app) pick another.

const requestHeaders = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(requestHeaders.value),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  assertOrgMembership: vi.fn(),
  assertOrganizerSession: vi.fn(),
  assertTripOwnership: vi.fn(),
}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({}) }));

const ROUTES = [
  ['pilgrim-document', {}, 'Geen bestand geüpload', 'No file uploaded', 'لم يتم رفع أي ملف'],
  [
    'pilgrim-photo',
    { file: true },
    'Pilgrim ID is vereist',
    'Pilgrim ID is required',
    'معرف المسافر مطلوب',
  ],
  [
    'organization-logo',
    { file: true },
    'Organization ID is vereist',
    'Organization ID is required',
    'معرف الشركة مطلوب',
  ],
  [
    'room-type-image',
    { file: true, organizationId: 'org-1' },
    'Kamertype naam is vereist',
    'Room type name is required',
    'اسم نوع الغرفة مطلوب',
  ],
  [
    'guide-document',
    { file: true },
    'Guide ID is vereist',
    'Guide ID is required',
    'معرف المرشد مطلوب',
  ],
  [
    'guide-document-overwrite',
    { file: true },
    'Document ID is vereist',
    'Document ID is required',
    'معرف المستند مطلوب',
  ],
  [
    'trip-header-image',
    { file: true },
    'Reis ID is vereist',
    'Trip ID is required',
    'معرف الرحلة مطلوب',
  ],
  [
    'extra-image',
    { file: true, organizationId: 'org-1' },
    'Extra naam is vereist',
    'Extra name is required',
    'اسم الخدمة الإضافية مطلوب',
  ],
  ['note-attachment', {}, 'Geen bestand ontvangen', 'No file received', 'لم يتم استلام أي ملف'],
] as const;

function requestFor(route: string, fields: Record<string, string | boolean>): NextRequest {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    formData.append(
      name,
      value === true ? new File(['bytes'], 'a.pdf', { type: 'application/pdf' }) : String(value),
    );
  }
  return new NextRequest(`https://app.rihlaah.test/api/upload/${route}`, {
    method: 'POST',
    body: formData,
  });
}

const routeModules = import.meta.glob('../../../src/app/api/upload/*/route.ts');

async function refusalOf(route: string, fields: Record<string, string | boolean>) {
  const loadRoute = routeModules[`../../../src/app/api/upload/${route}/route.ts`];
  const { POST } = (await loadRoute()) as { POST: (request: NextRequest) => Promise<Response> };
  const response = await POST(requestFor(route, fields));
  return { status: response.status, body: (await response.json()) as { error: string } };
}

beforeEach(() => {
  requestHeaders.value = {};
});

describe.each(ROUTES)('POST /api/upload/%s', (route, fields, dutch, english, arabic) => {
  it('answers the Dutch text without a language signal', async () => {
    expect(await refusalOf(route, fields)).toEqual({ status: 400, body: { error: dutch } });
  });

  it('answers English for Accept-Language: en', async () => {
    requestHeaders.value = { 'accept-language': 'en' };

    expect((await refusalOf(route, fields)).body.error).toBe(english);
  });

  it('answers Arabic for x-app-locale: ar', async () => {
    requestHeaders.value = { 'x-app-locale': 'ar' };

    expect((await refusalOf(route, fields)).body.error).toBe(arabic);
  });
});

describe('a rejected file', () => {
  it.each([
    [{}, 'Het bestand is leeg'],
    [{ 'accept-language': 'en' }, 'The file is empty'],
  ])('is refused in the request language (%j)', async (headers, expected) => {
    requestHeaders.value = headers;
    const { assertValidUploadFile, IMAGE_TYPES } =
      await import('@/lib/services/upload/file-upload-service');
    const config = {
      allowedTypes: IMAGE_TYPES,
      maxSizeBytes: 1024,
      typeErrorMessage: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan',
      sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
    };

    await expect(assertValidUploadFile(new File([], 'a.png'), config)).rejects.toThrow(expected);
  });

  it('keeps the type refusal of the config in Arabic for the mobile app', async () => {
    requestHeaders.value = { 'x-app-locale': 'ar' };
    const { assertValidUploadFile, IMAGE_TYPES } =
      await import('@/lib/services/upload/file-upload-service');
    const config = {
      allowedTypes: IMAGE_TYPES,
      maxSizeBytes: 1024,
      typeErrorMessage: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan',
      sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
    };
    const document = new File(['x'], 'a.pdf', { type: 'application/pdf' });

    const arabicType = (await translatorFor('ar', 'pilgrims.messages'))('photoTypeNotAllowed');
    await expect(assertValidUploadFile(document, config)).rejects.toThrow(arabicType);
  });
});

describe('the screen does not translate an answer twice', () => {
  it('shows a Dutch answer in English (an old response, or a caller without a language)', async () => {
    const translate = await translatorFor('en', 'pilgrims.messages');

    expect(translatePilgrimMessage('Geen bestand geüpload', translate)).toBe('No file uploaded');
  });

  it('leaves an answer that is already English or Arabic alone', async () => {
    const english = await translatorFor('en', 'pilgrims.messages');
    const arabic = await translatorFor('ar', 'pilgrims.messages');

    expect(translatePilgrimMessage('No file uploaded', english)).toBe('No file uploaded');
    expect(translatePilgrimMessage('لم يتم رفع أي ملف', arabic)).toBe('لم يتم رفع أي ملف');
  });

  it('shows a Dutch answer unchanged in the Dutch screen', async () => {
    const dutch = await translatorFor('nl', 'pilgrims.messages');

    expect(translatePilgrimMessage('Geen bestand geüpload', dutch)).toBe('Geen bestand geüpload');
  });
});
