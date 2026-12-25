import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #819: the platform may run before the backend does. Only "this function does not exist" is
// read as an older backend; it is logged once per cold start.

const warn = vi.fn();

async function load() {
  vi.resetModules();
  return (await import('@/lib/supabase/missing-function')).isFunctionMissing;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(warn);
});

const NAME = 'login_account_pages';

describe('isFunctionMissing', () => {
  it.each([
    { code: 'PGRST202', message: 'Could not find the function public.login_account_pages' },
    { code: '42883', message: 'function public.login_account_pages(uuid) does not exist' },
  ])('reads $code as a backend without the function', async (error) => {
    const isFunctionMissing = await load();

    expect(isFunctionMissing(error, NAME)).toBe(true);
  });

  it.each([
    null,
    { code: 'XX000', message: 'down' },
    { code: '42501', message: 'permission denied for function login_account_pages' },
    // Raised inside the function: it exists and is broken.
    { code: '42883', message: 'function lower(uuid) does not exist' },
    { code: '42703', message: 'column does not exist' },
    { message: 'fetch failed' },
  ])('keeps every other answer an error: %j', async (error) => {
    const isFunctionMissing = await load();

    expect(isFunctionMissing(error, NAME)).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns once per function', async () => {
    const isFunctionMissing = await load();

    isFunctionMissing({ code: 'PGRST202' }, NAME);
    isFunctionMissing({ code: 'PGRST202' }, NAME);
    isFunctionMissing({ code: 'PGRST202' }, 'organization_app_disabled');

    expect(warn.mock.calls).toEqual([
      ['backend_function_missing', { function: NAME }],
      ['backend_function_missing', { function: 'organization_app_disabled' }],
    ]);
  });
});
