import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updatePilgrim } from '@/lib/services/pilgrim/pilgrim-update-service';

const update = vi.hoisted(() => vi.fn());
vi.mock('@/lib/database', () => ({ pilgrimService: { update } }));

beforeEach(() => update.mockReset().mockResolvedValue({}));

describe('updatePilgrim', () => {
  it('never passes the contact e-mail or the login link on', async () => {
    await updatePilgrim('p-1', {
      first_name: 'Fatima',
      email: 'x@y.nl',
      auth_user_id: 'someone-else',
    });

    expect(update).toHaveBeenCalledWith('p-1', { first_name: 'Fatima' });
  });
});
