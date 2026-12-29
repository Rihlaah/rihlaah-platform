import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import { PASSPORT_UPDATE_LINK } from '@/lib/private-link/private-link-pages';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { ReactNode } from 'react';

import UpdatePassportPage from '@/app/pelgrim/update-passport/UpdatePassportPage';

// Card #703: the landing page of the passport-update link in the language of
// the visitor. The language itself comes from the request (proxy header and
// cookie, tested with the public page context); here the page gets each one.

const cookieJar = vi.hoisted(() => new Map<string, string>());
const pageLocale = vi.hoisted(() => ({ current: 'nl' as EnabledLocale }));
const findTokenMock = vi.hoisted(() => vi.fn());
const layoutProps = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));
vi.mock('next-intl/server', async () => {
  const { translatorFor: translatorForLocale } = await import('@/lib/i18n/server/translator');
  return {
    getTranslations: (namespace?: string) => translatorForLocale(pageLocale.current, namespace),
  };
});
vi.mock('@/lib/repositories/passport/passport-update-token-repository', () => ({
  findPassportUpdateTokenByToken: findTokenMock,
  classifyPassportUpdateToken: (record: { state: string }) => record.state,
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
      };
      return chain;
    },
  }),
}));
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: (props: { children: ReactNode } & Record<string, unknown>) => {
    layoutProps.last = props;
    return <div>{props.children}</div>;
  },
}));

const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const OTHER_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';

function cookieOf(token: string) {
  return privateLinkCookieName(PASSPORT_UPDATE_LINK, privateLinkHandle(token));
}

function record(state: string) {
  return {
    state,
    pilgrim: { organization_id: 'org-1', first_name: 'Amina', last_name: 'Booker' },
  };
}

async function renderPage(
  locale: EnabledLocale,
  query: { link?: string } = { link: privateLinkHandle(TOKEN) },
) {
  pageLocale.current = locale;
  const page = await UpdatePassportPage({ searchParams: Promise.resolve(query) });
  return render(page, { wrapper: await intlWrapper(locale) });
}

beforeEach(() => {
  findTokenMock.mockReset();
  cookieJar.clear();
  cookieJar.set(cookieOf(TOKEN), TOKEN);
  cookieJar.set(cookieOf(OTHER_TOKEN), OTHER_TOKEN);
  layoutProps.last = null;
});

describe('UpdatePassportPage in Dutch', () => {
  it('says "Link niet geldig" without a link, word for word as before', async () => {
    findTokenMock.mockResolvedValue(record('live'));

    await renderPage('nl', {});

    expect(screen.getByRole('heading', { name: 'Link niet geldig' })).toBeInTheDocument();
    expect(
      screen.getByText('Deze link is niet (meer) geldig. Neem contact op met uw reisorganisatie.'),
    ).toBeInTheDocument();
  });

  it.each([
    [
      'revoked',
      'Link vervangen',
      'Deze link is vervangen door een nieuwere link. Gebruik de link uit de meest recente e-mail.',
    ],
    ['used', 'Link al gebruikt', 'Uw paspoortgegevens zijn al via deze link bijgewerkt.'],
    [
      'expired',
      'Link verlopen',
      'Deze link is verlopen. Neem contact op met uw reisorganisatie voor een nieuwe link.',
    ],
  ])('shows the page of a %s link as before', async (state, title, message) => {
    findTokenMock.mockResolvedValue(record(state));

    await renderPage('nl');

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByAltText(title)).toBeInTheDocument();
  });
});

describe('the link of the page', () => {
  it('reads the token of its own link, with two links in one browser', async () => {
    findTokenMock.mockResolvedValue(record('used'));

    await renderPage('nl', { link: privateLinkHandle(TOKEN) });
    await renderPage('nl', { link: privateLinkHandle(OTHER_TOKEN) });

    expect(findTokenMock.mock.calls).toEqual([[TOKEN], [OTHER_TOKEN]]);
  });

  it.each([
    ['has no cookie of this link', () => cookieJar.clear()],
    ['holds the token of another link', () => cookieJar.set(cookieOf(TOKEN), OTHER_TOKEN)],
  ])('is not valid when the browser %s', async (_case, arrange) => {
    findTokenMock.mockResolvedValue(record('live'));
    arrange();

    await renderPage('nl');

    expect(screen.getByRole('heading', { name: 'Link niet geldig' })).toBeInTheDocument();
    expect(findTokenMock).not.toHaveBeenCalled();
  });
});

describe.each(['en', 'ar'] as const)('UpdatePassportPage in %s', (locale) => {
  it('translates the page of an unknown link and offers the language switcher', async () => {
    const translate = await translatorFor(locale);
    findTokenMock.mockResolvedValue(null);

    await renderPage(locale);

    expect(
      screen.getByRole('heading', { name: translate('public.passportUpdate.invalidLink.title') }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(translate('public.passportUpdate.invalidLink.message')),
    ).toBeInTheDocument();
    expect(layoutProps.last?.showLanguageSwitcher).toBe(true);
  });

  it.each(['revoked', 'used', 'expired'])('translates the page of a %s link', async (state) => {
    const translate = await translatorFor(locale);
    findTokenMock.mockResolvedValue(record(state));

    await renderPage(locale);

    expect(
      screen.getByRole('heading', { name: translate(`public.passportUpdate.${state}.title`) }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(translate(`public.passportUpdate.${state}.message`)),
    ).toBeInTheDocument();
  });

  it('shows the form with the language switcher for a live link', async () => {
    const translate = await translatorFor(locale);
    findTokenMock.mockResolvedValue(record('live'));

    await renderPage(locale);

    expect(
      screen.getByRole('heading', { name: translate('public.passportUpdate.title') }),
    ).toBeInTheDocument();
    expect(layoutProps.last?.showLanguageSwitcher).toBe(true);
  });
});
