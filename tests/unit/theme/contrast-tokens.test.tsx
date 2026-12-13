import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Logo from '@/components/layout/Logo';
import PageTitle from '@/components/layout/PageTitle';

import { intlWrapper } from '../../stubs/intl-wrapper';

import LoginPage from '@/app/(auth)/login/LoginPage';

vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

vi.mock('@/app/(auth)/login/useLoginHandlers', () => ({
  useLoginHandlers: () => ({
    handleLogin: vi.fn(),
    handleOrganizationSelect: vi.fn(),
    handleOrganizationClose: vi.fn(),
    handleRoleSelect: vi.fn(),
    handleRoleClose: vi.fn(),
  }),
}));

const GLOBALS_CSS = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

describe('WCAG AA colour tokens (card #317)', () => {
  it.each(['--color-brand-text', '--color-on-brand', '--color-title', '--color-muted-text'])(
    'globals.css defines the %s theme token',
    (token) => {
      expect(GLOBALS_CSS).toContain(`${token}:`);
    },
  );

  it('defines --color-brand-text as the admin brand brown #a65f00', () => {
    expect(GLOBALS_CSS).toContain('--color-brand-text: #a65f00;');
  });

  it('defines --color-title as the brand yellow #f4b201 (product decision, PR #769)', () => {
    expect(GLOBALS_CSS).toContain('--color-title: #f4b201;');
  });

  it('renders page titles through the title token, not a hard-coded colour', () => {
    render(<PageTitle title="Dashboard" />);

    const heading = screen.getByRole('heading', { name: 'Dashboard' });
    expect(heading).toHaveClass('text-title');
    expect(heading.className).not.toContain('F4B201');
  });

  it('renders the logo tagline with the muted text token', () => {
    render(<Logo />);

    expect(screen.getByText('YOUR RIHLAH, GUIDED WITH SAKINAH')).toHaveClass('text-muted-text');
  });

  it('renders the login button with dark text on the brand yellow', async () => {
    render(<LoginPage />, { wrapper: await intlWrapper('nl') });

    const button = screen.getByRole('button', { name: 'Inloggen' });
    expect(button).toHaveClass('bg-yellow-400', 'text-on-brand');
    expect(button).not.toHaveClass('text-white');
  });

  it('renders the forgotten-password link with the muted text token', async () => {
    render(<LoginPage />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByRole('link', { name: 'Wachtwoord vergeten?' })).toHaveClass(
      'text-muted-text',
    );
  });
});
