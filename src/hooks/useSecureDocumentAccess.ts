'use client';

import { useState } from 'react';

import { SecureDocumentError, viewDocument } from '@/lib/repositories/secure-document-repository';

import type { SecureDocumentSource } from '@/lib/repositories/secure-document-repository';

const WRONG_PASSWORD_MESSAGE = 'Onjuist wachtwoord. Probeer het opnieuw.';
const NOT_FOUND_MESSAGE = 'Document niet gevonden.';

/** Where an error of the first, password-less attempt is shown. */
export type FirstAttemptErrorDisplay = 'password-modal' | 'standalone-notice';

export interface SecureDocumentAccessOptions {
  source: SecureDocumentSource;
  documentId: string;
  /** Hands the decrypted bytes to the browser; must never persist them. */
  deliverDocument: (blob: Blob, filename: string) => void;
  genericErrorMessage: string;
  firstAttemptErrorDisplay: FirstAttemptErrorDisplay;
}

function resolveErrorMessage(error: unknown, genericErrorMessage: string): string {
  if (!(error instanceof SecureDocumentError)) {
    return genericErrorMessage;
  }
  if (error.code === 'invalid_password') {
    return WRONG_PASSWORD_MESSAGE;
  }
  if (error.code === 'not_found') {
    return NOT_FOUND_MESSAGE;
  }
  return genericErrorMessage;
}

function isReauthRequired(error: unknown): boolean {
  return error instanceof SecureDocumentError && error.code === 'reauth_required';
}

/**
 * Shared click / re-auth / error state machine for secure document actions
 * (cards #157, #607, #665). A click first fetches the document without a
 * password; the server alone decides whether the password is needed and
 * answers `reauth_required` when it is. A correct password then repeats the
 * original action. The password is never stored.
 */
export function useSecureDocumentAccess(options: SecureDocumentAccessOptions) {
  const { source, documentId, deliverDocument, genericErrorMessage } = options;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [standaloneErrorMessage, setStandaloneErrorMessage] = useState<string | null>(null);

  function closeModal() {
    setIsModalOpen(false);
    setErrorMessage(null);
  }

  async function fetchAndDeliver(password?: string) {
    const { blob, filename } = await viewDocument({ source, documentId, password });
    deliverDocument(blob, filename);
  }

  function showFirstAttemptError(error: unknown) {
    const message = resolveErrorMessage(error, genericErrorMessage);
    if (options.firstAttemptErrorDisplay === 'standalone-notice') {
      setStandaloneErrorMessage(message);
      return;
    }
    setErrorMessage(message);
    setIsModalOpen(true);
  }

  async function handleClick() {
    setErrorMessage(null);
    setStandaloneErrorMessage(null);
    setIsBusy(true);
    try {
      await fetchAndDeliver();
    } catch (error) {
      if (isReauthRequired(error)) {
        setIsModalOpen(true);
      } else {
        showFirstAttemptError(error);
      }
    } finally {
      setIsBusy(false);
    }
  }

  async function handlePasswordSubmit(password: string) {
    setIsVerifying(true);
    setErrorMessage(null);
    try {
      await fetchAndDeliver(password);
      closeModal();
    } catch (error) {
      setErrorMessage(resolveErrorMessage(error, genericErrorMessage));
    } finally {
      setIsVerifying(false);
    }
  }

  return {
    isModalOpen,
    isVerifying,
    isBusy,
    errorMessage,
    standaloneErrorMessage,
    closeModal,
    dismissStandaloneError: () => setStandaloneErrorMessage(null),
    handleClick,
    handlePasswordSubmit,
  };
}
