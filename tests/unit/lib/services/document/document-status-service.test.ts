import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface BookingPilgrimRow {
  booking_id: string;
  pilgrim_id: string | null;
}

interface PilgrimRow {
  id: string;
  document_verification_status: string;
}

let bookingPilgrims: BookingPilgrimRow[] = [];
let pilgrims: PilgrimRow[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: (table: string) => {
      if (table === 'booking_pilgrims') {
        return {
          select: () => ({
            eq: (_column: string, bookingId: string) => ({
              not: async () => ({
                data: bookingPilgrims.filter((row) => row.booking_id === bookingId),
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'pilgrims') {
        return {
          update: (payload: { document_verification_status: string }) => ({
            in: (_column: string, ids: string[]) => {
              pilgrims = pilgrims.map((pilgrim) =>
                ids.includes(pilgrim.id)
                  ? {
                      ...pilgrim,
                      document_verification_status: payload.document_verification_status,
                    }
                  : pilgrim,
              );
              return Promise.resolve({ error: null });
            },
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  })),
}));

const BOOKING_A = 'booking-a';
const BOOKING_B = 'booking-b';

beforeEach(() => {
  bookingPilgrims = [
    { booking_id: BOOKING_A, pilgrim_id: 'pilgrim-a1' },
    { booking_id: BOOKING_A, pilgrim_id: 'pilgrim-a2' },
    { booking_id: BOOKING_B, pilgrim_id: 'pilgrim-b1' },
  ];
  pilgrims = [
    { id: 'pilgrim-a1', document_verification_status: 'Pending' },
    { id: 'pilgrim-a2', document_verification_status: 'Pending' },
    { id: 'pilgrim-b1', document_verification_status: 'Pending' },
  ];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-07: markDocumentsComplete scope', () => {
  it('marks only the pilgrims of the given booking as Complete', async () => {
    const { markDocumentsComplete } =
      await import('@/lib/services/document/document-status-service');

    await markDocumentsComplete(BOOKING_A);

    const pilgrimA1 = pilgrims.find((pilgrim) => pilgrim.id === 'pilgrim-a1');
    const pilgrimA2 = pilgrims.find((pilgrim) => pilgrim.id === 'pilgrim-a2');
    const pilgrimB1 = pilgrims.find((pilgrim) => pilgrim.id === 'pilgrim-b1');

    expect(pilgrimA1?.document_verification_status).toBe('Complete');
    expect(pilgrimA2?.document_verification_status).toBe('Complete');
    expect(pilgrimB1?.document_verification_status).toBe('Pending');
  });

  it('does nothing when the booking has no linked pilgrims', async () => {
    const { markDocumentsComplete } =
      await import('@/lib/services/document/document-status-service');

    await markDocumentsComplete('booking-with-no-pilgrims');

    expect(pilgrims.every((pilgrim) => pilgrim.document_verification_status === 'Pending')).toBe(
      true,
    );
  });
});
