import { describe, expect, it, vi } from 'vitest';

import { createOrReuseBooking, type PendingBooking } from '@/lib/utils/pending-booking-reuse';

// G28 F-12: a failed checkout leaves a pending booking behind; pressing
// Boeken again with the same form values must retry that booking instead
// of creating another one. UC-CHAOS-003: when the answer to the create is
// lost, the retry sends the same idempotency key, so the server answers
// with the booking the first request made.
const PAYLOAD = {
  trip_id: 'trip-1',
  main_booker: { first_name: 'Amina', emailadres: 'amina@example.test' },
  travelers: { Volwassenen: 2 },
  payment_provider: 'ideal',
};

function sequentialKeys() {
  let next = 0;
  return () => `key-${++next}`;
}

function emptyRef(): { current: PendingBooking | null } {
  return { current: null };
}

describe('createOrReuseBooking', () => {
  it('creates a booking with a fresh idempotency key when none is pending', async () => {
    const createBooking = vi.fn().mockResolvedValue('bk-1');
    const pendingRef = emptyRef();

    const bookingId = await createOrReuseBooking({
      pendingRef,
      payload: PAYLOAD,
      createBooking,
      newKey: sequentialKeys(),
    });

    expect(bookingId).toBe('bk-1');
    expect(createBooking).toHaveBeenCalledWith(PAYLOAD, 'key-1');
    expect(pendingRef.current?.bookingId).toBe('bk-1');
  });

  it('reuses the pending booking while the form values are unchanged', async () => {
    const createBooking = vi.fn().mockResolvedValueOnce('bk-1');
    const pendingRef = emptyRef();
    const newKey = sequentialKeys();
    await createOrReuseBooking({ pendingRef, payload: PAYLOAD, createBooking, newKey });

    const retry = await createOrReuseBooking({
      pendingRef,
      payload: structuredClone(PAYLOAD),
      createBooking,
      newKey,
    });

    expect(retry).toBe('bk-1');
    expect(createBooking).toHaveBeenCalledTimes(1);
  });

  it('resends the same idempotency key when the first answer was lost', async () => {
    const createBooking = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce('bk-1');
    const pendingRef = emptyRef();
    const newKey = sequentialKeys();
    await expect(
      createOrReuseBooking({ pendingRef, payload: PAYLOAD, createBooking, newKey }),
    ).rejects.toThrow('Failed to fetch');

    const retry = await createOrReuseBooking({
      pendingRef,
      payload: structuredClone(PAYLOAD),
      createBooking,
      newKey,
    });

    expect(retry).toBe('bk-1');
    expect(createBooking).toHaveBeenNthCalledWith(1, PAYLOAD, 'key-1');
    expect(createBooking).toHaveBeenNthCalledWith(2, PAYLOAD, 'key-1');
  });

  it('creates a new booking with a new key once the booker data changed', async () => {
    const createBooking = vi.fn().mockResolvedValueOnce('bk-1').mockResolvedValueOnce('bk-2');
    const pendingRef = emptyRef();
    const newKey = sequentialKeys();
    await createOrReuseBooking({ pendingRef, payload: PAYLOAD, createBooking, newKey });

    const changedPayload = {
      ...PAYLOAD,
      main_booker: { ...PAYLOAD.main_booker, first_name: 'Fatima' },
    };
    const changed = await createOrReuseBooking({
      pendingRef,
      payload: changedPayload,
      createBooking,
      newKey,
    });

    expect(changed).toBe('bk-2');
    expect(createBooking).toHaveBeenLastCalledWith(changedPayload, 'key-2');
  });

  it('creates a new booking once the selection changed', async () => {
    const createBooking = vi.fn().mockResolvedValueOnce('bk-1').mockResolvedValueOnce('bk-2');
    const pendingRef = emptyRef();
    await createOrReuseBooking({ pendingRef, payload: PAYLOAD, createBooking });

    const changed = await createOrReuseBooking({
      pendingRef,
      payload: { ...PAYLOAD, travelers: { Volwassenen: 3 } },
      createBooking,
    });

    expect(changed).toBe('bk-2');
  });
});
