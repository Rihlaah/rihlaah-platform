'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { signOutEverywhere } from '@/lib/services/auth/flows/own-password-client';
import { supabase } from '@/lib/supabase/client';
import PasswordInput from '@/components/forms/PasswordInput';

import { AccountForm, AccountSection } from './AccountSection';

function useSignOutEverywhere() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result = await signOutEverywhere(password);
    setPassword('');
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      return;
    }
    await supabase.auth.signOut({ scope: 'local' });
    router.push('/login');
  };
  return { password, setPassword, busy, error, submit };
}

export default function SignOutEverywhereSection() {
  const form = useSignOutEverywhere();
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
        canSubmit={form.password !== ''}
      >
        <PasswordInput
          id="sign-out-everywhere-password"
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
