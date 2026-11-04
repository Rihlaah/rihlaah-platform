import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('AppVersionFooter', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('shows the build-time version and build', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '1.0.0');
    vi.stubEnv('NEXT_PUBLIC_APP_BUILD', 'a1b2c3d');
    const { default: AppVersionFooter } = await import('@/components/layout/AppVersionFooter');
    render(<AppVersionFooter />);
    expect(screen.getByText('Versie 1.0.0 · build a1b2c3d')).toBeInTheDocument();
  });

  it('keeps AA contrast on the light and the dark page background', async () => {
    const { default: AppVersionFooter } = await import('@/components/layout/AppVersionFooter');
    render(<AppVersionFooter />);
    const footer = screen.getByText(/Versie/);
    expect(footer).toHaveClass('text-gray-600');
    expect(footer).toHaveClass('dark:text-gray-400');
  });
});
