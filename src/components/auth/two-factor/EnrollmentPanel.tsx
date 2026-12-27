'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { dutchText } from '@/lib/i18n/dutch-text';

import { FormErrorBanner, PrimaryButton } from '../AuthFormParts';

import type { Enrollment } from '@/lib/services/auth/flows/mfa-client';

// Card #691 / GoTrue: turning 2FA on ends the sessions without 2FA, also the
// one of the Rihlaah app. Said plainly, before the user starts.
export const SESSIONS_WARNING = dutchText('profile')('twoFactor.sessionsWarning');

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
  const translate = useTranslations('profile.twoFactor');
  return (
    <>
      <p
        role="note"
        className="rounded-md border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-gray-800"
      >
        {translate('sessionsWarning')}
      </p>
      <ol className="list-decimal space-y-1 ps-5 text-sm text-gray-700">
        <li>{translate('steps.install')}</li>
        <li>{translate('steps.scan')}</li>
        <li>{translate('steps.enterCode')}</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URI from GoTrue */}
      <img src={enrollment.qrCode} alt={translate('qrAlt')} className="ph-no-capture h-48 w-48" />
      <p className="text-sm text-gray-700">
        {translate('manualKey')}{' '}
        <code dir="ltr" className="font-mono font-semibold break-all" data-ph-mask>
          {enrollment.secret}
        </code>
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
  const translate = useTranslations('profile.twoFactor');
  const translateCommon = useTranslations('common');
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
          {translate('codeLabel')}
        </label>
        <input
          id="enroll-code"
          type="text"
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          disabled={busy}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          className={INPUT_CLASS}
        />
      </div>
      <PrimaryButton disabled={busy || code.length !== CODE_LENGTH}>
        {busy ? translateCommon('status.busy') : translateCommon('actions.confirm')}
      </PrimaryButton>
      <button type="button" onClick={onCancel} disabled={busy} className="text-sm underline">
        {translateCommon('actions.cancel')}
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
