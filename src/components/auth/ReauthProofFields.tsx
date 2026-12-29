'use client';

import { useTranslations } from 'next-intl';

import PasswordInput from '@/components/forms/PasswordInput';

import type { ReauthProofState } from '@/hooks/useReauthProof';

interface ReauthProofFieldsProps {
  idPrefix: string;
  state: ReauthProofState;
  /** A user with 2FA on may use a code instead of the password. */
  twoFactorOn: boolean;
  disabled: boolean;
}

const SWITCH_CLASS =
  'text-sm font-medium text-gray-700 underline hover:text-gray-900 focus:ring-2 focus:ring-yellow-400 focus:outline-none';
const CODE_INPUT_CLASS =
  'w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:opacity-60';

function CodeInput({
  id,
  state,
  disabled,
}: {
  id: string;
  state: ReauthProofState;
  disabled: boolean;
}) {
  const translate = useTranslations('profile.reauth');
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor={id}>
        {translate('codeLabel')}
      </label>
      <input
        id={id}
        type="text"
        dir="ltr"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={state.code}
        disabled={disabled}
        onChange={(event) => state.changeCode(event.target.value)}
        className={CODE_INPUT_CLASS}
      />
    </div>
  );
}

/** Card #691: "own password" or, with 2FA on, "2FA code" for a sensitive action. */
export default function ReauthProofFields({
  idPrefix,
  state,
  twoFactorOn,
  disabled,
}: ReauthProofFieldsProps) {
  const translate = useTranslations('profile.reauth');
  const inCodeMode = twoFactorOn && state.mode === 'code';
  return (
    <div className="space-y-2">
      {inCodeMode ? (
        <CodeInput id={`${idPrefix}-code`} state={state} disabled={disabled} />
      ) : (
        <PasswordInput
          id={`${idPrefix}-password`}
          label={translate('passwordLabel')}
          value={state.password}
          onChange={state.setPassword}
          autoComplete="current-password"
          disabled={disabled}
        />
      )}
      {twoFactorOn && (
        <button
          type="button"
          className={SWITCH_CLASS}
          onClick={() => state.switchMode(inCodeMode ? 'password' : 'code')}
        >
          {inCodeMode ? translate('usePassword') : translate('useCode')}
        </button>
      )}
    </div>
  );
}
