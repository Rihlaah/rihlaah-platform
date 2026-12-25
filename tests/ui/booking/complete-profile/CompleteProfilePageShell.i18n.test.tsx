import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK } from '@/lib/private-link/private-link-pages';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { ReactElement, ReactNode } from 'react';

import CompleteProfilePage from '@/app/booking/complete-profile/CompleteProfilePage';
import PartialTokenHeading from '@/app/booking/complete-profile/PartialTokenHeading';
import VersionConflictNotice from '@/app/booking/complete-profile/VersionConflictNotice';

// Card #703: the shell of the profile page (refused links, the heading of a
// partial link, the version conflict) in Dutch, English and Arabic.

const cookieJar = vi.hoisted(() => new Map<string, string>());
const pageLocale = vi.hoisted(() => ({ current: 'nl' as EnabledLocale }));
const tokenRow = vi.hoisted(() => ({ current: null as unknown }));
const layoutProps = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }));

vi.mock('next-intl/server', async () => {
  const { translatorFor: translatorForLocale } = await import('@/lib/i18n/server/translator');
  return {
    getTranslations: (namespace?: string) => translatorForLocale(pageLocale.current, namespace),
  };
});
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));
vi.mock('@/lib/supabase/admin', () => {
  const chain = (result: unknown) => {
    const builder: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'in']) {
      builder[method] = () => builder;
    }
    builder.single = async () => result;
    builder.maybeSingle = async () => ({ data: null, error: null });
    builder.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
    return builder;
  };
  return {
    getSupabaseAdmin: () => ({
      from: (table: string) =>
        chain(
          table === 'booking_completion_tokens'
            ? { data: tokenRow.current, error: tokenRow.current ? null : { message: 'none' } }
            : { data: null, error: null },
        ),
    }),
  };
});
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: (props: { children: ReactNode } & Record<string, unknown>) => {
    layoutProps.last = props;
    return <div>{props.children}</div>;
  },
}));
vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <span data-testid="illustration">{alt}</span>,
}));

const TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const OTHER_TOKEN = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const LINK = privateLinkHandle(TOKEN);
const PAST = '2000-01-01T00:00:00Z';
const FAR_FUTURE = '2999-01-01T00:00:00Z';

function row(overrides: Record<string, unknown>) {
  return {
    id: 'ct-1',
    booking_id: 'booking-1',
    expires_at: FAR_FUTURE,
    used_at: null,
    bookings: { id: 'booking-1', organization_id: 'org-1', booking_pilgrims: [] },
    ...overrides,
  };
}

async function renderPage(locale: EnabledLocale, query: { link?: string } = { link: LINK }) {
  pageLocale.current = locale;
  const element = (await CompleteProfilePage({
    searchParams: Promise.resolve(query),
  })) as ReactElement;
  return render(element, { wrapper: await intlWrapper(locale) });
}

beforeEach(() => {
  tokenRow.current = null;
  layoutProps.last = null;
  cookieJar.clear();
  cookieJar.set(privateLinkCookieName(COMPLETE_PROFILE_LINK, LINK), TOKEN);
});

describe('CompleteProfilePage refusals in Dutch', () => {
  it('says "Link niet meer geldig" without a link, word for word as before', async () => {
    tokenRow.current = row({});

    await renderPage('nl', {});

    expect(screen.getByRole('heading', { name: 'Link niet meer geldig' })).toBeInTheDocument();
    expect(screen.getByText('Deze link is niet meer geldig of bestaat niet.')).toBeInTheDocument();
  });

  it('says the same for a token that does not exist', async () => {
    await renderPage('nl');

    expect(screen.getByRole('heading', { name: 'Link niet meer geldig' })).toBeInTheDocument();
  });

  it.each([
    ['has no cookie of this link', () => cookieJar.clear()],
    [
      'holds the token of another link',
      () => cookieJar.set(privateLinkCookieName(COMPLETE_PROFILE_LINK, LINK), OTHER_TOKEN),
    ],
  ])('says the same when the browser %s', async (_case, arrange) => {
    tokenRow.current = row({});
    arrange();

    await renderPage('nl');

    expect(screen.getByRole('heading', { name: 'Link niet meer geldig' })).toBeInTheDocument();
  });

  it('refuses an expired link as before', async () => {
    tokenRow.current = row({ expires_at: PAST });

    await renderPage('nl');

    expect(screen.getByRole('heading', { name: 'Link verlopen' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Deze link is verlopen. Neem contact op met uw reisorganisatie voor een nieuwe link.',
      ),
    ).toBeInTheDocument();
  });

  it('refuses a used link as before', async () => {
    tokenRow.current = row({ used_at: PAST });

    await renderPage('nl');

    expect(screen.getByRole('heading', { name: 'Link al gebruikt' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Deze link is al gebruikt. Als u uw gegevens wilt aanpassen, neem dan contact op met uw reisorganisatie.',
      ),
    ).toBeInTheDocument();
  });

  it('refuses a booking without a main booker as before', async () => {
    tokenRow.current = row({});

    await renderPage('nl');

    expect(screen.getByRole('heading', { name: 'Gegevens niet gevonden' })).toBeInTheDocument();
    expect(
      screen.getByText('De hoofdboeker gegevens konden niet worden gevonden.'),
    ).toBeInTheDocument();
  });
});

describe.each(['en', 'ar'] as const)('CompleteProfilePage refusals in %s', (locale) => {
  it.each([
    ['invalidLink', null],
    ['expired', { expires_at: PAST }],
    ['used', { used_at: PAST }],
    ['noMainBooker', {}],
  ] as const)('translates the %s page and offers the language switcher', async (kind, override) => {
    const translate = await translatorFor(locale);
    tokenRow.current = override ? row(override) : null;

    await renderPage(locale);

    expect(
      screen.getByRole('heading', { name: translate(`public.completeProfile.page.${kind}.title`) }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(translate(`public.completeProfile.page.${kind}.message`)),
    ).toBeInTheDocument();
    expect(layoutProps.last?.showLanguageSwitcher).toBe(true);
  });
});

describe('PartialTokenHeading', () => {
  const NAMES = ['Amina Booker', 'Yassin Booker'];

  async function renderHeading(locale: EnabledLocale) {
    return render(<PartialTokenHeading names={NAMES} />, { wrapper: await intlWrapper(locale) });
  }

  it('reads as before in Dutch', async () => {
    await renderHeading('nl');

    expect(screen.getByTestId('partial-token-heading').textContent).toBe(
      'Vul de gegevens in van: Amina Booker, Yassin Booker',
    );
  });

  it('joins the names with a comma in English', async () => {
    await renderHeading('en');

    expect(screen.getByTestId('partial-token-heading').textContent).toBe(
      'Enter the details of: Amina Booker, Yassin Booker',
    );
  });

  it('joins the names with the Arabic comma and keeps each name in its own direction', async () => {
    await renderHeading('ar');

    const text = screen.getByTestId('partial-token-heading').textContent ?? '';
    expect(text).toContain('أدخل بيانات');
    expect(text).toContain('⁨Amina Booker⁩، ⁨Yassin Booker⁩');
  });
});

describe('VersionConflictNotice', () => {
  it('reads as before in Dutch', async () => {
    render(<VersionConflictNotice buttonColor="#000" />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByTestId('version-conflict-notice').textContent).toContain(
      'De boeking is gewijzigd. Laad de pagina opnieuw om verder te gaan.',
    );
    expect(screen.getByRole('button', { name: 'Pagina opnieuw laden' })).toBeInTheDocument();
  });

  it.each(['en', 'ar'] as const)('uses the catalog sentences in %s', async (locale) => {
    const translate = await translatorFor(locale);
    render(<VersionConflictNotice buttonColor="#000" />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByTestId('version-conflict-notice').textContent).toContain(
      translate('bookings.apiErrors.BOOKING_VERSION_CONFLICT'),
    );
    expect(
      screen.getByRole('button', {
        name: translate('public.completeProfile.versionConflict.reload'),
      }),
    ).toBeInTheDocument();
  });
});
