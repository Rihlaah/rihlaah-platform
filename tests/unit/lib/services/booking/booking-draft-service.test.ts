import { afterEach, describe, expect, it, vi } from 'vitest';

const ONE_MINUTE_MS = 60_000;

function makeTokenChain(tokenRow: Record<string, unknown> | null) {
  return {
    select: () => ({
      eq: () => ({
        single: async () =>
          tokenRow
            ? { data: tokenRow, error: null }
            : { data: null, error: { message: 'no rows' } },
      }),
    }),
  };
}

function mockSupabaseWithToken(tokenRow: Record<string, unknown> | null) {
  vi.doMock('@/lib/supabase/admin', () => ({
    getSupabaseAdmin: () => ({
      from: (table: string) => {
        if (table === 'booking_completion_tokens') {
          return makeTokenChain(tokenRow);
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    }),
  }));
}

const uploadDocumentMock = vi.fn();

function mockDocumentRepository() {
  vi.doMock('@/lib/repositories/secure-document-repository', () => ({
    uploadDocument: uploadDocumentMock,
  }));
}

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe('uploadDraft token validation', () => {
  it('rejects a token that has already been used, without touching the document repository', async () => {
    mockSupabaseWithToken({
      booking_id: 'booking-1',
      expires_at: new Date(Date.now() + ONE_MINUTE_MS).toISOString(),
      used_at: new Date().toISOString(),
    });
    mockDocumentRepository();

    const { uploadDraft } = await import('@/lib/services/booking/booking-draft-service');
    const { BookingTokenError } = await import('@/lib/services/booking/booking-errors');

    const file = new File(['content'], 'passport.pdf', { type: 'application/pdf' });

    await expect(
      uploadDraft({ token: 'used-token', bookingPilgrimId: 'pilgrim-1', file }),
    ).rejects.toBeInstanceOf(BookingTokenError);

    expect(uploadDocumentMock).not.toHaveBeenCalled();
  });

  it('rejects an expired token', async () => {
    mockSupabaseWithToken({
      booking_id: 'booking-1',
      expires_at: new Date(Date.now() - ONE_MINUTE_MS).toISOString(),
      used_at: null,
    });
    mockDocumentRepository();

    const { uploadDraft } = await import('@/lib/services/booking/booking-draft-service');
    const { BookingTokenError } = await import('@/lib/services/booking/booking-errors');

    const file = new File(['content'], 'passport.pdf', { type: 'application/pdf' });

    await expect(
      uploadDraft({ token: 'expired-token', bookingPilgrimId: 'pilgrim-1', file }),
    ).rejects.toBeInstanceOf(BookingTokenError);

    expect(uploadDocumentMock).not.toHaveBeenCalled();
  });
});
