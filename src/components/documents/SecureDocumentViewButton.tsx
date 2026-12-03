'use client';

import { downloadObjectUrl, revokeObjectUrlLater } from '@/lib/utils/document-delivery';
import ReauthPasswordModal from '@/components/modals/ReauthPasswordModal';
import { useSecureDocumentAccess } from '@/hooks/useSecureDocumentAccess';

import type { SecureDocumentSource } from '@/lib/repositories/secure-document-repository';
import type { ReactNode } from 'react';

interface SecureDocumentViewButtonProps {
  source: SecureDocumentSource;
  documentId: string;
  children: ReactNode;
  className?: string;
  title?: string;
}

const GENERIC_MESSAGE = 'Het document kon niet worden geopend. Probeer het later opnieuw.';

/** Hands the decrypted bytes to the browser without ever persisting them. */
function openDecryptedDocument(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  if (!window.open(objectUrl, '_blank')) {
    downloadObjectUrl(objectUrl, filename);
  }
  revokeObjectUrlLater(objectUrl);
}

/**
 * Opens an encrypted pilgrim/guide document behind a password re-auth gate
 * (cards #157, #607). A click first tries to open the document without a
 * password; the server decides whether the caller's 60-minute window still
 * covers it (platform passports and visas only). Only when the server answers
 * `reauth_required` is the password asked, and a correct password then
 * performs the original open/download.
 */
export default function SecureDocumentViewButton({
  source,
  documentId,
  children,
  className,
  title,
}: SecureDocumentViewButtonProps) {
  const view = useSecureDocumentAccess({
    source,
    documentId,
    deliverDocument: openDecryptedDocument,
    genericErrorMessage: GENERIC_MESSAGE,
    firstAttemptErrorDisplay: 'password-modal',
  });

  return (
    <>
      <button
        type="button"
        onClick={() => void view.handleClick()}
        disabled={view.isBusy}
        aria-busy={view.isBusy}
        className={className}
        title={title}
      >
        {children}
      </button>
      <ReauthPasswordModal
        isOpen={view.isModalOpen}
        isVerifying={view.isVerifying}
        errorMessage={view.errorMessage}
        onSubmit={(password) => void view.handlePasswordSubmit(password)}
        onClose={view.closeModal}
      />
    </>
  );
}
