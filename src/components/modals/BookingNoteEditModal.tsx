'use client';

import { useState } from 'react';

import { prepareUploadFile } from '@/lib/utils/prepare-upload-file';

import StandardModal from './StandardModal';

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
        <div
          key={idx}
          className="flex items-center justify-between rounded-lg border-2 border-yellow-400 px-4 py-2"
        >
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="mr-4 truncate text-yellow-500 underline"
          >
            Huidige bijlage bekijken
          </a>
          <button
            type="button"
            onClick={() => onRemove(idx)}
            className="rounded-lg border-2 border-red-500 bg-white px-3 py-2 text-sm font-bold text-red-500 hover:bg-red-50"
          >
            Verwijderen
          </button>
        </div>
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
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">Bijlagen</label>
      <ExistingAttachmentsList urls={currentUrls} onRemove={onRemoveUrl} />
      <div className="relative">
        <input
          type="file"
          onChange={(e) => onFilesChange(e.target.files ? Array.from(e.target.files) : [])}
          className="hidden"
          id="edit-attachment-upload"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.heic,.heif"
          multiple
        />
        <label
          htmlFor="edit-attachment-upload"
          className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 border-yellow-400 px-4 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50"
        >
          {selectedFileCount > 0
            ? `${selectedFileCount} bestand(en) geselecteerd`
            : 'Upload nieuwe bijlage(n)'}
        </label>
      </div>
    </div>
  );
}

function NoteEditTextarea({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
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

function EditModalActionButtons({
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

async function buildUpdatedAttachmentUrls(
  currentUrls: string[],
  selectedFiles: File[],
  setUploading: (value: boolean) => void,
): Promise<string[]> {
  const nextUrls = [...currentUrls];
  if (selectedFiles.length > 0) {
    setUploading(true);
    const newUrls = await uploadAllAttachments(selectedFiles);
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
  } = params;
  if (!note || !noteText.trim()) {
    return;
  }
  setSaving(true);
  try {
    const updatedUrls = await buildUpdatedAttachmentUrls(
      currentAttachmentUrls,
      selectedFiles,
      setUploading,
    );
    await onSave(note.id, { note_text: noteText, attachments: updatedUrls });
    onClose();
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Er is een fout opgetreden bij het bijwerken van de notitie';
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
    });

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie bewerken"
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <NoteEditTextarea value={noteText} onChange={setNoteText} />
        <AttachmentsEditSection
          currentUrls={currentAttachmentUrls}
          onRemoveUrl={handleRemoveAttachment}
          selectedFileCount={selectedFiles.length}
          onFilesChange={setSelectedFiles}
        />
        <EditModalActionButtons isBusy={isBusy} onCancel={onClose} onSave={handleSave} />
      </div>
    </StandardModal>
  );
}
