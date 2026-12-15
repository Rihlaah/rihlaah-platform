'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buildAppLoginLink } from '@/lib/activation/activation-app-link';
import CaptchaChallenge from '@/components/auth/CaptchaChallenge';
import Logo from '@/components/layout/Logo';

import type { CaptchaChallenge as CaptchaChallengeState } from '@/hooks/useCaptchaChallenge';

export const PRIMARY_BUTTON_CLASS =
  'block w-full rounded-md bg-yellow-400 px-4 py-3 text-center font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md" data-testid="activation-page">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div
      role="alert"
      className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
    >
      {message}
    </div>
  );
}

/** An e-mail address inside translated text: always left-to-right. */
function renderIsolatedLtr(chunks: React.ReactNode) {
  return <bdi dir="ltr">{chunks}</bdi>;
}

function LoginLink() {
  const translate = useTranslations('auth.activation');
  return (
    <Link href="/login" className={PRIMARY_BUTTON_CLASS}>
      {translate('loginWeb')}
    </Link>
  );
}

function AppLoginHint() {
  const translate = useTranslations('auth.activation');
  return <p className="mt-4 text-center text-sm text-gray-600">{translate('appLoginHint')}</p>;
}

// Pilgrims and guides have no web access (card #656): they finish in the app.
// A tapped link: iOS refuses a custom-scheme redirect without a user gesture.
function OpenAppLogin() {
  const translate = useTranslations('auth.activation');
  return (
    <>
      <a href={buildAppLoginLink(window.location.host)} className={PRIMARY_BUTTON_CLASS}>
        {translate('openApp')}
      </a>
      <p className="mt-4 text-center text-sm text-gray-600">{translate('openAppLoginHint')}</p>
    </>
  );
}

function NextStep({ appOnly }: { appOnly: boolean | null }) {
  if (appOnly === true) {
    return <OpenAppLogin />;
  }
  return (
    <>
      <LoginLink />
      <AppLoginHint />
    </>
  );
}

export function LoadingView() {
  const translate = useTranslations('common.status');
  return (
    <PageShell>
      <p className="text-center text-gray-500">{translate('loading')}</p>
    </PageShell>
  );
}

export function SuccessView({ email, appOnly }: { email: string | null; appOnly: boolean | null }) {
  const translate = useTranslations('auth.activation');
  return (
    <PageShell>
      <div className="mb-8 rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-700">
        <h2 className="mb-2 text-xl font-semibold">{translate('successTitle')}</h2>
        <p className="text-sm">
          {email
            ? translate.rich('successBodyWithEmail', { email, ltr: renderIsolatedLtr })
            : translate('successBody')}
        </p>
      </div>
      <NextStep appOnly={appOnly} />
    </PageShell>
  );
}

export function UsedView({ appOnly }: { appOnly: boolean | null }) {
  const translate = useTranslations('auth.activation');
  return (
    <PageShell>
      <div className="mb-8 rounded-md border border-blue-200 bg-blue-50 px-6 py-4 text-center text-blue-800">
        <h2 className="mb-2 text-xl font-semibold">{translate('usedTitle')}</h2>
        <p className="text-sm">{translate('usedBody')}</p>
      </div>
      <NextStep appOnly={appOnly} />
    </PageShell>
  );
}

export function InvalidView() {
  const translate = useTranslations('auth.activation');
  return (
    <PageShell>
      <div className="rounded-md border border-red-200 bg-red-50 px-6 py-4 text-center text-red-600">
        <h2 className="mb-2 text-xl font-semibold">{translate('invalidTitle')}</h2>
        <p className="text-sm">{translate('invalidBody')}</p>
      </div>
    </PageShell>
  );
}

export function UnavailableView({ messageKey }: { messageKey: string }) {
  const translate = useTranslations();
  return (
    <PageShell>
      <ErrorBanner message={translate(`auth.${messageKey}`)} />
      <button
        type="button"
        onClick={() => window.location.reload()}
        className={PRIMARY_BUTTON_CLASS}
      >
        {translate('common.actions.retry')}
      </button>
    </PageShell>
  );
}

interface ExpiredViewProps {
  reason: 'expired' | 'revoked';
  error: string | null;
  busy: boolean;
  captcha: CaptchaChallengeState;
  onResend: () => void;
}

export function ExpiredView({ reason, error, busy, captcha, onResend }: ExpiredViewProps) {
  const translate = useTranslations();
  return (
    <PageShell>
      <div className="mb-8 rounded-md border border-yellow-200 bg-yellow-50 px-6 py-4 text-center text-gray-800">
        <h2 className="mb-2 text-xl font-semibold">{translate('auth.linkPage.unusableTitle')}</h2>
        <p className="text-sm">
          {translate(
            reason === 'revoked'
              ? 'auth.activation.expiredRevoked'
              : 'auth.activation.expiredExpired',
          )}
        </p>
      </div>
      <ErrorBanner message={error} />
      <div className="mb-4">
        <CaptchaChallenge captcha={captcha} />
      </div>
      <button
        type="button"
        onClick={onResend}
        disabled={busy || !captcha.canSubmit}
        className={PRIMARY_BUTTON_CLASS}
      >
        {busy ? translate('common.status.busy') : translate('auth.activation.resend')}
      </button>
    </PageShell>
  );
}

export function ResentView() {
  const translate = useTranslations('auth.activation');
  return (
    <PageShell>
      <div className="rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-700">
        <h2 className="mb-2 text-xl font-semibold">{translate('resentTitle')}</h2>
        <p className="text-sm">{translate('resentBody')}</p>
      </div>
    </PageShell>
  );
}
