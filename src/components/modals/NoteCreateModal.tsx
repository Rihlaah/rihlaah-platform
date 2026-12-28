'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { HeicConversionError, prepareUploadFile } from '@/lib/utils/prepare-upload-file';

import {
  ContactMethodSelect,
  ContactReasonSelect,
  FilePickerButton,
  ModalActionButtons,
  NoteTextArea,
} from './NoteFormFields';
import StandardModal from './StandardModal';

interface NoteCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (noteData: {
    contact_method: string;
    contact_reason: string;
    note_text: string;
    attachment_url?: string;
    attachment_urls?: string[];
  }) => Promise<void>;
}

const EMPTY_FORM = {
  contact_method: '',
  contact_reason: '',
  note_text: '',
  attachment_url: '',
};

async function uploadFiles(files: File[], failureMessage: string): Promise<string[]> {
  const attachmentUrls: string[] = [];
  for (const file of files) {
    const formData = new FormData();
    formData.append('file', await prepareUploadFile(file));
    formData.append('type', 'note-attachment');
    const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: formData });
    if (!response.ok) {
      throw new Error(failureMessage);
    }
    const { url } = await response.json();
    attachmentUrls.push(url);
  }
  return attachmentUrls;
}

function AttachmentUploadField({
  selectedFiles,
  onFilesChange,
}: {
  selectedFiles: File[];
  onFilesChange: (files: File[]) => void;
}) {
  const translate = useTranslations('bookings.notes');
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">
        {translate('field.attachment')}{' '}
        <span className="text-sm font-normal text-gray-500">{translate('field.optional')}</span>
      </label>
      <FilePickerButton
        inputId="attachment-upload"
        selectedCount={selectedFiles.length}
        emptyLabel={translate('field.upload')}
        onChange={(files) => files.length && onFilesChange(files)}
      />
    </div>
  );
}

type NoteFormData = typeof EMPTY_FORM;

type SaveNoteCallback = NoteCreateModalProps['onSave'];

async function buildAndSaveNote(
  formData: NoteFormData,
  selectedFiles: File[],
  options: { onSave: SaveNoteCallback; uploadFailure: string },
) {
  let attachmentUrls: string[] = [];
  if (selectedFiles.length > 0) {
    attachmentUrls = await uploadFiles(selectedFiles, options.uploadFailure);
  }
  await options.onSave({
    contact_method: formData.contact_method,
    contact_reason: formData.contact_reason,
    note_text: formData.note_text,
    attachment_urls: attachmentUrls.length ? attachmentUrls : undefined,
  });
}

function useNoteCreateForm(onSave: SaveNoteCallback, onClose: () => void) {
  const translate = useTranslations('bookings.notes');
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setFormData(EMPTY_FORM);
    setSelectedFiles([]);
  };

  const handleCancel = () => {
    resetForm();
    onClose();
  };

  const handleSave = async () => {
    if (!formData.contact_method || !formData.contact_reason || !formData.note_text) {
      alert(translate('error.fillAll'));
      return;
    }
    setSaving(true);
    setUploading(selectedFiles.length > 0);
    try {
      await buildAndSaveNote(formData, selectedFiles, {
        onSave,
        uploadFailure: translate('error.uploadFailed'),
      });
      resetForm();
      onClose();
    } catch (error) {
      alert(error instanceof HeicConversionError ? error.message : translate('error.saveFailed'));
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  return {
    formData,
    setFormData,
    selectedFiles,
    setSelectedFiles,
    saving,
    uploading,
    handleCancel,
    handleSave,
  };
}

export default function NoteCreateModal({ isOpen, onClose, onSave }: NoteCreateModalProps) {
  const {
    formData,
    setFormData,
    selectedFiles,
    setSelectedFiles,
    saving,
    uploading,
    handleCancel,
    handleSave,
  } = useNoteCreateForm(onSave, onClose);
  const translate = useTranslations('bookings.notes');

  return (
    <StandardModal
      isOpen={isOpen}
      title={translate('title.create')}
      onClose={handleCancel}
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
        <AttachmentUploadField selectedFiles={selectedFiles} onFilesChange={setSelectedFiles} />
        <ModalActionButtons
          isBusy={saving || uploading}
          onCancel={handleCancel}
          onSave={handleSave}
        />
      </div>
    </StandardModal>
  );
}
