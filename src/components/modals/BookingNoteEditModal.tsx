'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { prepareUploadFile } from '@/lib/utils/prepare-upload-file';

import {
  ExistingAttachmentItem,
  FilePickerButton,
  ModalActionButtons,
  NoteTextArea,
} from './NoteFormFields';
import StandardModal from './StandardModal';

import type { Translate } from '@/lib/i18n/translate';

interface BookingNoteEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    noteId: string,
    noteData: {
      note_text: string;
      attachments?: string[] | null;
    },
  ) => Promise<void>;
  note: {
    id: string;
    note_text: string;
    attachments?: string[] | null;
  } | null;
}

async function uploadNoteAttachment(file: File, translate: Translate): Promise<string> {
  const fd = new FormData();
  fd.append('file', await prepareUploadFile(file));
  fd.append('type', 'note-attachment');
  const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: fd });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    const errorMessage =
      errorData.error ||
      translate('error.uploadFailedStatus', {
        status: response.status,
        statusText: response.statusText,
      });
    const fileSuffix = file.name ? ` ${translate('error.fileName', { name: file.name })}` : '';
    throw new Error(`${errorMessage}${fileSuffix}`);
  }
  const { url } = await response.json();
  return url;
}

async function uploadAllAttachments(files: File[], translate: Translate): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    const url = await uploadNoteAttachment(file, translate);
    urls.push(url);
  }
  return urls;
}

function ExistingAttachmentsList({
  urls,
  onRemove,
}: {
  urls: string[];
  onRemove: (index: number) => void;
}) {
  if (urls.length === 0) {
    return null;
  }
  return (
    <div className="mb-3 space-y-2">
      {urls.map((url, idx) => (
        <ExistingAttachmentItem key={idx} url={url} onRemove={() => onRemove(idx)} />
      ))}
    </div>
  );
}

function AttachmentsEditSection({
  currentUrls,
  onRemoveUrl,
  selectedFileCount,
  onFilesChange,
}: {
  currentUrls: string[];
  onRemoveUrl: (index: number) => void;
  selectedFileCount: number;
  onFilesChange: (files: File[]) => void;
}) {
  const translate = useTranslations('bookings.notes');
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">
        {translate('field.attachments')}
      </label>
      <ExistingAttachmentsList urls={currentUrls} onRemove={onRemoveUrl} />
      <FilePickerButton
        inputId="edit-attachment-upload"
        selectedCount={selectedFileCount}
        emptyLabel={translate('field.uploadNew')}
        onChange={onFilesChange}
      />
    </div>
  );
}

type BuildUrlsParams = {
  currentUrls: string[];
  selectedFiles: File[];
  setUploading: (value: boolean) => void;
  translate: Translate;
};

async function buildUpdatedAttachmentUrls(params: BuildUrlsParams): Promise<string[]> {
  const { currentUrls, selectedFiles, setUploading, translate } = params;
  const nextUrls = [...currentUrls];
  if (selectedFiles.length > 0) {
    setUploading(true);
    const newUrls = await uploadAllAttachments(selectedFiles, translate);
    nextUrls.push(...newUrls);
    setUploading(false);
  }
  return nextUrls;
}

type SaveEditNoteParams = {
  note: { id: string; note_text: string; attachments?: string[] | null } | null;
  noteText: string;
  currentAttachmentUrls: string[];
  selectedFiles: File[];
  onSave: (
    noteId: string,
    noteData: { note_text: string; attachments?: string[] | null },
  ) => Promise<void>;
  onClose: () => void;
  setSaving: (v: boolean) => void;
  setUploading: (v: boolean) => void;
  translate: Translate;
};

async function executeEditSaveNote(params: SaveEditNoteParams) {
  const {
    note,
    noteText,
    currentAttachmentUrls,
    selectedFiles,
    onSave,
    onClose,
    setSaving,
    setUploading,
    translate,
  } = params;
  if (!note || !noteText.trim()) {
    return;
  }
  setSaving(true);
  try {
    const updatedUrls = await buildUpdatedAttachmentUrls({
      currentUrls: currentAttachmentUrls,
      selectedFiles,
      setUploading,
      translate,
    });
    await onSave(note.id, { note_text: noteText, attachments: updatedUrls });
    onClose();
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : translate('error.updateFailed');
    alert(msg);
  } finally {
    setSaving(false);
    setUploading(false);
  }
}

export default function BookingNoteEditModal({
  isOpen,
  onClose,
  onSave,
  note,
}: BookingNoteEditModalProps) {
  const translate = useTranslations('bookings.notes');
  const [noteText, setNoteText] = useState(note?.note_text || '');
  const [saving, setSaving] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [currentAttachmentUrls, setCurrentAttachmentUrls] = useState<string[]>(
    Array.isArray(note?.attachments) ? note.attachments : [],
  );
  const isBusy = saving || uploading;

  const handleRemoveAttachment = (index: number) =>
    setCurrentAttachmentUrls(currentAttachmentUrls.filter((_, i) => i !== index));

  const handleSave = () =>
    executeEditSaveNote({
      note,
      noteText,
      currentAttachmentUrls,
      selectedFiles,
      onSave,
      onClose,
      setSaving,
      setUploading,
      translate,
    });

  return (
    <StandardModal
      isOpen={isOpen}
      title={translate('title.bookingEdit')}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <NoteTextArea value={noteText} onChange={setNoteText} />
        <AttachmentsEditSection
          currentUrls={currentAttachmentUrls}
          onRemoveUrl={handleRemoveAttachment}
          selectedFileCount={selectedFiles.length}
          onFilesChange={setSelectedFiles}
        />
        <ModalActionButtons isBusy={isBusy} onCancel={onClose} onSave={handleSave} />
      </div>
    </StandardModal>
  );
}
