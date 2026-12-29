'use client';

import { useTranslations } from 'next-intl';

import HajjPhotoTool from '@/components/hajj/photo-tool/HajjPhotoTool';
import { useHajjAddDocument } from '@/hooks/useHajjAddDocument';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

interface HajjAddDocumentPanelProps {
  registrationId: string;
  kind: HajjDocumentKind;
  personId?: string;
  onAdded: () => void;
  onCancel: () => void;
}

const TOOL_KIND: Record<Exclude<HajjDocumentKind, 'nusuk_confirmation'>, NusukPhotoKind> = {
  photo: 'pasfoto',
  passport: 'passport',
};

const CONFIRMATION_TYPES = 'application/pdf,image/jpeg,image/png';

const CANCEL_CLASS =
  'self-start rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50';

/** The confirmation is stored as Nusuk gave it, so it is only picked, not edited. */
function ConfirmationPicker({ onPick }: { onPick: (file: File) => void }) {
  const translate = useTranslations('hajj.dashboard.documents');
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-gray-800">
      {translate('confirmationFile')}
      <input
        type="file"
        accept={CONFIRMATION_TYPES}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            onPick(file);
          }
        }}
      />
    </label>
  );
}

/**
 * Adds one file. A pasfoto or passport copy goes through the photo tool of the public form, so it
 * meets the same Nusuk rules; the organiser already has the file, so it is not saved on this device
 * again.
 */
export default function HajjAddDocumentPanel({
  registrationId,
  kind,
  personId,
  onAdded,
  onCancel,
}: HajjAddDocumentPanelProps) {
  const translate = useTranslations('hajj.dashboard.documents');
  const common = useTranslations('common');
  const { status, add } = useHajjAddDocument(registrationId, kind, personId);
  const handleReady = async (file: File) => {
    if (await add(file)) {
      onAdded();
    }
  };
  return (
    <div className="flex w-full flex-col gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      {kind === 'nusuk_confirmation' ? (
        <ConfirmationPicker onPick={(file) => void handleReady(file)} />
      ) : (
        <HajjPhotoTool
          kind={TOOL_KIND[kind]}
          onReady={handleReady}
          downloadOnUse={false}
          showDownload={false}
        />
      )}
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
