'use client';

import { useTranslations } from 'next-intl';

import SecureDocumentDownloadButton from '@/components/documents/SecureDocumentDownloadButton';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';

import HajjAddDocumentPanel from './HajjAddDocumentPanel';

import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683/#770: one document of a registration: view and download a stored file, and until the
// conversion add or replace it.

const BUTTON_CLASS =
  'rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60';

export interface HajjDocumentSlot {
  registrationId: string;
  kind: HajjDocumentKind;
  /** A traveller; left out for the main applicant and the confirmation. */
  personId?: string;
  label: string;
  present: boolean;
}

export interface HajjDocumentRowProps extends HajjDocumentSlot {
  readOnly: boolean;
  isAdding: boolean;
  onStartAdding: () => void;
  onAdded: () => void;
  onCancel: () => void;
}

function StoredActions({ registrationId, kind, personId, label }: HajjDocumentSlot) {
  const translate = useTranslations('hajj.dashboard.documents');
  const lowerCaseLabel = label.toLocaleLowerCase();
  const target = { source: 'hajj_registrations', documentId: registrationId } as const;
  return (
    <>
      <SecureDocumentViewButton
        {...target}
        documentKind={kind}
        personId={personId}
        title={translate('viewTitle', { label })}
        className={BUTTON_CLASS}
      >
        {translate('view')} <span className="sr-only">{lowerCaseLabel}</span>
      </SecureDocumentViewButton>
      <SecureDocumentDownloadButton
        {...target}
        documentKind={kind}
        personId={personId}
        title={translate('downloadTitle', { document: lowerCaseLabel })}
        className={BUTTON_CLASS}
      >
        {translate('download')}
      </SecureDocumentDownloadButton>
    </>
  );
}

function RowActions(props: HajjDocumentRowProps) {
  const translate = useTranslations('hajj.dashboard.documents');
  const canAdd = !props.readOnly && !props.isAdding;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {props.present ? (
        <StoredActions {...props} />
      ) : (
        <span className="text-gray-500">{translate('missing')}</span>
      )}
      {canAdd && (
        <button type="button" className={BUTTON_CLASS} onClick={props.onStartAdding}>
          {translate(props.present ? 'replace' : 'add')}{' '}
          <span className="sr-only">{props.label.toLocaleLowerCase()}</span>
        </button>
      )}
    </span>
  );
}

export default function HajjDocumentRow(props: HajjDocumentRowProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="font-medium text-gray-900">{props.label}</span>
      <RowActions {...props} />
      {props.isAdding && !props.readOnly && (
        <HajjAddDocumentPanel
          registrationId={props.registrationId}
          kind={props.kind}
          personId={props.personId}
          onAdded={props.onAdded}
          onCancel={props.onCancel}
        />
      )}
    </li>
  );
}
