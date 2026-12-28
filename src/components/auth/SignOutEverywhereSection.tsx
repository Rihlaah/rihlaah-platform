'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { clearRecordedActivity } from '@/lib/auth/session-limits/browser-activity';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import { signOutEverywhere } from '@/lib/services/auth/flows/own-password-client';
import { supabase } from '@/lib/supabase/client';
import { useReauthProof } from '@/hooks/useReauthProof';
import { useTwoFactorStatus } from '@/hooks/useTwoFactorStatus';

import { AccountForm, AccountSection } from './AccountSection';
import ReauthProofFields from './ReauthProofFields';

function useSignOutEverywhere() {
  const translate = useTranslations('auth');
  const router = useRouter();
  const reauth = useReauthProof();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!reauth.proof) {
      return;
    }
    setBusy(true);
    setError(null);
    const result = await signOutEverywhere(reauth.proof);
    reauth.clear();
    if (!result.ok) {
      setBusy(false);
      setError(flowFailureText(translate, result));
      return;
    }
    await supabase.auth.signOut({ scope: 'local' });
    clearRecordedActivity();
    router.push('/login');
  };
  return { reauth, busy, error, submit };
}

export default function SignOutEverywhereSection() {
  const form = useSignOutEverywhere();
  const { status } = useTwoFactorStatus();
  const translate = useTranslations('profile.signOutEverywhere');
  const translateCommon = useTranslations('common.status');
  return (
    <AccountSection
      id="sign-out-everywhere-heading"
      title={translate('title')}
      description={translate('description')}
    >
      <AccountForm
        onSubmit={() => void form.submit()}
        error={form.error}
        submitLabel={translate('submit')}
        busyLabel={translateCommon('busy')}
        busy={form.busy}
        canSubmit={form.reauth.proof !== null}
      >
        <ReauthProofFields
          idPrefix="sign-out-everywhere"
          state={form.reauth}
          twoFactorOn={status?.enabled === true}
          disabled={form.busy}
        />
      </AccountForm>
    </AccountSection>
  );
}
