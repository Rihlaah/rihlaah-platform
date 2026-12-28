'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import { changePassword } from '@/lib/services/auth/flows/own-password-client';
import NewPasswordFields, { type NewPasswordValue } from '@/components/forms/NewPasswordFields';
import PasswordInput from '@/components/forms/PasswordInput';

import { AccountForm, AccountSection } from './AccountSection';
import { showAccountSuccessToast } from './AccountToasts';

import type { PasswordProblem } from '@/lib/auth-policy/password-policy';
import type { PasswordContext } from '@/lib/auth-policy/password-strength';

const EMPTY_VALUE: NewPasswordValue = { password: '', valid: false };

interface PasswordChangeState {
  current: string;
  value: NewPasswordValue;
  busy: boolean;
  error: string | null;
  problems: PasswordProblem[] | null;
  /** Changing it remounts the new-password fields, which empties them. */
  fieldsKey: number;
}

const INITIAL_STATE: PasswordChangeState = {
  current: '',
  value: EMPTY_VALUE,
  busy: false,
  error: null,
  problems: null,
  fieldsKey: 0,
};

function usePasswordChange() {
  const translateAuth = useTranslations('auth');
  const translateProfile = useTranslations('profile');
  const [state, setState] = useState(INITIAL_STATE);
  const patch = (changes: Partial<PasswordChangeState>) =>
    setState((previous) => ({ ...previous, ...changes }));

  const submit = async () => {
    patch({ busy: true, error: null, problems: null });
    const result = await changePassword({
      currentPassword: state.current,
      newPassword: state.value.password,
    });
    if (result.ok) {
      showAccountSuccessToast(translateProfile('password.changed'));
      setState((previous) => ({ ...INITIAL_STATE, fieldsKey: previous.fieldsKey + 1 }));
    } else if (result.errorCode === 'weak_password') {
      patch({ busy: false, problems: result.problems ?? [] });
    } else {
      patch({ busy: false, error: flowFailureText(translateAuth, result) });
    }
  };
  return { state, patch, submit };
}

export default function ChangePasswordSection({ context }: { context: PasswordContext }) {
  const { state, patch, submit } = usePasswordChange();
  const translate = useTranslations('profile.password');
  return (
    <AccountSection
      id="change-password-heading"
      title={translate('title')}
      description={translate('description')}
    >
      <AccountForm
        onSubmit={() => void submit()}
        error={state.error}
        submitLabel={translate('submit')}
        busyLabel={translate('busy')}
        busy={state.busy}
        canSubmit={state.current !== '' && state.value.valid}
      >
        <PasswordInput
          id="change-password-current"
          label={translate('current')}
          value={state.current}
          onChange={(current) => patch({ current, error: null })}
          autoComplete="current-password"
          disabled={state.busy}
        />
        <NewPasswordFields
          key={state.fieldsKey}
          idPrefix="change-password-new"
          context={context}
          serverProblems={state.problems}
          onChange={(value) => patch({ value })}
          disabled={state.busy}
        />
      </AccountForm>
    </AccountSection>
  );
}
