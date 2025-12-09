'use client'

import { useEffect, useState } from 'react'
import StandardModal from './StandardModal'

interface BookingNoteEditModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (noteId: string, noteData: {
    note_text: string
    attachments?: string[] | null
  }) => Promise<void>
  note: {
    id: string
    note_text: string
    attachments?: string[] | null
  } | null
}

export default function BookingNoteEditModal({ isOpen, onClose, onSave, note }: BookingNoteEditModalProps) {
  const [noteText, setNoteText] = useState('')
  const [saving, setSaving] = useState(false)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [currentAttachmentUrls, setCurrentAttachmentUrls] = useState<string[]>([])

  useEffect(() => {
    if (note) {
      setNoteText(note.note_text || '')
      const urls = Array.isArray(note.attachments) ? note.attachments : []
      setCurrentAttachmentUrls(urls)
      setSelectedFiles([])
    }
  }, [note])

  const handleSave = async () => {
    if (!note) return
    if (!noteText.trim()) return
    setSaving(true)
    try {
      let nextUrls: string[] = [...currentAttachmentUrls]
      if (selectedFiles.length > 0) {
        setUploading(true)
        for (const file of selectedFiles) {
          const fd = new FormData()
          fd.append('file', file)
          fd.append('type', 'note-attachment')
          const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: fd })
          if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
            const errorMessage = errorData.error || `Upload mislukt: ${response.status} ${response.statusText}`
            throw new Error(`${errorMessage}${file.name ? ` (Bestand: ${file.name})` : ''}`)
          }
          const { url } = await response.json()
          nextUrls.push(url)
        }
        setUploading(false)
      }

      await onSave(note.id, {
        note_text: noteText,
        attachments: nextUrls
      })
      onClose()
    } catch (error: any) {
      console.error('Error updating note:', error)
      const errorMessage = error?.message || 'Er is een fout opgetreden bij het bijwerken van de notitie'
      alert(errorMessage)
    } finally {
      setSaving(false)
      setUploading(false)
    }
  }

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
          <label className="block text-base font-bold text-gray-800 mb-2">Notitie</label>
          <textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={5}
            className="w-full px-4 py-3 border-2 border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 resize-none"
            placeholder="Voer hier uw notitie in..."
          />
        </div>

        {/* Bijlagen bewerken */}
        <div>
          <label className="block text-base font-bold text-gray-800 mb-2">Bijlagen</label>
          {currentAttachmentUrls.length > 0 && (
            <div className="space-y-2 mb-3">
              {currentAttachmentUrls.map((url, idx) => (
                <div key={idx} className="flex items-center justify-between border-2 border-yellow-400 rounded-lg px-4 py-2">
                  <a href={url} target="_blank" rel="noreferrer" className="text-yellow-500 underline truncate mr-4">Huidige bijlage bekijken</a>
                  <button
                    type="button"
                    onClick={() => setCurrentAttachmentUrls(currentAttachmentUrls.filter((_, i) => i !== idx))}
                    className="px-3 py-2 text-sm bg-white border-2 border-red-500 text-red-500 font-bold rounded-lg hover:bg-red-50"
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
              className="w-full px-4 py-3 border-2 border-yellow-400 rounded-lg cursor-pointer flex items-center justify-center text-yellow-400 font-bold hover:bg-yellow-50 transition-colors"
            >
              {selectedFiles.length > 0 ? `${selectedFiles.length} bestand(en) geselecteerd` : 'Upload nieuwe bijlage(n)'}
            </label>
          </div>
        </div>

        <div className="flex justify-end space-x-4 pt-4">
          <button
            onClick={onClose}
            disabled={saving || uploading}
            className="px-6 py-3 bg-white border-2 border-yellow-400 text-yellow-400 font-bold rounded-lg hover:bg-yellow-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Annuleren
          </button>
          <button
            onClick={handleSave}
            disabled={saving || uploading}
            className="px-6 py-3 bg-yellow-400 text-white font-bold rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving || uploading ? 'Bezig...' : 'Opslaan'}
          </button>
        </div>
      </div>
    </StandardModal>
  )
}

