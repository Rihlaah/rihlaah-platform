import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlRenderers } from '../stubs/intl-render';

import OpenAppPage from '@/app/(auth)/open-app/OpenAppPage';

vi.mock('@/components/layout/Logo', () => ({ default: () => null }));

const { render } = intlRenderers('nl');

describe('OpenAppPage (card #822)', () => {
  it.each([
    ['app.rihlaah.com', 'com.rihlaah.app://login'],
    ['staging.app.rihlaah.com', 'com.rihlaah.app.staging://login'],
    ['test.app.rihlaah.com', 'com.rihlaah.app.dev://login'],
  ])('opens the app of %s on its login screen', (host, link) => {
    render(<OpenAppPage host={host} />);

    expect(screen.getByRole('link', { name: 'Open de Rihlaah app' })).toHaveAttribute('href', link);
  });

  it('leads to both stores when the app is not installed', () => {
    render(<OpenAppPage host="app.rihlaah.com" />);

    expect(screen.getByRole('link', { name: 'App Store' })).toHaveAttribute(
      'href',
      expect.stringContaining('apps.apple.com'),
    );
    expect(screen.getByRole('link', { name: 'Google Play' })).toHaveAttribute(
      'href',
      expect.stringContaining('play.google.com'),
    );
  });
});
