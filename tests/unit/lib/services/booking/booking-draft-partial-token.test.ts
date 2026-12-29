import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveDraft } from '@/lib/services/booking/booking-draft-service';
import { BookingRefusalError, BookingValidationError } from '@/lib/services/booking/booking-errors';

// Card #647: draft-save sends and accepts only the persons of the token.

const rpc = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));
vi.mock('@/lib/repositories/secure-document-repository', () => ({ uploadDocument: vi.fn() }));

const PARTIAL_VIEW = { booking_id: 'b1', is_partial: true, booking_pilgrim_ids: ['bp-new'] };
const SAVED = { data: [{ booking_id: 'b1', pilgrims_updated: 1 }], error: null };

function answer(draft: unknown) {
  rpc.mockImplementation(async (name: string) =>
    name === 'rpc_booking_completion_view' ? { data: PARTIAL_VIEW, error: null } : draft,
  );
}

describe('saveDraft with a partial token', () => {
  beforeEach(() => rpc.mockReset());

  it('saves only the token person', async () => {
    answer(SAVED);

    await saveDraft({ token: 'tok', pilgrims: [{ booking_pilgrim_id: 'bp-new' }] });

    expect(rpc).toHaveBeenCalledWith('rpc_save_booking_draft', {
      p_token: 'tok',
      p_pilgrims_data: [{ booking_pilgrim_id: 'bp-new' }],
    });
  });

  it('refuses a person outside the token without calling the RPC', async () => {
    answer(SAVED);

    await expect(
      saveDraft({
        token: 'tok',
        pilgrims: [{ booking_pilgrim_id: 'bp-new' }, { booking_pilgrim_id: 'bp-old' }],
      }),
    ).rejects.toBeInstanceOf(BookingValidationError);
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain('rpc_save_booking_draft');
  });

  it('maps a version conflict to the stable code', async () => {
    answer({ data: null, error: { message: 'BOOKING_VERSION_CONFLICT: Version mismatch' } });

    await expect(
      saveDraft({ token: 'tok', pilgrims: [{ booking_pilgrim_id: 'bp-new' }] }),
    ).rejects.toMatchObject({ code: 'BOOKING_VERSION_CONFLICT' });
    await expect(
      saveDraft({ token: 'tok', pilgrims: [{ booking_pilgrim_id: 'bp-new' }] }),
    ).rejects.toBeInstanceOf(BookingRefusalError);
  });
});
