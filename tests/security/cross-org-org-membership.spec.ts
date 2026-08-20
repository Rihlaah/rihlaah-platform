import { expect, test } from '@playwright/test';

import {
  callRoute,
  cookieHeader,
  DENIED_STATUSES,
  loginAs,
  ORG_A,
  ORG_B_ORGANIZER,
} from './helpers/cross-org';

import type { FormFile, GuardedRoute } from './helpers/cross-org';

interface UploadFixture {
  method: 'post';
  path: string;
  fields: Record<string, string>;
  file: FormFile;
}

const PDF_FILE: FormFile = {
  name: 'x.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 test'),
};
const PNG_FILE: FormFile = {
  name: 'x.png',
  mimeType: 'image/png',
  buffer: Buffer.from('fake-png-bytes'),
};

const ROUTES: GuardedRoute[] = [
  { method: 'patch', path: `/api/pilgrims/${ORG_A.pilgrimId}`, body: { first_name: 'x' } },
  { method: 'delete', path: `/api/pilgrims/${ORG_A.pilgrimId}` },
  {
    method: 'patch',
    path: `/api/pilgrims/notes/${ORG_A.pilgrimNoteId}`,
    body: { note_text: 'x' },
  },
  { method: 'delete', path: `/api/pilgrims/notes/${ORG_A.pilgrimNoteId}` },
  { method: 'delete', path: `/api/guides/${ORG_A.guideId}` },
  { method: 'delete', path: `/api/guides/documents/${ORG_A.guideDocumentId}` },
  { method: 'delete', path: `/api/pilgrims/documents/${ORG_A.pilgrimDocumentId}` },
  { method: 'get', path: `/api/organisaties/${ORG_A.organizationId}` },
  { method: 'delete', path: `/api/organisatoren/${ORG_A.organizerUserId}` },
  { method: 'get', path: `/api/users/${ORG_A.organizerUserId}/group-guide` },
  { method: 'get', path: `/api/users/${ORG_A.organizerUserId}/guide-trips` },
  { method: 'patch', path: `/api/users/${ORG_A.organizerUserId}`, body: { first_name: 'x' } },
  { method: 'delete', path: `/api/users/${ORG_A.organizerUserId}` },
];

const UPLOAD_FIXTURES: UploadFixture[] = [
  {
    method: 'post',
    path: '/api/upload/guide-document',
    fields: { guideId: ORG_A.guideId, documentName: 'x' },
    file: PDF_FILE,
  },
  {
    method: 'post',
    path: '/api/upload/pilgrim-document',
    fields: { pilgrimId: ORG_A.pilgrimId, documentName: 'x' },
    file: PDF_FILE,
  },
  {
    method: 'post',
    path: '/api/upload/organization-logo',
    fields: { organizationId: ORG_A.organizationId },
    file: PNG_FILE,
  },
  {
    method: 'post',
    path: '/api/upload/organization-header-image',
    fields: { organizationId: ORG_A.organizationId },
    file: PNG_FILE,
  },
  {
    method: 'post',
    path: '/api/upload/pilgrim-photo',
    fields: { pilgrimId: ORG_A.pilgrimId },
    file: PNG_FILE,
  },
];

function toUploadRoute(fixture: UploadFixture): GuardedRoute {
  return {
    method: fixture.method,
    path: fixture.path,
    form: { ...fixture.fields, file: fixture.file },
  };
}

test.describe('cross-org org-membership guard', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, ORG_B_ORGANIZER);
  });

  for (const route of ROUTES) {
    test(`${route.method} ${route.path} is denied for a foreign org`, async ({ page, request }) => {
      const cookie = await cookieHeader(page);
      const status = await callRoute(request, route, cookie);
      expect(DENIED_STATUSES, `${route.method} ${route.path} got ${status}`).toContain(status);
    });
  }

  for (const fixture of UPLOAD_FIXTURES) {
    test(`${fixture.method} ${fixture.path} is denied for a foreign org`, async ({
      page,
      request,
    }) => {
      const cookie = await cookieHeader(page);
      const status = await callRoute(request, toUploadRoute(fixture), cookie);
      expect(DENIED_STATUSES, `${fixture.method} ${fixture.path} got ${status}`).toContain(status);
    });
  }
});
