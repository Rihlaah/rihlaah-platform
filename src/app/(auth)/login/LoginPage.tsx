'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { loginNoticeKey } from '@/lib/auth/session-guard';
import CaptchaChallenge from '@/components/auth/CaptchaChallenge';
import Logo from '@/components/layout/Logo';
import OrganizationSelectModal from '@/components/modals/OrganizationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';
import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';

import { INITIAL_LOGIN_STATE } from './loginTypes';
import { RecoveryCodeUsedNotice, SecondFactorForm } from './SecondFactorForm';
import { useLoginHandlers } from './useLoginHandlers';

import type { LoginState } from './loginTypes';
import type { LoginHandlers } from './useLoginHandlers';
import type { CaptchaChallenge as CaptchaChallengeState } from '@/hooks/useCaptchaChallenge';

interface LoginFormViewProps {
  state: LoginState;
  captcha: CaptchaChallengeState;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => Promise<void>;
}

function LoginMessages({ state }: { state: LoginState }) {
  return (
    <>
      {state.error && (
        <div className="text-lg-custom rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600">
          {state.error}
        </div>
      )}
    </>
  );
}

function ForgotPasswordLink() {
  const translate = useTranslations('auth.login');
  return (
    <div className="text-center">
      {/* A full page load, no next/link: PostHog decides per document and must not follow (card #819). */}
      <a
        href="/forgot-password"
        className="text-lg-custom text-muted-text transition-colors hover:text-gray-900"
      >
        {translate('forgotPassword')}
      </a>
    </div>
  );
}

function LoginFormView({
  state,
  captcha,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: LoginFormViewProps) {
  const translate = useTranslations('auth.login');
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <form onSubmit={onSubmit} className="space-y-6">
          <LoginMessages state={state} />
          <input
            type="email"
            dir="ltr"
            value={state.email}
            onChange={(event) => onEmailChange(event.target.value)}
            placeholder={translate('emailPlaceholder')}
            required
            className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
          <input
            type="password"
            dir="ltr"
            value={state.password}
            onChange={(event) => onPasswordChange(event.target.value)}
            placeholder={translate('passwordPlaceholder')}
            required
            className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
          <CaptchaChallenge captcha={captcha} />
          <button
            type="submit"
            disabled={state.loading || !captcha.canSubmit}
            className="text-on-brand w-full rounded-md bg-yellow-400 px-4 py-3 font-bold transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {state.loading ? translate('submitting') : translate('submit')}
          </button>
          <ForgotPasswordLink />
        </form>
      </div>
    </div>
  );
}

function LoginShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        {children}
      </div>
    </div>
  );
}

// A correct code was accepted: show progress until the next page opens, so the
// password form does not come back while the access checks and the redirect run.
function SigningInView() {
  const translate = useTranslations('auth.login');
  return (
    <LoginShell>
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 py-8">
        <svg
          className="h-10 w-10 animate-spin text-yellow-500"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
          />
        </svg>
        <p className="text-lg-custom text-muted-text">{translate('submitting')}</p>
      </div>
    </LoginShell>
  );
}

// The loader gives way to a message or a picker the moment one needs the user.
function isSigningIn(state: LoginState): boolean {
  const needsUser = state.error !== '' || state.showOrganizationModal || state.showRoleModal;
  return state.signingIn && !needsUser;
}

// Card #691: after the password, an account with 2FA gets the code step.
interface SecondFactorStepProps {
  state: LoginState;
  handlers: LoginHandlers;
  captcha: CaptchaChallengeState;
}

function SecondFactorStep({ state, handlers, captcha }: SecondFactorStepProps) {
  if (state.recoveryNoticeUserId) {
    return (
      <LoginShell>
        <RecoveryCodeUsedNotice
          onContinue={handlers.handleRecoveryNoticeContinue}
          loading={state.loading}
        />
      </LoginShell>
    );
  }
  return (
    <LoginShell>
      <SecondFactorForm
        kind={state.secondFactor ?? 'code'}
        code={state.secondFactorCode}
        error={state.error}
        loading={state.loading}
        captcha={captcha}
        onCodeChange={handlers.handleSecondFactorCodeChange}
        onSubmit={handlers.handleSecondFactorSubmit}
        onSwitch={handlers.handleSecondFactorSwitch}
        onCancel={handlers.handleSecondFactorCancel}
      />
    </LoginShell>
  );
}

export default function LoginPage() {
  const translate = useTranslations('auth');
  const [state, setState] = useState(INITIAL_LOGIN_STATE);
  const captcha = useCaptchaChallenge();
  const handlers = useLoginHandlers(state, setState, captcha);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error');
    const noticeKey = loginNoticeKey(code);
    if (noticeKey) {
      setState((prev) => ({ ...prev, error: translate(noticeKey) }));
    }
  }, [translate]);

  const inSecondFactorStep = state.secondFactor !== null || state.recoveryNoticeUserId !== null;

  return (
    <>
      {isSigningIn(state) && <SigningInView />}
      {!isSigningIn(state) && inSecondFactorStep && (
        <SecondFactorStep state={state} handlers={handlers} captcha={captcha} />
      )}
      {!isSigningIn(state) && !inSecondFactorStep && (
        <LoginFormView
          state={state}
          captcha={captcha}
          onEmailChange={(value) => setState((prev) => ({ ...prev, email: value }))}
          onPasswordChange={(value) => setState((prev) => ({ ...prev, password: value }))}
          onSubmit={handlers.handleLogin}
        />
      )}
      <OrganizationSelectModal
        isOpen={state.showOrganizationModal}
        organizations={state.userOrganizations}
        onSelect={handlers.handleOrganizationSelect}
        onClose={handlers.handleOrganizationClose}
      />
      <RoleSelectModal
        isOpen={state.showRoleModal}
        roles={state.userRoles}
        onSelect={handlers.handleRoleSelect}
        onClose={handlers.handleRoleClose}
      />
    </>
  );
}
