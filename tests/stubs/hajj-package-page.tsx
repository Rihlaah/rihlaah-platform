import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import HajjPackagePage from '@/components/hajj/package/HajjPackagePage';

import {
  convertedRegistration,
  openRegistration,
  PACKAGE_ID,
  PACKAGE_TOKEN,
  type packagePerson,
} from './hajj-package';
import { intlWrapper } from './intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type {
  HajjPackageConvertedView,
  HajjPackageOpenView,
} from '@/lib/services/hajj-package/package-types';

// Card #768: the personal package page in a browser, with the public routes answered by a stand-in.

const CONTEXT = {
  season: {
    slug: 'hadj-2027',
    label: 'Hadj 2027',
    expected_start_date: '2027-05-10',
    max_persons: 4,
  },
  organization: { name: 'Acme Reizen', email: 'info@acme.test', phone: '020 123 45 67' },
};

export const STORAGE_KEY = 'rihlaah-hajj-package:acme/hadj-2027';

export function openView(
  overrides: Parameters<typeof openRegistration>[0] = {},
): HajjPackageOpenView {
  const state = openRegistration(overrides);
  return {
    ...CONTEXT,
    state: 'open',
    registration: state.registration,
    persons: state.persons as ReturnType<typeof packagePerson>[],
    packages: state.packages,
    missing: state.missing ?? [],
  };
}

/** Card #830: step 2, asked for and not saved yet. */
export function detailsView(overrides: Parameters<typeof openView>[0] = {}): HajjPackageOpenView {
  const reported = {
    status: 'package_bought' as const,
    step: 'details' as const,
    package_id: PACKAGE_ID,
    package_reported_at: '2026-12-20T09:00:00+00:00',
    details_requested_at: '2026-12-22T09:00:00+00:00',
  };
  return openView({
    missing: [],
    ...overrides,
    registration: { ...reported, ...overrides.registration },
  });
}

export function convertedView(): HajjPackageConvertedView {
  const { registration_number, trip } = convertedRegistration();
  return { ...CONTEXT, state: 'converted', registration_number, trip };
}

type Answer = { status?: number; body: unknown };
export type RouteName = 'open' | 'report' | 'save' | 'no-package' | 'upload';

/** The public routes. `answers` may be changed during a test. */
export function fakePackageApi(initial: unknown = openView()) {
  const answers: Record<RouteName, Answer> = {
    open: { body: initial },
    report: { body: detailsView({ registration: { step: 'choice', details_requested_at: null } }) },
    save: { body: detailsView() },
    'no-package': { body: openView({ registration: { status: 'no_package' } }) },
    upload: { body: { path: 'main/passport_1.jpg' } },
  };
  const fetchMock = vi.fn(async (url: string, _init: RequestInit) => {
    const answer = answers[url.split('/').at(-1) as RouteName];
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    answers,
    fetch: fetchMock,
    callsOf(name: RouteName) {
      return fetchMock.mock.calls.filter(([url]) => url.endsWith(`/${name}`));
    },
    /** The JSON body of the last call of a route. */
    bodyOf(name: RouteName) {
      return JSON.parse(this.callsOf(name).at(-1)![1].body as string);
    },
  };
}

interface RenderOptions {
  locale?: EnabledLocale;
  isDemoTravel?: boolean;
  isCelebrity?: boolean;
  address?: string;
}

export async function renderPackagePage(options: RenderOptions = {}) {
  window.history.replaceState(
    null,
    '',
    options.address ?? `/hadj/acme/hadj-2027/pakket?token=${PACKAGE_TOKEN}`,
  );
  const view = render(
    <HajjPackagePage
      orgSlug="acme"
      seasonSlug="hadj-2027"
      organization={CONTEXT.organization}
      isDemoTravel={options.isDemoTravel ?? false}
      isCelebrity={options.isCelebrity ?? false}
    />,
    { wrapper: await intlWrapper(options.locale ?? 'nl') },
  );
  return view;
}

/** Waits until the loading text is gone. */
export async function loaded() {
  await screen.findByRole('heading', { level: 1 });
}
