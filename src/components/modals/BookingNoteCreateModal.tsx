'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { prepareUploadFile } from '@/lib/utils/prepare-upload-file';

import { FilePickerButton, ModalActionButtons, NoteTextArea } from './NoteFormFields';
import StandardModal from './StandardModal';

import type { Translate } from '@/lib/i18n/translate';

interface BookingNoteCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (noteData: { note_text: string; attachments?: string[] }) => Promise<void>;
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

function FileUploadField({
  selectedCount,
  onChange,
  inputId,
}: {
  selectedCount: number;
  onChange: (files: File[]) => void;
  inputId: string;
}) {
  const translate = useTranslations('bookings.notes');
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">
        {translate('field.attachment')}{' '}
        <span className="text-sm font-normal text-gray-500">{translate('field.optional')}</span>
      </label>
      <FilePickerButton
        inputId={inputId}
        selectedCount={selectedCount}
        emptyLabel={translate('field.upload')}
        onChange={onChange}
      />
    </div>
  );
}

type SaveAttachmentsParams = {
  noteText: string;
  selectedFiles: File[];
  onSave: (noteData: { note_text: string; attachments?: string[] }) => Promise<void>;
  setUploading: (value: boolean) => void;
  translate: Translate;
};

async function saveNoteWithAttachments(params: SaveAttachmentsParams) {
  const { noteText, selectedFiles, onSave, setUploading, translate } = params;
  let attachmentUrls: string[] = [];
  if (selectedFiles.length > 0) {
    setUploading(true);
    attachmentUrls = await uploadAllAttachments(selectedFiles, translate);
    setUploading(false);
  }
  await onSave({
    note_text: noteText,
    attachments: attachmentUrls.length > 0 ? attachmentUrls : undefined,
  });
}

type SaveNoteParams = {
  noteText: string;
  selectedFiles: File[];
  onSave: (noteData: { note_text: string; attachments?: string[] }) => Promise<void>;
  onClose: () => void;
  setSaving: (v: boolean) => void;
  setUploading: (v: boolean) => void;
  setNoteText: (v: string) => void;
  setSelectedFiles: (v: File[]) => void;
  translate: Translate;
};

async function executeSaveNote(params: SaveNoteParams) {
  const {
    noteText,
    selectedFiles,
    onSave,
    onClose,
    setSaving,
    setUploading,
    setNoteText,
    setSelectedFiles,
    translate,
  } = params;
  if (!noteText.trim()) {
    alert(translate('error.fillNote'));
    return;
  }
  setSaving(true);
  try {
    await saveNoteWithAttachments({ noteText, selectedFiles, onSave, setUploading, translate });
    setNoteText('');
    setSelectedFiles([]);
    onClose();
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : translate('error.saveFailed');
    alert(msg);
  } finally {
    setSaving(false);
    setUploading(false);
  }
}

export default function BookingNoteCreateModal({
  isOpen,
  onClose,
  onSave,
}: BookingNoteCreateModalProps) {
  const translate = useTranslations('bookings.notes');
  const [noteText, setNoteText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const isBusy = saving || uploading;

  const handleCancel = () => {
    setNoteText('');
    setSelectedFiles([]);
    onClose();
  };

  const handleSave = () =>
    executeSaveNote({
      noteText,
      selectedFiles,
      onSave,
      onClose,
      setSaving,
      setUploading,
      setNoteText,
      setSelectedFiles,
      translate,
    });

  return (
    <StandardModal
      isOpen={isOpen}
      title={translate('title.bookingCreate')}
      onClose={handleCancel}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <NoteTextArea value={noteText} onChange={setNoteText} />
        <FileUploadField
          selectedCount={selectedFiles.length}
          onChange={setSelectedFiles}
          inputId="attachment-upload"
        />
        <ModalActionButtons isBusy={isBusy} onCancel={handleCancel} onSave={handleSave} />
      </div>
    </StandardModal>
  );
}
