'use client';

import { useState } from 'react';

import { requestEmailChange } from '@/lib/services/auth/flows/email-change-client';
import PasswordInput from '@/components/forms/PasswordInput';

import { AccountForm, AccountSection } from './AccountSection';

/** The same text after every 200: it never says whether the address was free. */
export const EMAIL_CHANGE_REQUESTED_NOTICE =
  'Als dit adres beschikbaar is, staat er een bevestigingsmail in de inbox van het nieuwe adres. De link is 60 minuten geldig.';

function useEmailChangeRequest() {
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await requestEmailChange(newEmail, password);
    setBusy(false);
    setPassword('');
    if (result.ok) {
      setNotice(EMAIL_CHANGE_REQUESTED_NOTICE);
      setNewEmail('');
    } else {
      setError(result.message);
    }
  };
  return { newEmail, setNewEmail, password, setPassword, busy, error, notice, submit };
}

export default function ChangeEmailSection({ currentEmail }: { currentEmail: string | null }) {
  const form = useEmailChangeRequest();
  return (
    <AccountSection
      id="change-email-heading"
      title="E-mailadres wijzigen"
      description={`Je logt in met ${currentEmail || 'je huidige e-mailadres'}. We sturen een bevestigingslink naar het nieuwe adres; pas na bevestiging verandert je inlogadres.`}
    >
      <AccountForm
        onSubmit={() => void form.submit()}
        error={form.error}
        notice={form.notice}
        submitLabel="E-mailadres wijzigen"
        busyLabel="Bezig..."
        busy={form.busy}
        canSubmit={form.newEmail.trim() !== '' && form.password !== ''}
      >
        <div>
          <label
            className="mb-1 block text-sm font-medium text-gray-700"
            htmlFor="change-email-new"
          >
            Nieuw e-mailadres
          </label>
          <input
            id="change-email-new"
            type="email"
            autoComplete="email"
            value={form.newEmail}
            disabled={form.busy}
            onChange={(event) => form.setNewEmail(event.target.value)}
            className="w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:opacity-60"
          />
        </div>
        <PasswordInput
          id="change-email-password"
          label="Je wachtwoord"
          value={form.password}
          onChange={form.setPassword}
          autoComplete="current-password"
          disabled={form.busy}
        />
      </AccountForm>
    </AccountSection>
  );
}
