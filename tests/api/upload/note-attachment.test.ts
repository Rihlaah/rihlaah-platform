// @vitest-environment node
// NextRequest's multipart formData() parser (undici) rejects jsdom's File/
// FormData polyfills at a webidl brand check, so this suite runs under the
// Node environment where those globals are undici's own classes.
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const assertOrganizerOrAdminSessionMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertOrganizerOrAdminSession: assertOrganizerOrAdminSessionMock,
  };
});

const uploadNoteAttachmentMock = vi.fn();
vi.mock('@/lib/services/upload/upload-note-service', () => ({
  uploadNoteAttachment: (...args: unknown[]) => uploadNoteAttachmentMock(...args),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/upload/note-attachment/route');

function buildRequest(): NextRequest {
  const formData = new FormData();
  formData.append('file', new File(['content'], 'note.pdf', { type: 'application/pdf' }));
  return new NextRequest('https://preview.test/api/upload/note-attachment', {
    method: 'POST',
    body: formData,
  });
}

beforeEach(() => {
  assertOrganizerOrAdminSessionMock.mockReset();
  uploadNoteAttachmentMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/upload/note-attachment', () => {
  it('rejects a pilgrim-only session (403) and never uploads the attachment', async () => {
    assertOrganizerOrAdminSessionMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const response = await POST(buildRequest());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(403);
    expect(body.error).toBe('Forbidden');
    expect(uploadNoteAttachmentMock).not.toHaveBeenCalled();
  });

  it('uploads the attachment for an authenticated organizer/admin (happy path)', async () => {
    assertOrganizerOrAdminSessionMock.mockResolvedValue({
      authUserId: 'auth-1',
      dbUserId: 'db-1',
      role: ['organizer'],
      organizationId: 'org-1',
    });
    uploadNoteAttachmentMock.mockResolvedValue({
      publicUrl: 'https://cdn.test/note.pdf',
      fileName: 'note.pdf',
      filePath: 'note.pdf',
    });

    const response = await POST(buildRequest());
    const body = (await response.json()) as { url?: string };

    expect(response.status).toBe(200);
    expect(body.url).toBe('https://cdn.test/note.pdf');
    expect(uploadNoteAttachmentMock).toHaveBeenCalled();
  });
});
