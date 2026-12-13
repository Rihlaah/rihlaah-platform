'use client';

import CaptchaChallenge from '@/components/auth/CaptchaChallenge';

import { isCodeComplete } from './secondFactorState';

import type { SecondFactorKind } from './loginTypes';
import type { CaptchaChallenge as CaptchaChallengeState } from '@/hooks/useCaptchaChallenge';

// Card #691: the code step of the sign-in. Dutch, neutral, one field.

const INPUT_CLASS =
  'w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none';
const LINK_BUTTON_CLASS =
  'text-lg-custom text-muted-text transition-colors hover:text-gray-900 focus:ring-2 focus:ring-yellow-400 focus:outline-none';
const SUBMIT_CLASS =
  'text-on-brand w-full rounded-md bg-yellow-400 px-4 py-3 font-bold transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

const KIND_TEXT: Record<
  SecondFactorKind,
  { label: string; hint: string; switchLabel: string; placeholder: string }
> = {
  code: {
    label: 'Code uit je authenticator-app',
    hint: 'Open je authenticator-app en vul de code van 6 cijfers in.',
    switchLabel: 'Gebruik een herstelcode',
    placeholder: '000000',
  },
  recovery: {
    label: 'Herstelcode',
    hint: 'Vul één van je herstelcodes in. Een herstelcode werkt maar één keer en zet tweestapsverificatie uit.',
    switchLabel: 'Gebruik de code uit je app',
    placeholder: 'XXXXX-XXXXX',
  },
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
  const text = KIND_TEXT[kind];
  return (
    <div>
      <label htmlFor="second-factor-code" className="mb-1 block text-sm font-medium text-gray-700">
        {text.label}
      </label>
      <input
        id="second-factor-code"
        type="text"
        value={code}
        onChange={(event) => onCodeChange(event.target.value)}
        placeholder={text.placeholder}
        autoComplete="one-time-code"
        inputMode={kind === 'code' ? 'numeric' : 'text'}
        autoFocus
        aria-describedby="second-factor-hint"
        className={INPUT_CLASS}
      />
      <p id="second-factor-hint" className="mt-2 text-sm text-gray-600">
        {text.hint}
      </p>
    </div>
  );
}

export function SecondFactorForm(props: SecondFactorFormProps) {
  const { kind, code, error, loading, captcha, onCodeChange, onSubmit, onSwitch, onCancel } = props;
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
        {loading ? 'Controleren...' : 'Inloggen'}
      </button>
      <div className="flex flex-col items-center gap-3">
        <button type="button" onClick={onSwitch} className={LINK_BUTTON_CLASS}>
          {KIND_TEXT[kind].switchLabel}
        </button>
        <button type="button" onClick={onCancel} className={LINK_BUTTON_CLASS}>
          Terug naar inloggen
        </button>
      </div>
    </form>
  );
}

export const RECOVERY_CODE_USED_TEXT =
  'Je hebt een herstelcode gebruikt. Tweestapsverificatie is nu uitgezet voor je account. Je kunt het opnieuw instellen bij Mijn profiel, onder Tweestapsverificatie.';

export function RecoveryCodeUsedNotice(props: { onContinue: () => void; loading: boolean }) {
  return (
    <div className="space-y-6">
      <p
        role="status"
        className="text-lg-custom rounded-md border border-yellow-300 bg-yellow-50 px-4 py-3 text-gray-800"
      >
        {RECOVERY_CODE_USED_TEXT}
      </p>
      <button
        type="button"
        onClick={props.onContinue}
        disabled={props.loading}
        className={SUBMIT_CLASS}
      >
        Doorgaan
      </button>
    </div>
  );
}
