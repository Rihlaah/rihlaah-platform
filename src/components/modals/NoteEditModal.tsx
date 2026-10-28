'use client';

import { useEffect, useState } from 'react';

import { HeicConversionError, prepareUploadFile } from '@/lib/utils/prepare-upload-file';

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

async function uploadFiles(files: File[]): Promise<string[]> {
  const uploadedUrls: string[] = [];
  for (const file of files) {
    const formData = new FormData();
    formData.append('file', await prepareUploadFile(file));
    formData.append('type', 'note-attachment');
    const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: formData });
    if (!response.ok) {
      throw new Error('Upload mislukt');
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

function ContactMethodSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">Contactmethode</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Contactmethode"
        className="w-full rounded-lg border-2 border-yellow-400 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        <option value="">Contactmethode</option>
        <option value="Telefoon">Telefoon</option>
        <option value="E-mail">E-mail</option>
        <option value="Whatsapp">Whatsapp</option>
        <option value="In persoon">In persoon</option>
      </select>
    </div>
  );
}

function ContactReasonSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">Reden</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Reden van contact"
        className="w-full rounded-lg border-2 border-yellow-400 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        <option value="">Reden</option>
        <option value="Informatie over pakketten">Informatie over pakketten</option>
        <option value="Boeking of betaling">Boeking of betaling</option>
        <option value="Visum of documenten">Visum of documenten</option>
        <option value="Voorbereiding en vertrek">Voorbereiding en vertrek</option>
        <option value="Kamer of groepsindeling">Kamer of groepsindeling</option>
        <option value="Hulp tijdens de reis">Hulp tijdens de reis</option>
        <option value="Klacht of probleem melden">Klacht of probleem melden</option>
        <option value="Overig">Overig</option>
      </select>
    </div>
  );
}

function NoteTextArea({ value, onChange }: { value: string; onChange: (value: string) => void }) {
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

function ExistingAttachmentItem({ url, onRemove }: { url: string; onRemove: () => void }) {
  return (
    <div className="flex items-center justify-between rounded-lg border-2 border-yellow-400 px-4 py-2">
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
        onClick={onRemove}
        className="rounded-lg border-2 border-red-500 bg-white px-3 py-2 text-sm font-bold text-red-500 hover:bg-red-50"
      >
        Verwijderen
      </button>
    </div>
  );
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
  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">Bijlagen</label>
      {currentUrls.length > 0 && (
        <div className="mb-3 space-y-2">
          {currentUrls.map((url, idx) => (
            <ExistingAttachmentItem key={idx} url={url} onRemove={() => onRemoveUrl(idx)} />
          ))}
        </div>
      )}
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
          {selectedFiles.length > 0
            ? `${selectedFiles.length} bestand(en) geselecteerd`
            : 'Upload nieuwe bijlage(n)'}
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
  const newUrls = params.selectedFiles.length > 0 ? await uploadFiles(params.selectedFiles) : [];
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

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie / contactmoment bewerken"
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
