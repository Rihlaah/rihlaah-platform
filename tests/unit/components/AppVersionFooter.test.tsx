import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

describe('AppVersionFooter', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('shows the build-time version and build', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION_LABEL', '1.0.0');
    vi.stubEnv('NEXT_PUBLIC_APP_BUILD', 'a1b2c3d');
    const { default: AppVersionFooter } = await import('@/components/layout/AppVersionFooter');
    render(<AppVersionFooter />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByText('Versie 1.0.0 · build a1b2c3d')).toBeInTheDocument();
  });

  it.each([
    ['nl', '1.5.0-dev', 'Versie 1.5.0-dev · build a1b2c3d'],
    ['nl', '1.5.0-rc', 'Versie 1.5.0-rc · build a1b2c3d'],
    ['en', '1.5.0-dev', 'Version 1.5.0-dev · build a1b2c3d'],
    ['ar', '1.5.0-rc', 'الإصدار \u20681.5.0-rc\u2069 · البناء \u2068a1b2c3d\u2069'],
  ] as const)('shows the release channel in %s for %s', async (locale, versionLabel, expected) => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION_LABEL', versionLabel);
    vi.stubEnv('NEXT_PUBLIC_APP_BUILD', 'a1b2c3d');
    const { default: AppVersionFooter } = await import('@/components/layout/AppVersionFooter');
    render(<AppVersionFooter />, { wrapper: await intlWrapper(locale) });
    expect(screen.getByText(expected)).toBeInTheDocument();
  });

  it.each([
    ['en', 'Version 1.0.0 · build a1b2c3d'],
    ['ar', 'الإصدار \u20681.0.0\u2069 · البناء \u2068a1b2c3d\u2069'],
  ] as const)('speaks %s with the version and build isolated', async (locale, expected) => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION_LABEL', '1.0.0');
    vi.stubEnv('NEXT_PUBLIC_APP_BUILD', 'a1b2c3d');
    const { default: AppVersionFooter } = await import('@/components/layout/AppVersionFooter');
    render(<AppVersionFooter />, { wrapper: await intlWrapper(locale) });
    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});
