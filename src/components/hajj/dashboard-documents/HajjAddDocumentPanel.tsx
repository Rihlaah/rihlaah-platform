'use client';

import { useTranslations } from 'next-intl';

import HajjPhotoTool from '@/components/hajj/photo-tool/HajjPhotoTool';
import { useHajjAddDocument } from '@/hooks/useHajjAddDocument';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

interface HajjAddDocumentPanelProps {
  registrationId: string;
  kind: HajjDocumentKind;
  onAdded: () => void;
  onCancel: () => void;
}

const TOOL_KIND: Record<HajjDocumentKind, NusukPhotoKind> = {
  photo: 'pasfoto',
  passport: 'passport',
};

const CANCEL_CLASS =
  'self-start rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50';

/**
 * "Document toevoegen": the photo tool of the public form, so the file meets the same Nusuk rules.
 * The organiser already has the file, so it is not saved on this device again.
 */
export default function HajjAddDocumentPanel({
  registrationId,
  kind,
  onAdded,
  onCancel,
}: HajjAddDocumentPanelProps) {
  const translate = useTranslations('hajj.dashboard.documents');
  const common = useTranslations('common');
  const { status, add } = useHajjAddDocument(registrationId, kind);
  const handleReady = async (file: File) => {
    if (await add(file)) {
      onAdded();
    }
  };
  return (
    <div className="flex w-full flex-col gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <HajjPhotoTool
        kind={TOOL_KIND[kind]}
        onReady={handleReady}
        downloadOnUse={false}
        showDownload={false}
      />
      {status.state === 'uploading' && (
        <p role="status" className="text-sm text-gray-700">
          {translate('adding')}
        </p>
      )}
      {status.state === 'error' && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {status.message}
        </p>
      )}
      <button type="button" className={CANCEL_CLASS} onClick={onCancel}>
        {common('actions.cancel')}
      </button>
    </div>
  );
}
