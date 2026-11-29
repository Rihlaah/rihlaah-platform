'use client';

import { useState } from 'react';

import { PASSWORD_RULE_TEXT } from '@/lib/activation/activation-messages';

import { ErrorBanner, PageShell, PRIMARY_BUTTON_CLASS } from './ActivationViews';
import OpenInAppCard from './OpenInAppCard';

const INPUT_CLASS =
  'w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none';

interface ActivationPasswordFormProps {
  displayName: string | null;
  error: string | null;
  busy: boolean;
  onSubmit: (password: string, confirmation: string) => void;
}

function FormHeader({ displayName }: { displayName: string | null }) {
  return (
    <>
      <div className="mb-8">
        <h2 className="mb-2 text-2xl font-bold text-gray-800">
          {displayName ? `Welkom, ${displayName}` : 'Account activeren'}
        </h2>
        <p className="text-sm text-gray-600">
          Kies een wachtwoord om je account te activeren. Daarna log je in met je e-mailadres en dit
          wachtwoord, op het web en in de app.
        </p>
      </div>
      <OpenInAppCard />
    </>
  );
}

export default function ActivationPasswordForm({
  displayName,
  error,
  busy,
  onSubmit,
}: ActivationPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit(password, confirmation);
  };

  return (
    <PageShell>
      <FormHeader displayName={displayName} />
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <ErrorBanner message={error} />
        <label className="block text-sm font-medium text-gray-700" htmlFor="activation-password">
          Nieuw wachtwoord
        </label>
        <input
          id="activation-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-describedby="activation-password-rule"
          className={INPUT_CLASS}
        />
        <p id="activation-password-rule" className="text-xs text-gray-500">
          {PASSWORD_RULE_TEXT}
        </p>
        <label className="block text-sm font-medium text-gray-700" htmlFor="activation-confirm">
          Wachtwoord bevestigen
        </label>
        <input
          id="activation-confirm"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          className={INPUT_CLASS}
        />
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON_CLASS}>
          {busy ? 'Bezig met activeren...' : 'Account activeren'}
        </button>
      </form>
    </PageShell>
  );
}
