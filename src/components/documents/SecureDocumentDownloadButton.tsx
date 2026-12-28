'use client';

import { useTranslations } from 'next-intl';

import { downloadObjectUrl, revokeObjectUrlLater } from '@/lib/utils/document-delivery';
import { resolveDownloadFilename } from '@/lib/utils/document-download-filename';
import ReauthDialog from '@/components/modals/ReauthDialog';
import StandardModal from '@/components/modals/StandardModal';
import { useSecureDocumentAccess } from '@/hooks/useSecureDocumentAccess';

import type {
  HajjDocumentKind,
  SecureDocumentSource,
} from '@/lib/repositories/secure-document-repository';
import type { ReactNode } from 'react';

interface SecureDocumentDownloadButtonProps {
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

/** Saves the decrypted bytes as a file without ever persisting them or opening a window. */
function saveDecryptedDocument(blob: Blob, documentName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  downloadObjectUrl(objectUrl, resolveDownloadFilename(documentName, blob.type));
  revokeObjectUrlLater(objectUrl);
}

function DownloadDialogs({ download }: { download: ReturnType<typeof useSecureDocumentAccess> }) {
  const translate = useTranslations('pilgrims.documents.access');
  return (
    <div className="contents whitespace-normal">
      <ReauthDialog
        action="download"
        isOpen={download.isModalOpen}
        isVerifying={download.isVerifying}
        errorMessage={download.errorMessage}
        onSubmit={(password) => void download.handlePasswordSubmit(password)}
        onClose={download.closeModal}
      />
      <StandardModal
        isOpen={download.standaloneErrorMessage !== null}
        title={translate('downloadFailedTitle')}
        onClose={download.dismissStandaloneError}
        maxWidth="md"
      >
        <p className="text-center text-gray-700">{download.standaloneErrorMessage}</p>
      </StandardModal>
    </div>
  );
}

/**
 * Downloads an encrypted pilgrim/guide document through the same secure route
 * and re-auth gate as the view button (card #665). The password is only asked
 * when the server answers `reauth_required`; an error on the first attempt is
 * shown without a password field.
 */
export default function SecureDocumentDownloadButton({
  source,
  documentId,
  documentKind,
  personId,
  children,
  className,
  title,
}: SecureDocumentDownloadButtonProps) {
  const translate = useTranslations('pilgrims.documents.access');
  const download = useSecureDocumentAccess({
    source,
    documentId,
    documentKind,
    personId,
    deliverDocument: saveDecryptedDocument,
    genericErrorMessage: translate('downloadFailed'),
    firstAttemptErrorDisplay: 'standalone-notice',
  });

  return (
    <>
      <button
        type="button"
        onClick={() => void download.handleClick()}
        disabled={download.isBusy}
        aria-busy={download.isBusy}
        aria-label={title}
        className={className}
        title={title}
      >
        {children}
      </button>
      <DownloadDialogs download={download} />
    </>
  );
}
