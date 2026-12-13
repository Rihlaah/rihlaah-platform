'use client';

import { useReauthProof } from '@/hooks/useReauthProof';

import { AccountForm } from '../AccountSection';
import ReauthProofFields from '../ReauthProofFields';

import type { DisableProof } from '@/lib/services/auth/flows/mfa-client';

interface DisablePanelProps {
  busy: boolean;
  error: string | null;
  onSubmit: (proof: DisableProof) => void;
  onCancel: () => void;
}

/** Turning 2FA off needs the current password or a current code (card #691). */
export default function DisablePanel({ busy, error, onSubmit, onCancel }: DisablePanelProps) {
  const reauth = useReauthProof();
  return (
    <div className="space-y-3">
      <AccountForm
        onSubmit={() => reauth.proof && onSubmit(reauth.proof)}
        error={error}
        submitLabel="Tweestapsverificatie uitzetten"
        busyLabel="Bezig..."
        busy={busy}
        canSubmit={reauth.proof !== null}
      >
        <ReauthProofFields idPrefix="disable-2fa" state={reauth} twoFactorOn disabled={busy} />
      </AccountForm>
      <button type="button" onClick={onCancel} disabled={busy} className="text-sm underline">
        Annuleren
      </button>
    </div>
  );
}
