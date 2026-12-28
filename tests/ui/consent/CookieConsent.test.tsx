import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { applyTagConsent } from '@/lib/analytics/tag-consent';
import { CONSENT_COOKIE, readAnalyticsConsent } from '@/lib/consent/analytics-consent';
import { applyVisitorConsent } from '@/lib/observability/posthog/posthog-client';
import CookieConsent from '@/components/consent/CookieConsent';

import { intlWrapper } from '../../stubs/intl-wrapper';

const location = vi.hoisted(() => ({ pathname: '/acme/umrah' }));

vi.mock('next/navigation', () => ({ usePathname: () => location.pathname }));
vi.mock('@/lib/analytics/tag-consent', () => ({ applyTagConsent: vi.fn() }));
vi.mock('@/lib/observability/posthog/posthog-client', () => ({ applyVisitorConsent: vi.fn() }));

const renderBanner = async (locale: 'nl' | 'en' | 'ar' = 'nl') =>
  render(<CookieConsent />, { wrapper: await intlWrapper(locale) });

const button = (name: string) => screen.getByRole('button', { name });

describe('CookieConsent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
    location.pathname = '/acme/umrah';
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    document.cookie = `${CONSENT_COOKIE}=; path=/; max-age=0`;
  });

  it('asks with two equally prominent buttons and links to the privacy policy', async () => {
    await renderBanner();

    expect(button('Accepteren').className).toBe(button('Weigeren').className);
    expect(screen.getByRole('link', { name: 'Privacybeleid' })).toHaveAttribute(
      'href',
      'https://rihlaah.com/privacy',
    );
  });

  it.each([
    ['Accepteren', 'accepted'],
    ['Weigeren', 'rejected'],
  ])('stores and applies %s, and closes', async (name, choice) => {
    await renderBanner();

    fireEvent.click(button(name));

    expect(readAnalyticsConsent()).toBe(choice);
    expect(applyVisitorConsent).toHaveBeenCalledWith(choice);
    expect(applyTagConsent).toHaveBeenCalledWith(choice);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('does not ask again, and lets the visitor change the choice', async () => {
    document.cookie = `${CONSENT_COOKIE}=accepted; path=/`;
    await renderBanner();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();

    fireEvent.click(button('Cookie-instellingen'));
    fireEvent.click(button('Weigeren'));

    expect(readAnalyticsConsent()).toBe('rejected');
  });

  it.each(['/hadj/acme/2027/pakket', '/hadj/2027/pakket'])(
    'stays away from the personal page %s',
    async (pathname) => {
      location.pathname = pathname;

      const { container } = await renderBanner();

      expect(container).toBeEmptyDOMElement();
    },
  );

  it('shows nothing without a PostHog key', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');

    const { container } = await renderBanner();

    expect(container).toBeEmptyDOMElement();
  });

  it('shows no settings link without a PostHog key, also after an earlier choice', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');
    document.cookie = `${CONSENT_COOKIE}=accepted; path=/`;

    const { container } = await renderBanner();

    expect(container).toBeEmptyDOMElement();
  });

  it.each(['en', 'ar'] as const)('is translated (%s)', async (locale) => {
    await renderBanner(locale);

    expect(screen.getByRole('region').textContent).not.toMatch(/Accepteren|consent\./);
  });
});
