import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cards #772 and #773: the database functions of the Hajj conversion, called with the service role.
// A refusal they raise comes back as a result with its DETAIL; anything else is a failure.

const rpc = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

const { convertHajjRegistrationRpc, previewHajjConversionRpc, removeHajjPilgrimRpc } =
  await import('@/lib/repositories/hajj-conversion-repository');

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: { registration_id: 'reg-1' }, error: null });
});

describe('hajj conversion functions', () => {
  it('previews a registration', async () => {
    const result = await previewHajjConversionRpc('reg-1');

    expect(rpc).toHaveBeenCalledWith('rpc_preview_hajj_conversion', {
      p_registration_id: 'reg-1',
    });
    expect(result).toEqual({ ok: true, data: { registration_id: 'reg-1' } });
  });

  it('converts a registration and names the acting user', async () => {
    await convertHajjRegistrationRpc({ registrationId: 'reg-1', actorAuthUserId: 'auth-1' });

    expect(rpc).toHaveBeenCalledWith('rpc_convert_hajj_registration', {
      p_registration_id: 'reg-1',
      p_actor_auth_user_id: 'auth-1',
    });
  });

  it('removes a traveller of a hajj trip with the reason', async () => {
    await removeHajjPilgrimRpc({ tripId: 'trip-1', pilgrimId: 'p-1', reason: 'wrong_trip' });

    expect(rpc).toHaveBeenCalledWith('rpc_remove_hajj_pilgrim', {
      p_trip_id: 'trip-1',
      p_pilgrim_id: 'p-1',
      p_reason: 'wrong_trip',
    });
  });

  it('gives a refusal back with its detail', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'REGISTRATION_INCOMPLETE', details: '[{"code":"ADDRESS_MISSING"}]' },
    });

    const result = await convertHajjRegistrationRpc({
      registrationId: 'reg-1',
      actorAuthUserId: 'auth-1',
    });

    expect(result).toEqual({
      ok: false,
      code: 'REGISTRATION_INCOMPLETE',
      details: '[{"code":"ADDRESS_MISSING"}]',
    });
  });

  it('knows the refusal of a disabled app (card #819)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x', details: 'app_disabled' } });

    const result = await convertHajjRegistrationRpc({
      registrationId: 'reg-1',
      actorAuthUserId: 'auth-1',
    });

    expect(result).toMatchObject({ ok: false, code: 'APP_DISABLED' });
  });

  it.each([
    'ALREADY_CONVERTED',
    'HAJJ_MODULE_DISABLED',
    'REGISTRATION_NOT_FOUND',
    'HAJJ_PILGRIM_NOT_FOUND',
    'REASON_REQUIRED',
  ])('knows the refusal %s', async (code) => {
    rpc.mockResolvedValue({ data: null, error: { message: code } });

    const result = await previewHajjConversionRpc('reg-1');

    expect(result).toEqual({ ok: false, code, details: null });
  });

  it('throws for anything else', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'connection lost' } });

    await expect(previewHajjConversionRpc('reg-1')).rejects.toThrow('connection lost');
  });
});
