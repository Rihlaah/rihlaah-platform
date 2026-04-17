'use client';

import { useEffect, useState } from 'react';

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

export default function NoteEditModal({ isOpen, onClose, onSave, note }: NoteEditModalProps) {
  const [formData, setFormData] = useState({
    contact_method: '',
    contact_reason: '',
    note_text: '',
  });
  const [saving, setSaving] = useState(false);
  const [_selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [currentAttachmentUrls, setCurrentAttachmentUrls] = useState<string[]>([]);

  useEffect(() => {
    if (note) {
      setFormData({
        contact_method: note.contact_method || '',
        contact_reason: note.contact_reason || '',
        note_text: note.note_text || '',
      });
      const getAttachmentUrls = () => {
        if (Array.isArray(note.attachment_urls)) {
          return note.attachment_urls as string[];
        }
        if (note.attachment_url) {
          return [note.attachment_url];
        }
        return [];
      };
      const urls = getAttachmentUrls();
      setCurrentAttachmentUrls(urls);
      setSelectedFile(null);
      setSelectedFiles([]);
    }
  }, [note]);

  const handleSave = async () => {
    if (!note) {
      return;
    }
    if (!formData.contact_method || !formData.contact_reason || !formData.note_text) {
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
            throw new Error('Upload mislukt');
          }
          const { url } = await response.json();
          nextUrls.push(url);
        }
        setUploading(false);
      }

      await onSave(note.id, {
        contact_method: formData.contact_method,
        contact_reason: formData.contact_reason,
        note_text: formData.note_text,
        attachment_url: undefined,
        attachment_urls: nextUrls,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie / contactmoment bewerken"
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <div>
          <label className="mb-2 block text-base font-bold text-gray-800">Contactmethode</label>
          <select
            value={formData.contact_method}
            onChange={(e) => setFormData({ ...formData, contact_method: e.target.value })}
            className="w-full rounded-lg border-2 border-yellow-400 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          >
            <option value="">Contactmethode</option>
            <option value="Telefoon">Telefoon</option>
            <option value="E-mail">E-mail</option>
            <option value="Whatsapp">Whatsapp</option>
            <option value="In persoon">In persoon</option>
          </select>
        </div>

        <div>
          <label className="mb-2 block text-base font-bold text-gray-800">Reden</label>
          <select
            value={formData.contact_reason}
            onChange={(e) => setFormData({ ...formData, contact_reason: e.target.value })}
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

        <div>
          <label className="mb-2 block text-base font-bold text-gray-800">Notitie</label>
          <textarea
            value={formData.note_text}
            onChange={(e) => setFormData({ ...formData, note_text: e.target.value })}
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
