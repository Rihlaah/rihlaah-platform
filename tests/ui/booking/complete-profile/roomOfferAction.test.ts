import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_ROOM_OFFER } from '@/lib/services/booking/complete-profile-rooms';

import { reloadRoomOfferAction } from '@/app/booking/complete-profile/room-offer-action';

// Card #865: the form reads the rooms of its link again after a refused save.

const { load } = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock('@/lib/services/booking/completion-room-offer', () => ({ loadRoomOfferOfToken: load }));

// A block body: a returned mock would run as the teardown of each test.
beforeEach(() => {
  load.mockReset();
});

describe('reloadRoomOfferAction', () => {
  it('answers the rooms of the link', async () => {
    load.mockResolvedValue(NO_ROOM_OFFER);

    expect(await reloadRoomOfferAction('tok')).toEqual(NO_ROOM_OFFER);
    expect(load).toHaveBeenCalledWith('tok');
  });

  it('answers nothing without leaking an error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    load.mockRejectedValue(new Error('internal detail'));

    expect(await reloadRoomOfferAction('tok')).toBeNull();
    expect(log).toHaveBeenCalled();
  });

  it.each(['', 42, null])('refuses %j as a token', async (token) => {
    expect(await reloadRoomOfferAction(token as string)).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });
});
