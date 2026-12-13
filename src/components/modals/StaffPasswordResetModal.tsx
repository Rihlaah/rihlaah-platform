'use client';

import { useTranslations } from 'next-intl';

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
  const translate = useTranslations('auth.staffReset');
  return (
    <ConfirmationModal
      isOpen={reset.isOpen}
      title={translate('title')}
      message={translate('message', { person: personLabel })}
      confirmButtonText={translate('send')}
      onConfirm={() => void reset.confirm()}
      onCancel={reset.close}
      isLoading={reset.isSending}
      errorMessage={reset.errorMessage}
    />
  );
}
