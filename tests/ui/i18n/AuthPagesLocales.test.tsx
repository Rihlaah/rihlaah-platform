import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import NewPasswordFields from '@/components/forms/NewPasswordFields';

import { intlWrapper } from '../../stubs/intl-wrapper';

import { ExpiredView, InvalidView } from '@/app/(auth)/activeren/ActivationViews';
import ForgotPasswordPage from '@/app/(auth)/forgot-password/ForgotPasswordPage';

// Card #703: the sign-in helper pages in English and Arabic. The Dutch copy is
// covered by the page tests next to this one.

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

describe('ForgotPasswordPage', () => {
  it('speaks English', async () => {
    render(<ForgotPasswordPage />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('heading', { name: 'Forgot your password?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send reset link' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toBeInTheDocument();
  });

  it('keeps the e-mail field left-to-right in Arabic', async () => {
    render(<ForgotPasswordPage />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByPlaceholderText('البريد الإلكتروني')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('button', { name: 'إرسال رابط إعادة التعيين' })).toBeInTheDocument();
  });
});

describe('NewPasswordFields', () => {
  it('shows the password rule in Arabic with Western digits', async () => {
    render(<NewPasswordFields onChange={vi.fn()} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByText('8 أحرف على الأقل')).toBeInTheDocument();
    expect(screen.getByLabelText('كلمة المرور الجديدة')).toHaveAttribute('dir', 'ltr');
  });
});

describe('activation views', () => {
  it('explains an invalid link in English', async () => {
    render(<InvalidView />, { wrapper: await intlWrapper('en') });

    expect(screen.getByText('Invalid activation link')).toBeInTheDocument();
  });

  it('explains a revoked link in Arabic', async () => {
    const captcha = { enabled: false, canSubmit: true } as never;
    render(
      <ExpiredView
        reason="revoked"
        error={null}
        busy={false}
        captcha={captcha}
        onResend={vi.fn()}
      />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(
      screen.getByText('تم إرسال رابط تفعيل أحدث، لذلك لم يعد هذا الرابط صالحاً.'),
    ).toBeInTheDocument();
  });
});
