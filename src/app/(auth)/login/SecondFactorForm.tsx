'use client';

import { useTranslations } from 'next-intl';

import CaptchaChallenge from '@/components/auth/CaptchaChallenge';

import { isCodeComplete } from './secondFactorState';

import type { SecondFactorKind } from './loginTypes';
import type { CaptchaChallenge as CaptchaChallengeState } from '@/hooks/useCaptchaChallenge';

// Card #691: the code step of the sign-in. Neutral text, one field.

const INPUT_CLASS =
  'w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none';
const LINK_BUTTON_CLASS =
  'text-lg-custom text-muted-text transition-colors hover:text-gray-900 focus:ring-2 focus:ring-yellow-400 focus:outline-none';
const SUBMIT_CLASS =
  'text-on-brand w-full rounded-md bg-yellow-400 px-4 py-3 font-bold transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

// The placeholders show the shape of a code, not words: they are not translated.
const CODE_PLACEHOLDERS: Record<SecondFactorKind, string> = {
  code: '000000',
  recovery: 'XXXXX-XXXXX',
};

interface SecondFactorFormProps {
  kind: SecondFactorKind;
  code: string;
  error: string;
  loading: boolean;
  captcha: CaptchaChallengeState;
  onCodeChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
  onSwitch: () => void;
  onCancel: () => void;
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="text-lg-custom rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600"
    >
      {message}
    </div>
  );
}

interface CodeFieldProps {
  kind: SecondFactorKind;
  code: string;
  onCodeChange: (value: string) => void;
}

function SecondFactorCodeField({ kind, code, onCodeChange }: CodeFieldProps) {
  const translate = useTranslations(`auth.secondFactor.${kind}`);
  return (
    <div>
      <label htmlFor="second-factor-code" className="mb-1 block text-sm font-medium text-gray-700">
        {translate('label')}
      </label>
      <input
        id="second-factor-code"
        type="text"
        dir="ltr"
        value={code}
        onChange={(event) => onCodeChange(event.target.value)}
        placeholder={CODE_PLACEHOLDERS[kind]}
        autoComplete="one-time-code"
        inputMode={kind === 'code' ? 'numeric' : 'text'}
        autoFocus
        aria-describedby="second-factor-hint"
        className={INPUT_CLASS}
      />
      <p id="second-factor-hint" className="mt-2 text-sm text-gray-600">
        {translate('hint')}
      </p>
    </div>
  );
}

export function SecondFactorForm(props: SecondFactorFormProps) {
  const { kind, code, error, loading, captcha, onCodeChange, onSubmit, onSwitch, onCancel } = props;
  const translate = useTranslations('auth');
  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {error && <ErrorAlert message={error} />}
      <SecondFactorCodeField kind={kind} code={code} onCodeChange={onCodeChange} />
      <CaptchaChallenge captcha={captcha} />
      <button
        type="submit"
        disabled={loading || !isCodeComplete(kind, code) || !captcha.canSubmit}
        className={SUBMIT_CLASS}
      >
        {loading ? translate('secondFactor.checking') : translate('login.submit')}
      </button>
      <div className="flex flex-col items-center gap-3">
        <button type="button" onClick={onSwitch} className={LINK_BUTTON_CLASS}>
          {translate(`secondFactor.${kind}.switch`)}
        </button>
        <button type="button" onClick={onCancel} className={LINK_BUTTON_CLASS}>
          {translate('login.backToLogin')}
        </button>
      </div>
    </form>
  );
}

export function RecoveryCodeUsedNotice(props: { onContinue: () => void; loading: boolean }) {
  const translate = useTranslations('auth.secondFactor');
  const translateCommon = useTranslations('common.actions');
  return (
    <div className="space-y-6">
      <p
        role="status"
        className="text-lg-custom rounded-md border border-yellow-300 bg-yellow-50 px-4 py-3 text-gray-800"
      >
        {translate('recoveryUsed')}
      </p>
      <button
        type="button"
        onClick={props.onContinue}
        disabled={props.loading}
        className={SUBMIT_CLASS}
      >
        {translateCommon('continue')}
      </button>
    </div>
  );
}
