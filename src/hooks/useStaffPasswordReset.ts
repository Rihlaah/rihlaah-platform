'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { dutchText } from '@/lib/i18n/dutch-text';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import {
  sendPasswordReset,
  type StaffResetTarget,
} from '@/lib/services/auth/flows/staff-password-reset-client';
import { showAccountSuccessToast } from '@/components/auth/AccountToasts';

/** No address in it on purpose: the backend picks the login address and never returns it. */
export const STAFF_RESET_SENT_MESSAGE = dutchText('auth')('staffReset.sent');

export interface StaffPasswordReset {
  isOpen: boolean;
  isSending: boolean;
  errorMessage: string | null;
  open: () => void;
  close: () => void;
  confirm: () => Promise<void>;
}

/** Confirm, call `send-password-reset` with the organizer's session, then toast or show the refusal. */
export function useStaffPasswordReset(target: StaffResetTarget | null): StaffPasswordReset {
  const translate = useTranslations('auth');
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const close = () => {
    setIsOpen(false);
    setErrorMessage(null);
  };

  const confirm = async () => {
    if (!target) {
      return;
    }
    setIsSending(true);
    setErrorMessage(null);
    const result = await sendPasswordReset(target);
    setIsSending(false);
    if (result.ok) {
      close();
      showAccountSuccessToast(translate('staffReset.sent'));
    } else {
      setErrorMessage(flowFailureText(translate, result));
    }
  };

  return { isOpen, isSending, errorMessage, open: () => setIsOpen(true), close, confirm };
}
