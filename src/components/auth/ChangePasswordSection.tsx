'use client';

import { useState } from 'react';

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
      showAccountSuccessToast('Je wachtwoord is gewijzigd.');
      setState((previous) => ({ ...INITIAL_STATE, fieldsKey: previous.fieldsKey + 1 }));
    } else if (result.errorCode === 'weak_password') {
      patch({ busy: false, problems: result.problems ?? [] });
    } else {
      patch({ busy: false, error: result.message });
    }
  };
  return { state, patch, submit };
}

export default function ChangePasswordSection({ context }: { context: PasswordContext }) {
  const { state, patch, submit } = usePasswordChange();
  return (
    <AccountSection
      id="change-password-heading"
      title="Wachtwoord wijzigen"
      description="Kies een nieuw wachtwoord. Je blijft ingelogd op dit apparaat; op andere apparaten log je opnieuw in."
    >
      <AccountForm
        onSubmit={() => void submit()}
        error={state.error}
        submitLabel="Wachtwoord wijzigen"
        busyLabel="Wachtwoord wijzigen..."
        busy={state.busy}
        canSubmit={state.current !== '' && state.value.valid}
      >
        <PasswordInput
          id="change-password-current"
          label="Huidig wachtwoord"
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
