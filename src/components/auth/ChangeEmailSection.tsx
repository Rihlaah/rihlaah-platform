'use client';

import { useState } from 'react';

import { requestEmailChange } from '@/lib/services/auth/flows/email-change-client';
import CaptchaChallenge from '@/components/auth/CaptchaChallenge';
import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';
import { useReauthProof } from '@/hooks/useReauthProof';
import { useTwoFactorStatus } from '@/hooks/useTwoFactorStatus';

import { AccountForm, AccountSection } from './AccountSection';
import ReauthProofFields from './ReauthProofFields';

/** The same text after every 200: it never says whether the address was free. */
export const EMAIL_CHANGE_REQUESTED_NOTICE =
  'Als dit adres beschikbaar is, staat er een bevestigingsmail in de inbox van het nieuwe adres. De link is 60 minuten geldig.';

function useEmailChangeRequest() {
  const [newEmail, setNewEmail] = useState('');
  const reauth = useReauthProof();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const captcha = useCaptchaChallenge();

  const submit = async () => {
    if (!reauth.proof) {
      return;
    }
    const sentToken = captcha.token;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await requestEmailChange(newEmail, reauth.proof, sentToken);
    setBusy(false);
    if (result.ok) {
      reauth.clear();
      setNotice(EMAIL_CHANGE_REQUESTED_NOTICE);
      setNewEmail('');
      return;
    }
    // Card #690: after a captcha answer the password stays, so one more click
    // sends the same request with the solved token.
    const shownByWidget = captcha.settle(result, sentToken) && captcha.enabled;
    if (!shownByWidget) {
      reauth.clear();
    }
    setError(shownByWidget ? null : result.message);
  };
  return { newEmail, setNewEmail, reauth, busy, error, notice, submit, captcha };
}

export default function ChangeEmailSection({ currentEmail }: { currentEmail: string | null }) {
  const form = useEmailChangeRequest();
  const { status } = useTwoFactorStatus();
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
        canSubmit={
          form.newEmail.trim() !== '' && form.reauth.proof !== null && form.captcha.canSubmit
        }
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
