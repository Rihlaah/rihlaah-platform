'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { dutchText } from '@/lib/i18n/dutch-text';
import { requestEmailChange } from '@/lib/services/auth/flows/email-change-client';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import CaptchaChallenge from '@/components/auth/CaptchaChallenge';
import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';
import { useReauthProof } from '@/hooks/useReauthProof';
import { useTwoFactorStatus } from '@/hooks/useTwoFactorStatus';

import { AccountForm, AccountSection } from './AccountSection';
import ReauthProofFields from './ReauthProofFields';

/** The same text after every 200: it never says whether the address was free. */
export const EMAIL_CHANGE_REQUESTED_NOTICE = dutchText('profile')('email.requested');

function useEmailChangeRequest() {
  const translate = useTranslations('auth');
  const [newEmail, setNewEmail] = useState('');
  const reauth = useReauthProof();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);

  const captcha = useCaptchaChallenge();

  const submit = async () => {
    if (!reauth.proof) {
      return;
    }
    const sentToken = captcha.token;
    setBusy(true);
    setError(null);
    setRequested(false);
    const result = await requestEmailChange(newEmail, reauth.proof, sentToken);
    setBusy(false);
    if (result.ok) {
      reauth.clear();
      setRequested(true);
      setNewEmail('');
      return;
    }
    // Card #690: after a captcha answer the password stays, so one more click
    // sends the same request with the solved token.
    const shownByWidget = captcha.settle(result, sentToken) && captcha.enabled;
    if (!shownByWidget) {
      reauth.clear();
    }
    setError(shownByWidget ? null : flowFailureText(translate, result));
  };
  return { newEmail, setNewEmail, reauth, busy, error, requested, submit, captcha };
}

interface NewEmailFieldProps {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

function NewEmailField({ value, disabled, onChange }: NewEmailFieldProps) {
  const translate = useTranslations('profile.email');
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="change-email-new">
        {translate('newEmail')}
      </label>
      <input
        id="change-email-new"
        type="email"
        dir="ltr"
        autoComplete="email"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:opacity-60"
      />
    </div>
  );
}

export default function ChangeEmailSection({ currentEmail }: { currentEmail: string | null }) {
  const form = useEmailChangeRequest();
  const { status } = useTwoFactorStatus();
  const translate = useTranslations('profile.email');
  const translateCommon = useTranslations('common.status');
  return (
    <AccountSection
      id="change-email-heading"
      title={translate('title')}
      description={
        currentEmail
          ? translate.rich('description', {
              email: currentEmail,
              ltr: (chunks) => (
                <bdi dir="ltr" data-ph-mask>
                  {chunks}
                </bdi>
              ),
            })
          : translate('descriptionFallback')
      }
    >
      <AccountForm
        onSubmit={() => void form.submit()}
        error={form.error}
        notice={form.requested ? translate('requested') : null}
        submitLabel={translate('submit')}
        busyLabel={translateCommon('busy')}
        busy={form.busy}
        canSubmit={
          form.newEmail.trim() !== '' && form.reauth.proof !== null && form.captcha.canSubmit
        }
      >
        <NewEmailField value={form.newEmail} disabled={form.busy} onChange={form.setNewEmail} />
        <ReauthProofFields
          idPrefix="change-email"
          state={form.reauth}
          twoFactorOn={status?.enabled === true}
          disabled={form.busy}
        />
        <CaptchaChallenge captcha={form.captcha} />
      </AccountForm>
    </AccountSection>
  );
}
