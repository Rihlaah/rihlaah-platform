'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import SecureDocumentDownloadButton from '@/components/documents/SecureDocumentDownloadButton';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';
import HajjAddDocumentPanel from '@/components/hajj/dashboard-documents/HajjAddDocumentPanel';

import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';
import type {
  HajjDocumentState,
  HajjMainBookerDocuments,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjDocumentsBlockProps {
  registrationId: string;
  /** Null when the registration has no main booker: nothing to open or add. */
  documents: HajjMainBookerDocuments | null;
}

interface DocumentRowProps {
  registrationId: string;
  kind: HajjDocumentKind;
  label: string;
  state: HajjDocumentState;
  isAdding: boolean;
  onStartAdding: () => void;
  onAdded: () => void;
  onCancel: () => void;
}

const BUTTON_CLASS =
  'rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60';

const KINDS: HajjDocumentKind[] = ['photo', 'passport'];

function PresentActions({
  registrationId,
  kind,
  label,
}: Omit<DocumentRowProps, 'state' | 'isAdding' | 'onStartAdding' | 'onAdded' | 'onCancel'>) {
  const translate = useTranslations('hajj.dashboard.documents');
  const lowerCaseLabel = label.toLocaleLowerCase();
  return (
    <span className="flex gap-2">
      <SecureDocumentViewButton
        source="hajj_registrations"
        documentId={registrationId}
        documentKind={kind}
        title={translate('viewTitle', { label })}
        className={BUTTON_CLASS}
      >
        {translate('view')} <span className="sr-only">{lowerCaseLabel}</span>
      </SecureDocumentViewButton>
      <SecureDocumentDownloadButton
        source="hajj_registrations"
        documentId={registrationId}
        documentKind={kind}
        title={translate('downloadTitle', { document: lowerCaseLabel })}
        className={BUTTON_CLASS}
      >
        {translate('download')}
      </SecureDocumentDownloadButton>
    </span>
  );
}

function MissingActions({ label, state, isAdding, onStartAdding }: DocumentRowProps) {
  const translate = useTranslations('hajj.dashboard.documents');
  return (
    <span className="flex items-center gap-3">
      <span className="text-gray-500">{translate('missing')}</span>
      {state === 'addable' && !isAdding && (
        <button type="button" className={BUTTON_CLASS} onClick={onStartAdding}>
          {translate('add')} <span className="sr-only">{label.toLocaleLowerCase()}</span>
        </button>
      )}
    </span>
  );
}

function DocumentRow(props: DocumentRowProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="font-medium text-gray-900">{props.label}</span>
      {props.state === 'present' ? <PresentActions {...props} /> : <MissingActions {...props} />}
      {props.isAdding && props.state === 'addable' && (
        <HajjAddDocumentPanel
          registrationId={props.registrationId}
          kind={props.kind}
          onAdded={props.onAdded}
          onCancel={props.onCancel}
        />
      )}
    </li>
  );
}

const NOTHING_TO_ADD: HajjMainBookerDocuments = {
  photo: 'not_requested',
  passport: 'not_requested',
};

/**
 * The main booker's pasfoto and passport copy, opened through the secure document flow. A missing
 * file the season asks for can be added (card #683, D4); an existing one is never replaced.
 */
export default function HajjDocumentsBlock({ registrationId, documents }: HajjDocumentsBlockProps) {
  const translate = useTranslations('hajj.dashboard.documents');
  const [addingKind, setAddingKind] = useState<HajjDocumentKind | null>(null);
  const [addedKind, setAddedKind] = useState<HajjDocumentKind | null>(null);
  const states = documents ?? NOTHING_TO_ADD;
  return (
    <section
      aria-labelledby="hajj-documents"
      className="rounded-lg bg-white p-6 shadow"
      data-ph-mask
    >
      <h2 id="hajj-documents" className="mb-2 text-xl font-semibold text-gray-900">
        {translate('title')}
      </h2>
      <ul className="divide-y divide-gray-200">
        {KINDS.map((kind) => (
          <DocumentRow
            key={kind}
            registrationId={registrationId}
            kind={kind}
            label={translate(kind)}
            state={states[kind]}
            isAdding={addingKind === kind}
            onStartAdding={() => {
              setAddedKind(null);
              setAddingKind(kind);
            }}
            onAdded={() => {
              setAddingKind(null);
              setAddedKind(kind);
            }}
            onCancel={() => setAddingKind(null)}
          />
        ))}
      </ul>
      {addedKind && (
        <p role="status" className="mt-3 text-sm font-medium text-green-700">
          {translate('added', { document: translate(addedKind).toLocaleLowerCase() })}
        </p>
      )}
    </section>
  );
}
