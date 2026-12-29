'use client';

import { useTranslations } from 'next-intl';

import { downloadObjectUrl, revokeObjectUrlLater } from '@/lib/utils/document-delivery';
import ReauthDialog from '@/components/modals/ReauthDialog';
import { useSecureDocumentAccess } from '@/hooks/useSecureDocumentAccess';

import type {
  HajjDocumentKind,
  SecureDocumentSource,
} from '@/lib/repositories/secure-document-repository';
import type { ReactNode } from 'react';

interface SecureDocumentViewButtonProps {
  source: SecureDocumentSource;
  documentId: string;
  /** Only for `hajj_registrations` (card #683). */
  documentKind?: HajjDocumentKind;
  /** Only for `hajj_registrations` (card #770): a traveller. */
  personId?: string;
  children: ReactNode;
  className?: string;
  title?: string;
}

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
  documentKind,
  personId,
  children,
  className,
  title,
}: SecureDocumentViewButtonProps) {
  const translate = useTranslations('pilgrims.documents.access');
  const view = useSecureDocumentAccess({
    source,
    documentId,
    documentKind,
    personId,
    deliverDocument: openDecryptedDocument,
    genericErrorMessage: translate('openFailed'),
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
      <ReauthDialog
        isOpen={view.isModalOpen}
        isVerifying={view.isVerifying}
        errorMessage={view.errorMessage}
        onSubmit={(password) => void view.handlePasswordSubmit(password)}
        onClose={view.closeModal}
      />
    </>
  );
}
