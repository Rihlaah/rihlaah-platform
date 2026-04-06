'use client';

import { useEffect, useState } from 'react';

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

export default function BookingNoteEditModal({
  isOpen,
  onClose,
  onSave,
  note,
}: BookingNoteEditModalProps) {
  const [noteText, setNoteText] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [currentAttachmentUrls, setCurrentAttachmentUrls] = useState<string[]>([]);

  useEffect(() => {
    if (note) {
      setNoteText(note.note_text || '');
      const urls = Array.isArray(note.attachments) ? note.attachments : [];
      setCurrentAttachmentUrls(urls);
      setSelectedFiles([]);
    }
  }, [note]);

  const handleSave = async () => {
    if (!note) {
      return;
    }
    if (!noteText.trim()) {
      return;
    }
    setSaving(true);
    try {
      const nextUrls: string[] = [...currentAttachmentUrls];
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
          nextUrls.push(url);
        }
        setUploading(false);
      }

      await onSave(note.id, {
        note_text: noteText,
        attachments: nextUrls,
      });
      onClose();
    } catch (error: unknown) {
      console.error('Error updating note:', error);
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het bijwerken van de notitie';
      alert(errorMessage);
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie bewerken"
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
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

        {/* Bijlagen bewerken */}
        <div>
          <label className="mb-2 block text-base font-bold text-gray-800">Bijlagen</label>
          {currentAttachmentUrls.length > 0 && (
            <div className="mb-3 space-y-2">
              {currentAttachmentUrls.map((url, idx) => (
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
                    onClick={() =>
                      setCurrentAttachmentUrls(currentAttachmentUrls.filter((_, i) => i !== idx))
                    }
                    className="rounded-lg border-2 border-red-500 bg-white px-3 py-2 text-sm font-bold text-red-500 hover:bg-red-50"
                  >
                    Verwijderen
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="relative">
            <input
              type="file"
              onChange={(e) => setSelectedFiles(e.target.files ? Array.from(e.target.files) : [])}
              className="hidden"
              id="edit-attachment-upload"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif"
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

        <div className="flex justify-end space-x-4 pt-4">
          <button
            onClick={onClose}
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
