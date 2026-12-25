'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { SecureDocumentError, viewDocument } from '@/lib/repositories/secure-document-repository';

import type { Translate } from '@/lib/i18n/translate';
import type {
  HajjDocumentKind,
  SecureDocumentSource,
} from '@/lib/repositories/secure-document-repository';

/** Where an error of the first, password-less attempt is shown. */
export type FirstAttemptErrorDisplay = 'password-modal' | 'standalone-notice';

export interface SecureDocumentAccessOptions {
  source: SecureDocumentSource;
  documentId: string;
  /** Only for `hajj_registrations` (card #683). */
  documentKind?: HajjDocumentKind;
  personId?: string;
  /** Hands the decrypted bytes to the browser; must never persist them. */
  deliverDocument: (blob: Blob, filename: string) => void;
  genericErrorMessage: string;
  firstAttemptErrorDisplay: FirstAttemptErrorDisplay;
}

function resolveErrorMessage(
  error: unknown,
  genericErrorMessage: string,
  translate: Translate,
): string {
  if (!(error instanceof SecureDocumentError)) {
    return genericErrorMessage;
  }
  if (error.code === 'invalid_password') {
    return translate('wrongPassword');
  }
  if (error.code === 'not_found') {
    return translate('notFound');
  }
  return genericErrorMessage;
}

function isReauthRequired(error: unknown): boolean {
  return error instanceof SecureDocumentError && error.code === 'reauth_required';
}

function targetOf({ source, documentId, documentKind, personId }: SecureDocumentAccessOptions) {
  return { source, documentId, documentKind, personId };
}

type AccessState = ReturnType<typeof useAccessState>;

function showFirstAttemptError(
  state: AccessState,
  message: string,
  display: FirstAttemptErrorDisplay,
) {
  if (display === 'standalone-notice') {
    state.setStandaloneErrorMessage(message);
    return;
  }
  state.setErrorMessage(message);
  state.setIsModalOpen(true);
}

function useAccessState() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [standaloneErrorMessage, setStandaloneErrorMessage] = useState<string | null>(null);
  function closeModal() {
    setIsModalOpen(false);
    setErrorMessage(null);
  }
  return {
    closeModal,
    isModalOpen,
    setIsModalOpen,
    isVerifying,
    setIsVerifying,
    isBusy,
    setIsBusy,
    errorMessage,
    setErrorMessage,
    standaloneErrorMessage,
    setStandaloneErrorMessage,
  };
}

/**
 * Shared click / re-auth / error state machine for secure document actions
 * (cards #157, #607, #665). A click first fetches the document without a
 * password; the server alone decides whether the password is needed and
 * answers `reauth_required` when it is. A correct password then repeats the
 * original action. The password is never stored.
 */
export function useSecureDocumentAccess(options: SecureDocumentAccessOptions) {
  const { deliverDocument, genericErrorMessage } = options;
  const target = targetOf(options);
  const state = useAccessState();
  const translate = useTranslations('pilgrims.documents.access');
  const message = (error: unknown) => resolveErrorMessage(error, genericErrorMessage, translate);

  async function fetchAndDeliver(password?: string) {
    const { blob, filename } = await viewDocument({ ...target, password });
    deliverDocument(blob, filename);
  }

  async function handleClick() {
    state.setErrorMessage(null);
    state.setStandaloneErrorMessage(null);
    state.setIsBusy(true);
    try {
      await fetchAndDeliver();
    } catch (error) {
      if (isReauthRequired(error)) {
        state.setIsModalOpen(true);
      } else {
        showFirstAttemptError(state, message(error), options.firstAttemptErrorDisplay);
      }
    } finally {
      state.setIsBusy(false);
    }
  }

  async function handlePasswordSubmit(password: string) {
    state.setIsVerifying(true);
    state.setErrorMessage(null);
    try {
      await fetchAndDeliver(password);
      state.closeModal();
    } catch (error) {
      state.setErrorMessage(message(error));
    } finally {
      state.setIsVerifying(false);
    }
  }

  return {
    isModalOpen: state.isModalOpen,
    isVerifying: state.isVerifying,
    isBusy: state.isBusy,
    errorMessage: state.errorMessage,
    standaloneErrorMessage: state.standaloneErrorMessage,
    closeModal: state.closeModal,
    dismissStandaloneError: () => state.setStandaloneErrorMessage(null),
    handleClick,
    handlePasswordSubmit,
  };
}
