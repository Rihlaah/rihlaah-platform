'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { HeicConversionError, prepareUploadFile } from '@/lib/utils/prepare-upload-file';

import {
  ContactMethodSelect,
  ContactReasonSelect,
  ExistingAttachmentItem,
  FilePickerButton,
  ModalActionButtons,
  NoteTextArea,
} from './NoteFormFields';
import StandardModal from './StandardModal';

interface NoteEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    noteId: string,
    noteData: {
      contact_method: string;
      contact_reason: string;
      note_text: string;
      attachment_url?: string | null;
      attachment_urls?: string[] | null;
    },
  ) => Promise<void>;
  note: {
    id: string;
    contact_method: string;
    contact_reason?: string | null;
    note_text: string;
    attachment_url?: string | null;
    attachment_urls?: string[] | null;
  } | null;
}

async function uploadFiles(files: File[], failureMessage: string): Promise<string[]> {
  const uploadedUrls: string[] = [];
  for (const file of files) {
    const formData = new FormData();
    formData.append('file', await prepareUploadFile(file));
    formData.append('type', 'note-attachment');
    const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: formData });
    if (!response.ok) {
      throw new Error(failureMessage);
    }
    const { url } = await response.json();
    uploadedUrls.push(url);
  }
  return uploadedUrls;
}

function resolveInitialAttachmentUrls(note: NoteEditModalProps['note']): string[] {
  if (Array.isArray(note?.attachment_urls)) {
    return note.attachment_urls as string[];
  }
  if (note?.attachment_url) {
    return [note.attachment_url];
  }
  return [];
}

function AttachmentEditField({
  currentUrls,
  selectedFiles,
  onRemoveUrl,
  onFilesChange,
}: {
  currentUrls: string[];
  selectedFiles: File[];
  onRemoveUrl: (index: number) => void;
  onFilesChange: (files: File[]) => void;
}) {
  const translate = useTranslations('bookings.notes');
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">
        {translate('field.attachments')}
      </label>
      {currentUrls.length > 0 && (
        <div className="mb-3 space-y-2">
          {currentUrls.map((url, idx) => (
            <ExistingAttachmentItem key={idx} url={url} onRemove={() => onRemoveUrl(idx)} />
          ))}
        </div>
      )}
      <FilePickerButton
        inputId="edit-attachment-upload"
        selectedCount={selectedFiles.length}
        emptyLabel={translate('field.uploadNew')}
        onChange={onFilesChange}
      />
    </div>
  );
}

function useSyncNoteFormData(params: {
  note: NoteEditModalProps['note'];
  setFormData: React.Dispatch<
    React.SetStateAction<{ contact_method: string; contact_reason: string; note_text: string }>
  >;
  setCurrentAttachmentUrls: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedFiles: React.Dispatch<React.SetStateAction<File[]>>;
}) {
  const { note, setFormData, setCurrentAttachmentUrls, setSelectedFiles } = params;
  useEffect(() => {
    if (note) {
      setFormData({
        contact_method: note.contact_method || '',
        contact_reason: note.contact_reason || '',
        note_text: note.note_text || '',
      });
      setCurrentAttachmentUrls(resolveInitialAttachmentUrls(note));
      setSelectedFiles([]);
    }
  }, [note, setFormData, setCurrentAttachmentUrls, setSelectedFiles]);
}

async function executeNoteSave(params: {
  note: NoteEditModalProps['note'];
  formData: { contact_method: string; contact_reason: string; note_text: string };
  selectedFiles: File[];
  currentAttachmentUrls: string[];
  uploadFailure: string;
  onSave: NoteEditModalProps['onSave'];
  onClose: () => void;
}) {
  if (
    !params.note ||
    !params.formData.contact_method ||
    !params.formData.contact_reason ||
    !params.formData.note_text
  ) {
    return;
  }
  const newUrls =
    params.selectedFiles.length > 0
      ? await uploadFiles(params.selectedFiles, params.uploadFailure)
      : [];
  await params.onSave(params.note.id, {
    contact_method: params.formData.contact_method,
    contact_reason: params.formData.contact_reason,
    note_text: params.formData.note_text,
    attachment_url: undefined,
    attachment_urls: [...params.currentAttachmentUrls, ...newUrls],
  });
  params.onClose();
}

async function executeNoteSaveReportingConversion(
  params: Parameters<typeof executeNoteSave>[0],
): Promise<void> {
  try {
    await executeNoteSave(params);
  } catch (error) {
    if (!(error instanceof HeicConversionError)) {
      throw error;
    }
    alert(error.message);
  }
}

function useNoteEditForm(
  note: NoteEditModalProps['note'],
  onSave: NoteEditModalProps['onSave'],
  onClose: () => void,
) {
  const translate = useTranslations('bookings.notes');
  const [formData, setFormData] = useState({
    contact_method: '',
    contact_reason: '',
    note_text: '',
  });
  const [saving, setSaving] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [currentAttachmentUrls, setCurrentAttachmentUrls] = useState<string[]>([]);

  useSyncNoteFormData({ note, setFormData, setCurrentAttachmentUrls, setSelectedFiles });

  const handleSave = async () => {
    setSaving(true);
    setUploading(selectedFiles.length > 0);
    try {
      await executeNoteSaveReportingConversion({
        note,
        formData,
        selectedFiles,
        currentAttachmentUrls,
        uploadFailure: translate('error.uploadFailed'),
        onSave,
        onClose,
      });
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  const removeAttachmentUrl = (index: number) => {
    setCurrentAttachmentUrls(currentAttachmentUrls.filter((_, idx) => idx !== index));
  };

  return {
    formData,
    setFormData,
    saving,
    uploading,
    selectedFiles,
    setSelectedFiles,
    currentAttachmentUrls,
    removeAttachmentUrl,
    handleSave,
  };
}

export default function NoteEditModal({ isOpen, onClose, onSave, note }: NoteEditModalProps) {
  const {
    formData,
    setFormData,
    saving,
    uploading,
    selectedFiles,
    setSelectedFiles,
    currentAttachmentUrls,
    removeAttachmentUrl,
    handleSave,
  } = useNoteEditForm(note, onSave, onClose);
  const translate = useTranslations('bookings.notes');

  return (
    <StandardModal
      isOpen={isOpen}
      title={translate('title.edit')}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <ContactMethodSelect
          value={formData.contact_method}
          onChange={(value) => setFormData({ ...formData, contact_method: value })}
        />
        <ContactReasonSelect
          value={formData.contact_reason}
          onChange={(value) => setFormData({ ...formData, contact_reason: value })}
        />
        <NoteTextArea
          value={formData.note_text}
          onChange={(value) => setFormData({ ...formData, note_text: value })}
        />
        <AttachmentEditField
          currentUrls={currentAttachmentUrls}
          selectedFiles={selectedFiles}
          onRemoveUrl={removeAttachmentUrl}
          onFilesChange={setSelectedFiles}
        />
        <ModalActionButtons isBusy={saving || uploading} onCancel={onClose} onSave={handleSave} />
      </div>
    </StandardModal>
  );
}
