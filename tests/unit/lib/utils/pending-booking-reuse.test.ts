import { describe, expect, it, vi } from 'vitest';

import { createOrReuseBooking } from '@/lib/utils/pending-booking-reuse';

// G28 F-12: a failed checkout leaves a pending booking behind; pressing
// Boeken again with the same form values must retry that booking instead
// of creating another one.
const PAYLOAD = {
  trip_id: 'trip-1',
  main_booker: { first_name: 'Amina', emailadres: 'amina@example.test' },
  travelers: { Volwassenen: 2 },
  payment_provider: 'ideal',
};

describe('createOrReuseBooking', () => {
  it('creates a booking when none is pending', async () => {
    const createBooking = vi.fn().mockResolvedValue('bk-1');

    const pending = await createOrReuseBooking({ pending: null, payload: PAYLOAD, createBooking });

    expect(pending.bookingId).toBe('bk-1');
    expect(createBooking).toHaveBeenCalledWith(PAYLOAD);
  });

  it('reuses the pending booking while the form values are unchanged', async () => {
    const createBooking = vi.fn().mockResolvedValueOnce('bk-1');
    const first = await createOrReuseBooking({ pending: null, payload: PAYLOAD, createBooking });

    const retry = await createOrReuseBooking({
      pending: first,
      payload: structuredClone(PAYLOAD),
      createBooking,
    });

    expect(retry).toEqual(first);
    expect(createBooking).toHaveBeenCalledTimes(1);
  });

  it('creates a new booking once the booker data changed', async () => {
    const createBooking = vi.fn().mockResolvedValueOnce('bk-1').mockResolvedValueOnce('bk-2');
    const first = await createOrReuseBooking({ pending: null, payload: PAYLOAD, createBooking });

    const changed = await createOrReuseBooking({
      pending: first,
      payload: { ...PAYLOAD, main_booker: { ...PAYLOAD.main_booker, first_name: 'Fatima' } },
      createBooking,
    });

    expect(changed.bookingId).toBe('bk-2');
  });

  it('creates a new booking once the selection changed', async () => {
    const createBooking = vi.fn().mockResolvedValueOnce('bk-1').mockResolvedValueOnce('bk-2');
    const first = await createOrReuseBooking({ pending: null, payload: PAYLOAD, createBooking });

    const changed = await createOrReuseBooking({
      pending: first,
      payload: { ...PAYLOAD, travelers: { Volwassenen: 3 } },
      createBooking,
    });

    expect(changed.bookingId).toBe('bk-2');
  });
});
