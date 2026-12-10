'use client';

import SecureDocumentDownloadButton from '@/components/documents/SecureDocumentDownloadButton';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';

import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

interface HajjDocumentsBlockProps {
  registrationId: string;
  hasPhoto: boolean;
  hasPassportCopy: boolean;
}

interface DocumentRowProps {
  registrationId: string;
  kind: HajjDocumentKind;
  label: string;
  present: boolean;
}

const BUTTON_CLASS =
  'rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60';

function DocumentRow({ registrationId, kind, label, present }: DocumentRowProps) {
  const lowerCaseLabel = label.toLowerCase();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="font-medium text-gray-900">{label}</span>
      {present ? (
        <span className="flex gap-2">
          <SecureDocumentViewButton
            source="hajj_registrations"
            documentId={registrationId}
            documentKind={kind}
            title={`${label} bekijken`}
            className={BUTTON_CLASS}
          >
            Bekijken <span className="sr-only">{lowerCaseLabel}</span>
          </SecureDocumentViewButton>
          <SecureDocumentDownloadButton
            source="hajj_registrations"
            documentId={registrationId}
            documentKind={kind}
            title={`Downloaden ${lowerCaseLabel}`}
            className={BUTTON_CLASS}
          >
            Downloaden
          </SecureDocumentDownloadButton>
        </span>
      ) : (
        <span className="text-gray-500">Niet aangeleverd</span>
      )}
    </li>
  );
}

/** The main booker's pasfoto and passport copy, opened through the secure document flow. */
export default function HajjDocumentsBlock({
  registrationId,
  hasPhoto,
  hasPassportCopy,
}: HajjDocumentsBlockProps) {
  return (
    <section aria-labelledby="hajj-documents" className="rounded-lg bg-white p-6 shadow">
      <h2 id="hajj-documents" className="mb-2 text-xl font-semibold text-gray-900">
        Documenten
      </h2>
      <ul className="divide-y divide-gray-200">
        <DocumentRow
          registrationId={registrationId}
          kind="photo"
          label="Pasfoto"
          present={hasPhoto}
        />
        <DocumentRow
          registrationId={registrationId}
          kind="passport"
          label="Paspoortkopie"
          present={hasPassportCopy}
        />
      </ul>
    </section>
  );
}
