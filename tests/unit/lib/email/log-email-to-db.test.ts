import { beforeEach, describe, expect, it, vi } from 'vitest';

// logEmailToDB() is exercised directly (not mocked) — only its Supabase admin
// dependency is faked, so the real resolveBookingId/resolveOrganizationId
// cascade in src/lib/email/client.ts runs.

const insertMock = vi.fn();
const bookingLookupState: {
  data: { id: string; organization_id: string } | null;
  error: unknown;
} = { data: null, error: null };

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'bookings') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => bookingLookupState,
            }),
          }),
        };
      }
      if (table === 'mail_logs') {
        return { insert: (payload: Record<string, unknown>) => insertMock(payload) };
      }
      throw new Error(`Unexpected table in mock: ${table}`);
    },
  }),
}));

beforeEach(() => {
  insertMock.mockReset();
  insertMock.mockResolvedValue({ data: null, error: null });
  bookingLookupState.data = null;
  bookingLookupState.error = null;
});

describe('TC-EMAIL-06: logEmailToDB resolves organization_id via bookingNumber', () => {
  it('resolves booking_id and organization_id from the bookings table when only bookingNumber is given', async () => {
    bookingLookupState.data = { id: 'booking-1', organization_id: 'org-1' };

    const { logEmailToDB } = await import('@/lib/email/client');
    await logEmailToDB({
      bookingNumber: 'BK-TEST-001',
      email: 'test@test.nl',
      subject: 'Test Email',
      category: 'payment_reminder',
    });

    expect(insertMock).toHaveBeenCalledWith({
      booking_id: 'booking-1',
      organization_id: 'org-1',
      recipient_email: 'test@test.nl',
      subject: 'Test Email',
      category: 'payment_reminder',
    });
  });

  it('writes null ids without throwing when the booking cannot be resolved', async () => {
    bookingLookupState.data = null;
    bookingLookupState.error = { message: 'not found' };

    const { logEmailToDB } = await import('@/lib/email/client');

    await expect(
      logEmailToDB({
        bookingNumber: 'BK-UNKNOWN',
        email: 'test@test.nl',
        subject: 'Test Email',
        category: 'payment_reminder',
      }),
    ).resolves.toBeUndefined();

    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ booking_id: null, organization_id: null }),
    );
  });

  it('absorbs DB errors from the insert and never throws (non-blocking logging)', async () => {
    bookingLookupState.data = { id: 'booking-1', organization_id: 'org-1' };
    insertMock.mockRejectedValue(new Error('insert failed'));

    const { logEmailToDB } = await import('@/lib/email/client');

    await expect(
      logEmailToDB({
        bookingNumber: 'BK-TEST-001',
        email: 'test@test.nl',
        subject: 'Test Email',
        category: 'payment_reminder',
      }),
    ).resolves.toBeUndefined();
  });
});

describe('logEmailToDB and the language (card #703)', () => {
  it('stores the language the e-mail was rendered in', async () => {
    const { logEmailToDB } = await import('@/lib/email/client');

    await logEmailToDB({
      bookingId: 'b-1',
      email: 'a@b.test',
      subject: 'S',
      category: 'payment_reminder',
      organizationId: 'org-1',
      locale: 'ar',
    });

    expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({ locale: 'ar' }));
  });
});
