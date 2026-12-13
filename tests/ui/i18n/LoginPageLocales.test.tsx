import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import LoginPage from '@/app/(auth)/login/LoginPage';

// Card #703: the login page is the reference conversion of an auth page. Dutch
// stays word for word; e-mail and password fields stay left-to-right in Arabic.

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

describe('LoginPage in every language', () => {
  it('keeps the Dutch copy', async () => {
    render(<LoginPage />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByPlaceholderText('E-mailadres')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Wachtwoord')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inloggen' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wachtwoord vergeten?' })).toBeInTheDocument();
  });

  it('speaks English', async () => {
    render(<LoginPage />, { wrapper: await intlWrapper('en') });

    expect(screen.getByPlaceholderText('Email address')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toBeInTheDocument();
  });

  it('speaks Arabic with left-to-right credential fields', async () => {
    render(<LoginPage />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('button', { name: 'تسجيل الدخول' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('البريد الإلكتروني')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByPlaceholderText('كلمة المرور')).toHaveAttribute('dir', 'ltr');
  });
});
