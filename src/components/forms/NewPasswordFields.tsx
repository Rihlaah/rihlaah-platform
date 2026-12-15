'use client';

import { useTranslations } from 'next-intl';

import {
  parseServerProblems,
  passwordProblemKey,
  passwordProblemValues,
  WEAK_PASSWORD_FALLBACK_KEY,
} from '@/lib/auth-policy/password-messages';
import {
  type NewPasswordValue,
  useDismissOnEdit,
  useNewPasswordForm,
} from '@/hooks/useNewPasswordForm';
import { usePasswordStrength } from '@/hooks/usePasswordStrength';

import PasswordChecklist from './PasswordChecklist';
import PasswordInput from './PasswordInput';
import PasswordStrengthMeter from './PasswordStrengthMeter';

import type { PasswordProblem } from '@/lib/auth-policy/password-policy';
import type { PasswordContext } from '@/lib/auth-policy/password-strength';

export type { NewPasswordValue };

const NO_CONTEXT: PasswordContext = {};

export interface NewPasswordFieldsProps {
  /** What the page knows about the person; only the strength advice uses it. */
  context?: PasswordContext;
  /** From a `weak_password` answer: the named problems, `[]` when none were named, null for no answer. */
  serverProblems?: readonly PasswordProblem[] | null;
  onChange: (value: NewPasswordValue) => void;
  disabled?: boolean;
  idPrefix?: string;
}

function ServerProblems({ problems }: { problems: readonly PasswordProblem[] }) {
  const translate = useTranslations('auth');
  const lines = problems.length
    ? problems.map((problem) =>
        translate(passwordProblemKey(problem), passwordProblemValues(problem)),
      )
    : [translate(WEAK_PASSWORD_FALLBACK_KEY)];
  return (
    <ul
      role="alert"
      data-testid="password-server-problems"
      className="space-y-1 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
    >
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

function MismatchNotice({ id, visible }: { id: string; visible: boolean }) {
  const translate = useTranslations('auth.passwordPolicy');
  if (!visible) {
    return null;
  }
  return (
    <p id={id} role="alert" className="text-xs text-red-600">
      {translate('mismatch')}
    </p>
  );
}

/** Two password fields with a live checklist and server problems. */
export default function NewPasswordFields({
  context = NO_CONTEXT,
  serverProblems = null,
  onChange,
  disabled = false,
  idPrefix = 'new-password',
}: NewPasswordFieldsProps) {
  const translate = useTranslations('auth.passwordPolicy');
  const form = useNewPasswordForm(onChange);
  const score = usePasswordStrength(form.password, context);
  const mismatchId = `${idPrefix}-mismatch`;
  const mismatch = form.confirmation !== '' && !form.state.matches;
  const { shown, dismissOnEdit } = useDismissOnEdit(serverProblems);
  return (
    <div className="space-y-4">
      {shown && <ServerProblems problems={parseServerProblems(shown)} />}
      <PasswordInput
        id={`${idPrefix}-password`}
        label={translate('newPassword')}
        value={form.password}
        onChange={dismissOnEdit(form.setPassword)}
        describedBy={`${idPrefix}-checklist`}
        disabled={disabled}
      />
      <PasswordStrengthMeter score={score} typing={form.password !== ''} />
      <PasswordChecklist id={`${idPrefix}-checklist`} items={form.state.checklist} />
      <PasswordInput
        id={`${idPrefix}-confirm`}
        label={translate('confirmPassword')}
        value={form.confirmation}
        onChange={dismissOnEdit(form.setConfirmation)}
        describedBy={mismatch ? mismatchId : undefined}
        invalid={mismatch}
        disabled={disabled}
      />
      <MismatchNotice id={mismatchId} visible={mismatch} />
    </div>
  );
}
