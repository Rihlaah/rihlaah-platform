'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import { requestPasswordReset } from '@/lib/services/auth/flows/password-reset-client';
import CaptchaChallenge from '@/components/auth/CaptchaChallenge';
import Logo from '@/components/layout/Logo';
import {
  type CaptchaChallenge as CaptchaChallengeState,
  useCaptchaChallenge,
} from '@/hooks/useCaptchaChallenge';

function PageHeader({ subtitle }: { subtitle: string }) {
  const translate = useTranslations('auth.forgotPassword');
  return (
    <div className="sm:mx-auto sm:w-full sm:max-w-md">
      <div className="flex justify-center">
        <Logo size="2xl" showTagline={false} />
      </div>
      <h2 className="mt-6 text-center text-3xl font-extrabold" style={{ color: '#393e45' }}>
        {translate('title')}
      </h2>
      <p className="mt-2 text-center text-base text-gray-600">{subtitle}</p>
    </div>
  );
}

function BackToLoginLink() {
  const translate = useTranslations('auth.login');
  return (
    <div className="mt-6 text-center">
      <Link
        href="/login"
        className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
      >
        {translate('backToLogin')}
      </Link>
    </div>
  );
}

function SuccessView({ email }: { email: string }) {
  const translate = useTranslations('auth.forgotPassword');
  return (
    <div className="flex min-h-screen flex-col justify-center bg-gray-50 py-12 sm:px-6 lg:px-8">
      <PageHeader subtitle={translate('sentSubtitle')} />
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white px-4 py-8 shadow sm:rounded-lg sm:px-10">
          <div className="rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-600">
            <h2 className="mb-2 font-semibold">{translate('sentTitle')}</h2>
            <p className="mb-4 text-sm">
              {translate.rich('sentBody', {
                ltr: (chunks) => (
                  <strong>
                    <bdi dir="ltr">{chunks}</bdi>
                  </strong>
                ),
                email,
              })}
            </p>
            <p className="text-sm">{translate('sentHint')}</p>
          </div>
          <BackToLoginLink />
        </div>
      </div>
    </div>
  );
}

interface ResetFormViewProps {
  captcha: CaptchaChallengeState;
  email: string;
  error: string;
  loading: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => Promise<void>;
}

function ResetFormView(props: ResetFormViewProps) {
  const { captcha, email, error, loading, onEmailChange, onSubmit } = props;
  const translate = useTranslations('auth');
  return (
    <div className="flex min-h-screen flex-col justify-center bg-gray-50 py-12 sm:px-6 lg:px-8">
      <PageHeader subtitle={translate('forgotPassword.subtitle')} />
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white px-4 py-8 shadow sm:rounded-lg sm:px-10">
          <form onSubmit={onSubmit} className="space-y-6">
            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(event) => onEmailChange(event.target.value)}
              placeholder={translate('login.emailPlaceholder')}
              required
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <CaptchaChallenge captcha={captcha} />
            <button
              type="submit"
              disabled={loading || !captcha.canSubmit}
              className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-white transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? translate('forgotPassword.submitting')
                : translate('forgotPassword.submit')}
            </button>
          </form>
          <BackToLoginLink />
        </div>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  const translate = useTranslations('auth');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const captcha = useCaptchaChallenge();

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!captcha.canSubmit) {
      return;
    }
    const sentToken = captcha.token;
    setLoading(true);
    setError('');

    const result = await requestPasswordReset(email, sentToken);
    if (result.ok) {
      setSuccess(true);
    } else {
      const shownByWidget = captcha.settle(result, sentToken) && captcha.enabled;
      setError(shownByWidget ? '' : flowFailureText(translate, result));
    }
    setLoading(false);
  };

  if (success) {
    return <SuccessView email={email} />;
  }

  return (
    <ResetFormView
      captcha={captcha}
      email={email}
      error={error}
      loading={loading}
      onEmailChange={setEmail}
      onSubmit={handleResetPassword}
    />
  );
}
