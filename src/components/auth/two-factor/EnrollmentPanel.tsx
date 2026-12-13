'use client';

import { useState } from 'react';

import { FormErrorBanner, PrimaryButton } from '../AuthFormParts';

import type { Enrollment } from '@/lib/services/auth/flows/mfa-client';

// Card #691 / GoTrue: turning 2FA on ends the sessions without 2FA, also the
// one of the Rihlaah app. Said plainly, before the user starts.
export const SESSIONS_WARNING =
  'Let op: zodra je tweestapsverificatie aanzet, worden je andere sessies zonder 2FA beëindigd. Gebruik je Rihlaah ook als begeleider in de app, dan word je daar uitgelogd en moet je opnieuw inloggen in de app. Dit geldt ook elke keer dat je op het platform met een code inlogt. In de app log je gewoon in met je wachtwoord; de app vraagt geen code.';

const CODE_LENGTH = 6;
const INPUT_CLASS =
  'w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:opacity-60';

interface EnrollmentPanelProps {
  enrollment: Enrollment;
  busy: boolean;
  error: string | null;
  onSubmit: (code: string) => void;
  onCancel: () => void;
}

function EnrollmentInstructions({ enrollment }: { enrollment: Enrollment }) {
  return (
    <>
      <p
        role="note"
        className="rounded-md border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-gray-800"
      >
        {SESSIONS_WARNING}
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-700">
        <li>Open een authenticator-app, zoals Google Authenticator of Microsoft Authenticator.</li>
        <li>Scan de QR-code, of vul de sleutel hieronder in.</li>
        <li>Vul de code van 6 cijfers in die de app laat zien.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URI from GoTrue */}
      <img src={enrollment.qrCode} alt="QR-code voor je authenticator-app" className="h-48 w-48" />
      <p className="text-sm text-gray-700">
        Lukt scannen niet? Vul deze sleutel in:{' '}
        <code className="font-mono font-semibold break-all">{enrollment.secret}</code>
      </p>
    </>
  );
}

interface CodeFormProps {
  busy: boolean;
  error: string | null;
  onSubmit: (code: string) => void;
  onCancel: () => void;
}

function EnrollmentCodeForm({ busy, error, onSubmit, onCancel }: CodeFormProps) {
  const [code, setCode] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(code);
      }}
    >
      {error && <FormErrorBanner message={error} />}
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="enroll-code">
          Code uit je authenticator-app
        </label>
        <input
          id="enroll-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          disabled={busy}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          className={INPUT_CLASS}
        />
      </div>
      <PrimaryButton disabled={busy || code.length !== CODE_LENGTH}>
        {busy ? 'Bezig...' : 'Bevestigen'}
      </PrimaryButton>
      <button type="button" onClick={onCancel} disabled={busy} className="text-sm underline">
        Annuleren
      </button>
    </form>
  );
}

export default function EnrollmentPanel({ enrollment, ...formProps }: EnrollmentPanelProps) {
  return (
    <div className="max-w-md space-y-4">
      <EnrollmentInstructions enrollment={enrollment} />
      <EnrollmentCodeForm {...formProps} />
    </div>
  );
}
