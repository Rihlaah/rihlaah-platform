'use client';

import ConfirmationModal from '@/components/modals/ConfirmationModal';

import type { StaffPasswordReset } from '@/hooks/useStaffPasswordReset';

interface StaffPasswordResetModalProps {
  reset: StaffPasswordReset;
  /** Who gets the mail, in words ("Fatima Jansen", "deze pelgrim"); never an address. */
  personLabel: string;
}

/** The confirmation of an organizer's "Wachtwoord resetten" button. */
export default function StaffPasswordResetModal({
  reset,
  personLabel,
}: StaffPasswordResetModalProps) {
  return (
    <ConfirmationModal
      isOpen={reset.isOpen}
      title="Wachtwoord resetten"
      message={`Weet je zeker dat je een wachtwoord-herstelmail wilt sturen naar ${personLabel}? De mail gaat naar het e-mailadres waarmee deze persoon inlogt.`}
      confirmButtonText="Mail versturen"
      onConfirm={() => void reset.confirm()}
      onCancel={reset.close}
      isLoading={reset.isSending}
      errorMessage={reset.errorMessage}
    />
  );
}
