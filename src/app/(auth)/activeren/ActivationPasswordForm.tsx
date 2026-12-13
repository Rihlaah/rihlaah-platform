'use client';

import { useMemo, useState } from 'react';

import NewPasswordFields, { type NewPasswordValue } from '@/components/forms/NewPasswordFields';

import { ErrorBanner, PageShell, PRIMARY_BUTTON_CLASS } from './ActivationViews';

import type { PasswordProblem } from '@/lib/auth-policy/password-policy';

interface ActivationPasswordFormProps {
  displayName: string | null;
  error: string | null;
  busy: boolean;
  /** From a `weak_password` answer: the named problems, `[]` when none were named. */
  serverProblems?: PasswordProblem[] | null;
  onSubmit: (password: string) => void;
}

function FormHeader({ displayName }: { displayName: string | null }) {
  return (
    <div className="mb-8">
      <h2 className="mb-2 text-2xl font-bold text-gray-800">
        {displayName ? `Welkom, ${displayName}` : 'Account activeren'}
      </h2>
      <p className="text-sm text-gray-600">
        Kies een wachtwoord om je account te activeren. Daarna log je in met je e-mailadres en dit
        wachtwoord, op het web en in de app.
      </p>
    </div>
  );
}

export default function ActivationPasswordForm({
  displayName,
  error,
  busy,
  serverProblems = null,
  onSubmit,
}: ActivationPasswordFormProps) {
  const [value, setValue] = useState<NewPasswordValue>({ password: '', valid: false });
  const context = useMemo(() => ({ firstName: displayName }), [displayName]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (value.valid && !busy) {
      onSubmit(value.password);
    }
  };

  return (
    <PageShell>
      <FormHeader displayName={displayName} />
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <ErrorBanner message={error} />
        <NewPasswordFields
          context={context}
          serverProblems={serverProblems}
          onChange={setValue}
          disabled={busy}
          idPrefix="activation"
        />
        <button type="submit" disabled={busy || !value.valid} className={PRIMARY_BUTTON_CLASS}>
          {busy ? 'Bezig met activeren...' : 'Account activeren'}
        </button>
      </form>
    </PageShell>
  );
}
