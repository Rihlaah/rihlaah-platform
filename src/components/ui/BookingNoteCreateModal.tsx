'use client';

import { useState } from 'react';

import StandardModal from './StandardModal';

interface BookingNoteCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (noteData: { note_text: string; attachments?: string[] }) => Promise<void>;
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

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length) {
      setSelectedFiles(Array.from(files));
    }
  };

  const handleSave = async () => {
    if (!noteText.trim()) {
      alert('Vul de notitie in');
      return;
    }

    setSaving(true);
    try {
      const attachmentUrls: string[] = [];

      // Upload bestanden indien geselecteerd
      if (selectedFiles.length > 0) {
        setUploading(true);
        for (const file of selectedFiles) {
          const fd = new FormData();
          fd.append('file', file);
          fd.append('type', 'note-attachment');
          const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: fd });
          if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
            const errorMessage =
              errorData.error || `Upload mislukt: ${response.status} ${response.statusText}`;
            throw new Error(`${errorMessage}${file.name ? ` (Bestand: ${file.name})` : ''}`);
          }
          const { url } = await response.json();
          attachmentUrls.push(url);
        }
        setUploading(false);
      }

      await onSave({
        note_text: noteText,
        attachments: attachmentUrls.length > 0 ? attachmentUrls : undefined,
      });

      // Reset form
      setNoteText('');
      setSelectedFiles([]);
      onClose();
    } catch (error: unknown) {
      console.error('Error saving note:', error);
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het opslaan van de notitie';
      alert(errorMessage);
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  const handleCancel = () => {
    setNoteText('');
    setSelectedFiles([]);
    onClose();
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie aanmaken"
      onClose={handleCancel}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        {/* Notitie */}
        <div>
          <label className="mb-2 block text-base font-bold text-gray-800">Notitie</label>
          <textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={5}
            className="w-full resize-none rounded-lg border-2 border-yellow-400 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            placeholder="Voer hier uw notitie in..."
          />
        </div>

        {/* Bijlage */}
        <div>
          <label className="mb-2 block text-base font-bold text-gray-800">
            Bijlage <span className="text-sm font-normal text-gray-500">(optioneel)</span>
          </label>
          <div className="relative">
            <input
              type="file"
              onChange={handleFileChange}
              className="hidden"
              id="attachment-upload"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif"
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

        {/* Action Buttons */}
        <div className="flex justify-end space-x-4 pt-4">
          <button
            onClick={handleCancel}
            disabled={saving || uploading}
            className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Annuleren
          </button>
          <button
            onClick={handleSave}
            disabled={saving || uploading}
            className="rounded-lg bg-yellow-400 px-6 py-3 font-bold text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving || uploading ? 'Bezig...' : 'Opslaan'}
          </button>
        </div>
      </div>
    </StandardModal>
  );
}
