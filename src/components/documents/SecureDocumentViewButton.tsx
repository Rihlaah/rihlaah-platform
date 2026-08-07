'use client';

import { useState } from 'react';

import { SecureDocumentError, viewDocument } from '@/lib/repositories/secure-document-repository';
import ReauthPasswordModal from '@/components/modals/ReauthPasswordModal';

import type { SecureDocumentSource } from '@/lib/repositories/secure-document-repository';
import type { ReactNode } from 'react';

interface SecureDocumentViewButtonProps {
  source: SecureDocumentSource;
  documentId: string;
  children: ReactNode;
  className?: string;
  title?: string;
}

const WRONG_PASSWORD_MESSAGE = 'Onjuist wachtwoord. Probeer het opnieuw.';
const NOT_FOUND_MESSAGE = 'Document niet gevonden.';
const GENERIC_MESSAGE = 'Het document kon niet worden geopend. Probeer het later opnieuw.';
const OBJECT_URL_LIFETIME_MS = 60_000;

function resolveErrorMessage(error: unknown): string {
  if (!(error instanceof SecureDocumentError)) {
    return GENERIC_MESSAGE;
  }
  if (error.code === 'invalid_password') {
    return WRONG_PASSWORD_MESSAGE;
  }
  if (error.code === 'not_found') {
    return NOT_FOUND_MESSAGE;
  }
  return GENERIC_MESSAGE;
}

function downloadObjectUrl(objectUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Hands the decrypted bytes to the browser without ever persisting them. */
function openDecryptedDocument(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  if (!window.open(objectUrl, '_blank')) {
    downloadObjectUrl(objectUrl, filename);
  }
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), OBJECT_URL_LIFETIME_MS);
}

/**
 * Opens an encrypted pilgrim/guide document behind a password re-auth gate
 * (card #157). There is deliberately no grace period: every click asks for
 * the password again.
 */
export default function SecureDocumentViewButton({
  source,
  documentId,
  children,
  className,
  title,
}: SecureDocumentViewButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function closeModal() {
    setIsModalOpen(false);
    setErrorMessage(null);
  }

  async function handlePasswordSubmit(password: string) {
    setIsVerifying(true);
    setErrorMessage(null);
    try {
      const { blob, filename } = await viewDocument({ source, documentId, password });
      openDecryptedDocument(blob, filename);
      closeModal();
    } catch (error) {
      setErrorMessage(resolveErrorMessage(error));
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorMessage(null);
          setIsModalOpen(true);
        }}
        className={className}
        title={title}
      >
        {children}
      </button>
      <ReauthPasswordModal
        isOpen={isModalOpen}
        isVerifying={isVerifying}
        errorMessage={errorMessage}
        onSubmit={(password) => void handlePasswordSubmit(password)}
        onClose={closeModal}
      />
    </>
  );
}
