import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { intlWrapper } from '../stubs/intl-wrapper';

import LoginPage from '@/app/(auth)/login/LoginPage';

// Card #819 (W-L6): PostHog decides once per document. Only a full page load keeps a recording
// that runs on the login page off the account pages.

vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href} data-client-navigation>
      {children}
    </a>
  ),
}));
vi.mock('@/app/(auth)/login/useLoginHandlers', () => ({ useLoginHandlers: () => ({}) }));

it('opens the forgot-password page with a full page load', async () => {
  render(<LoginPage />, { wrapper: await intlWrapper('nl') });

  const link = screen.getByRole('link', { name: 'Wachtwoord vergeten?' });
  expect(link).toHaveAttribute('href', '/forgot-password');
  expect(link).not.toHaveAttribute('data-client-navigation');
});
