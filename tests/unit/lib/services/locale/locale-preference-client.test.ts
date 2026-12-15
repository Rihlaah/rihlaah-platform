// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703 (CONTRACT section 4): the profile is the source of an explicit
// language; the rihlaah_locale cookie mirrors it in the browser. After sign-in
// the cookie follows the profile; in automatic mode the browser language is
// stored as last_resolved_locale when it changed.

const repository = vi.hoisted(() => ({
  fetchOwn: vi.fn(),
  save: vi.fn(),
}));

vi.mock('@/lib/repositories/locale/user-locale-repository', () => ({
  fetchOwnUserLocale: repository.fetchOwn,
  saveOwnUserLocale: repository.save,
}));

const { changeLocalePreference, syncLocaleAfterSignIn } =
  await import('@/lib/services/locale/locale-preference-client');

const supabase = {} as never;

function localeCookie(): string | null {
  const match = document.cookie.match(/(?:^|; )rihlaah_locale=([^;]*)/);
  return match ? match[1] : null;
}

beforeEach(() => {
  repository.save.mockResolvedValue(true);
});

afterEach(() => {
  document.cookie = 'rihlaah_locale=; Path=/; Max-Age=0';
  vi.resetAllMocks();
});

describe('syncLocaleAfterSignIn', () => {
  it('sets the cookie to the profile choice', async () => {
    repository.fetchOwn.mockResolvedValue({ preferredLocale: 'ar', lastResolvedLocale: 'nl' });

    await syncLocaleAfterSignIn(supabase, ['nl-NL']);

    expect(localeCookie()).toBe('ar');
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('clears the cookie in automatic mode and stores a changed browser language', async () => {
    document.cookie = 'rihlaah_locale=en; Path=/';
    repository.fetchOwn.mockResolvedValue({ preferredLocale: null, lastResolvedLocale: 'en' });

    await syncLocaleAfterSignIn(supabase, ['nl-BE', 'en']);

    expect(localeCookie()).toBeNull();
    expect(repository.save).toHaveBeenCalledWith(supabase, {
      preferredLocale: null,
      lastResolvedLocale: 'nl',
    });
  });

  it('does not write when the browser language is unchanged', async () => {
    repository.fetchOwn.mockResolvedValue({ preferredLocale: null, lastResolvedLocale: 'nl' });

    await syncLocaleAfterSignIn(supabase, ['nl']);

    expect(repository.save).not.toHaveBeenCalled();
  });

  it('stores the browser language for a login without a language row', async () => {
    repository.fetchOwn.mockResolvedValue(null);

    await syncLocaleAfterSignIn(supabase, ['de-AT']);

    expect(repository.save).toHaveBeenCalledWith(supabase, {
      preferredLocale: null,
      lastResolvedLocale: 'en',
    });
  });

  it('never throws: a failed read leaves the cookie alone', async () => {
    document.cookie = 'rihlaah_locale=ar; Path=/';
    repository.fetchOwn.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(syncLocaleAfterSignIn(supabase, ['nl'])).resolves.toBeNull();
    expect(localeCookie()).toBe('ar');
  });

  it('tells which choice the cookie now follows', async () => {
    repository.fetchOwn.mockResolvedValue({ preferredLocale: 'en', lastResolvedLocale: 'nl' });
    expect(await syncLocaleAfterSignIn(supabase, ['nl'])).toBe('en');

    repository.fetchOwn.mockResolvedValue({ preferredLocale: null, lastResolvedLocale: 'nl' });
    expect(await syncLocaleAfterSignIn(supabase, ['nl'])).toBe('automatic');

    repository.fetchOwn.mockResolvedValue(null);
    expect(await syncLocaleAfterSignIn(supabase, ['nl'])).toBe('automatic');
  });
});

describe('changeLocalePreference', () => {
  it('saves an explicit language and sets the cookie', async () => {
    expect(await changeLocalePreference(supabase, 'ar', ['nl'])).toBe(true);

    expect(repository.save).toHaveBeenCalledWith(supabase, {
      preferredLocale: 'ar',
      lastResolvedLocale: 'nl',
    });
    expect(localeCookie()).toBe('ar');
  });

  it('saves automatic as no preference and clears the cookie', async () => {
    document.cookie = 'rihlaah_locale=ar; Path=/';

    expect(await changeLocalePreference(supabase, 'automatic', ['en-GB'])).toBe(true);

    expect(repository.save).toHaveBeenCalledWith(supabase, {
      preferredLocale: null,
      lastResolvedLocale: 'en',
    });
    expect(localeCookie()).toBeNull();
  });

  it('keeps the cookie when the save fails', async () => {
    repository.save.mockResolvedValue(false);

    expect(await changeLocalePreference(supabase, 'ar', ['nl'])).toBe(false);
    expect(localeCookie()).toBeNull();
  });
});
