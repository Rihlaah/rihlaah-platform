'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  type AccountEmailTable,
  changeAccountEmail,
} from '@/lib/services/auth/account-email-change';
import { emailChangeErrorKey } from '@/lib/services/auth/account-email-change-keys';

/**
 * Card #587: drives the ReauthDialog for a login e-mail change. `request`
 * opens the dialog; on submit the actor's password goes with the change in
 * one call to the backend, and only after it succeeded does `onChanged` save
 * the rest of the form (without the e-mail address, which the backend owns).
 */

export interface LoginEmailChangeTarget {
  table: AccountEmailTable;
  id: string;
  newEmail: string;
}

interface PendingChange extends LoginEmailChangeTarget {
  /** Saves the remaining fields; handles its own errors (must not throw). */
  onChanged: () => Promise<void>;
}

export function useLoginEmailChange() {
  const translate = useTranslations('auth');
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const close = () => {
    setPending(null);
    setErrorMessage(null);
    setIsVerifying(false);
  };

  const request = (target: LoginEmailChangeTarget, onChanged: () => Promise<void>) => {
    setErrorMessage(null);
    setPending({ ...target, onChanged });
  };

  const submit = async (password: string) => {
    if (!pending) {
      return;
    }
    const { onChanged, ...target } = pending;
    setIsVerifying(true);
    const outcome = await changeAccountEmail({ ...target, password });
    if (!outcome.ok) {
      setErrorMessage(translate(emailChangeErrorKey(outcome.errorCode)));
      setIsVerifying(false);
      return;
    }
    await onChanged();
    close();
  };

  return {
    request,
    dialogProps: {
      action: 'change-email' as const,
      isOpen: pending !== null,
      isVerifying,
      errorMessage,
      onSubmit: (password: string) => void submit(password),
      onClose: close,
    },
  };
}
