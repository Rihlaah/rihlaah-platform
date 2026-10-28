'use client';

import { useState } from 'react';

import { HeicConversionError, prepareUploadFile } from '@/lib/utils/prepare-upload-file';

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

async function uploadFiles(files: File[]): Promise<string[]> {
  const attachmentUrls: string[] = [];
  for (const file of files) {
    const formData = new FormData();
    formData.append('file', await prepareUploadFile(file));
    formData.append('type', 'note-attachment');
    const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: formData });
    if (!response.ok) {
      throw new Error('Upload mislukt');
    }
    const { url } = await response.json();
    attachmentUrls.push(url);
  }
  return attachmentUrls;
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

function AttachmentUploadField({
  selectedFiles,
  onFilesChange,
}: {
  selectedFiles: File[];
  onFilesChange: (files: File[]) => void;
}) {
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length) {
      onFilesChange(Array.from(event.target.files));
    }
  };

  return (
    <div>
      <label className="mb-2 block text-base font-bold text-gray-800">
        Bijlage <span className="text-sm font-normal text-gray-500">(optioneel)</span>
      </label>
      <div className="relative">
        <input
          type="file"
          onChange={handleChange}
          className="hidden"
          id="attachment-upload"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.heic,.heif"
          multiple
        />
        <label
          htmlFor="attachment-upload"
          className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 border-yellow-400 px-4 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50"
        >
          {selectedFiles.length > 0
            ? `${selectedFiles.length} bestand(en) geselecteerd`
            : 'Upload bijlage(n)'}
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

type NoteFormData = typeof EMPTY_FORM;

type SaveNoteCallback = NoteCreateModalProps['onSave'];

async function buildAndSaveNote(
  formData: NoteFormData,
  selectedFiles: File[],
  onSave: SaveNoteCallback,
) {
  let attachmentUrls: string[] = [];
  if (selectedFiles.length > 0) {
    attachmentUrls = await uploadFiles(selectedFiles);
  }
  await onSave({
    contact_method: formData.contact_method,
    contact_reason: formData.contact_reason,
    note_text: formData.note_text,
    attachment_urls: attachmentUrls.length ? attachmentUrls : undefined,
  });
}

function useNoteCreateForm(onSave: SaveNoteCallback, onClose: () => void) {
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
      alert('Vul alle verplichte velden in');
      return;
    }
    setSaving(true);
    setUploading(selectedFiles.length > 0);
    try {
      await buildAndSaveNote(formData, selectedFiles, onSave);
      resetForm();
      onClose();
    } catch (error) {
      alert(
        error instanceof HeicConversionError
          ? error.message
          : 'Er is een fout opgetreden bij het opslaan van de notitie',
      );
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

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie / contactmoment aanmaken"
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
