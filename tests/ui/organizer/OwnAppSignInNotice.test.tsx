import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';

import { intlWrapper } from '../../stubs/intl-wrapper';

let appName: string | null | undefined;

vi.mock('@/hooks/queries/useOwnAppName', () => ({ useOwnAppName: () => ({ data: appName }) }));

async function renderNotice(locale: 'nl' | 'en' | 'ar') {
  const wrapper = await intlWrapper(locale);
  render(<OwnAppSignInNotice organizationId="org-1" />, { wrapper });
}

beforeEach(() => {
  appName = 'Demo Travel';
});

describe('OwnAppSignInNotice', () => {
  it.each(['nl', 'en', 'ar'] as const)('names the app and isolates it in %s', async (locale) => {
    await renderNotice(locale);

    expect(screen.getByText('Demo Travel').tagName).toBe('BDI');
  });

  it('says begeleiders, never gids', async () => {
    await renderNotice('nl');

    const notice = screen.getByTestId('own-app-sign-in-notice');
    expect(notice).toHaveTextContent('Begeleiders en pelgrims van je organisatie');
    expect(notice.textContent).not.toMatch(/gids/i);
  });

  it.each([null, undefined])('shows nothing when the name is %s', async (name) => {
    appName = name;
    await renderNotice('nl');

    expect(screen.queryByTestId('own-app-sign-in-notice')).toBeNull();
  });
});
