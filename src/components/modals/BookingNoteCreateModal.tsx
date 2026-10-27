'use client';

import { useState } from 'react';

import { prepareUploadFile } from '@/lib/utils/prepare-upload-file';

import StandardModal from './StandardModal';

interface BookingNoteCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (noteData: { note_text: string; attachments?: string[] }) => Promise<void>;
}

async function uploadNoteAttachment(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', await prepareUploadFile(file));
  fd.append('type', 'note-attachment');
  const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: fd });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    const errorMessage =
      errorData.error || `Upload mislukt: ${response.status} ${response.statusText}`;
    throw new Error(`${errorMessage}${file.name ? ` (Bestand: ${file.name})` : ''}`);
  }
  const { url } = await response.json();
  return url;
}

async function uploadAllAttachments(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    const url = await uploadNoteAttachment(file);
    urls.push(url);
  }
  return urls;
}

function NoteTextarea({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">Notitie</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={5}
        className="w-full resize-none rounded-lg border-2 border-yellow-400 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
        placeholder="Voer hier uw notitie in..."
      />
    </div>
  );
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
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">
        Bijlage <span className="text-sm font-normal text-gray-500">(optioneel)</span>
      </label>
      <div className="relative">
        <input
          type="file"
          onChange={(e) => onChange(e.target.files ? Array.from(e.target.files) : [])}
          className="hidden"
          id={inputId}
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.heic,.heif"
          multiple
        />
        <label
          htmlFor={inputId}
          className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 border-yellow-400 px-4 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50"
        >
          {selectedCount > 0 ? `${selectedCount} bestand(en) geselecteerd` : 'Upload bijlage(n)'}
        </label>
      </div>
    </div>
  );
}

function ModalActionButtons({
  isBusy,
  onCancel,
  onSave,
}: {
  isBusy: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex justify-end space-x-4 pt-4">
      <button
        type="button"
        onClick={onCancel}
        disabled={isBusy}
        className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Annuleren
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isBusy}
        className="rounded-lg bg-yellow-400 px-6 py-3 font-bold text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isBusy ? 'Bezig...' : 'Opslaan'}
      </button>
    </div>
  );
}

type SaveAttachmentsParams = {
  noteText: string;
  selectedFiles: File[];
  onSave: (noteData: { note_text: string; attachments?: string[] }) => Promise<void>;
  setUploading: (value: boolean) => void;
};

async function saveNoteWithAttachments(params: SaveAttachmentsParams) {
  const { noteText, selectedFiles, onSave, setUploading } = params;
  let attachmentUrls: string[] = [];
  if (selectedFiles.length > 0) {
    setUploading(true);
    attachmentUrls = await uploadAllAttachments(selectedFiles);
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
  } = params;
  if (!noteText.trim()) {
    alert('Vul de notitie in');
    return;
  }
  setSaving(true);
  try {
    await saveNoteWithAttachments({ noteText, selectedFiles, onSave, setUploading });
    setNoteText('');
    setSelectedFiles([]);
    onClose();
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Er is een fout opgetreden bij het opslaan van de notitie';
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
    });

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie aanmaken"
      onClose={handleCancel}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <NoteTextarea value={noteText} onChange={setNoteText} />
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
