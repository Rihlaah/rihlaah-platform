'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { signOutEverywhere } from '@/lib/services/auth/flows/own-password-client';
import { supabase } from '@/lib/supabase/client';
import { useReauthProof } from '@/hooks/useReauthProof';
import { useTwoFactorStatus } from '@/hooks/useTwoFactorStatus';

import { AccountForm, AccountSection } from './AccountSection';
import ReauthProofFields from './ReauthProofFields';

function useSignOutEverywhere() {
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
      setError(result.message);
      return;
    }
    await supabase.auth.signOut({ scope: 'local' });
    router.push('/login');
  };
  return { reauth, busy, error, submit };
}

export default function SignOutEverywhereSection() {
  const form = useSignOutEverywhere();
  const { status } = useTwoFactorStatus();
  return (
    <AccountSection
      id="sign-out-everywhere-heading"
      title="Overal uitloggen"
      description="Log uit op alle apparaten en in de app, ook op dit apparaat. Handig als je een apparaat kwijt bent of je account niet vertrouwt."
    >
      <AccountForm
        onSubmit={() => void form.submit()}
        error={form.error}
        submitLabel="Overal uitloggen"
        busyLabel="Bezig..."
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
