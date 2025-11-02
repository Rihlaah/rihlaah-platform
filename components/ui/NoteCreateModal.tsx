'use client'

import { useState } from 'react'
import StandardModal from './StandardModal'

interface NoteCreateModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (noteData: {
    contact_method: string
    contact_reason: string
    note_text: string
    attachment_url?: string
    attachment_urls?: string[]
  }) => Promise<void>
}

export default function NoteCreateModal({ isOpen, onClose, onSave }: NoteCreateModalProps) {
  const [formData, setFormData] = useState({
    contact_method: '',
    contact_reason: '',
    note_text: '',
    attachment_url: ''
  })
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (files && files.length) {
      setSelectedFiles(Array.from(files))
    }
  }

  const handleSave = async () => {
    if (!formData.contact_method || !formData.contact_reason || !formData.note_text) {
      alert('Vul alle verplichte velden in')
      return
    }

    setSaving(true)
    try {
      let attachmentUrls: string[] = []
      
      // Upload bestanden indien geselecteerd
      if (selectedFiles.length > 0) {
        setUploading(true)
        for (const file of selectedFiles) {
          const fd = new FormData()
          fd.append('file', file)
          fd.append('type', 'note-attachment')
          const response = await fetch('/api/upload/note-attachment', { method: 'POST', body: fd })
          if (!response.ok) throw new Error('Upload mislukt')
          const { url } = await response.json()
          attachmentUrls.push(url)
        }
        setUploading(false)
      }

      await onSave({
        contact_method: formData.contact_method,
        contact_reason: formData.contact_reason,
        note_text: formData.note_text,
        attachment_urls: attachmentUrls.length ? attachmentUrls : undefined
      })

      // Reset form
      setFormData({
        contact_method: '',
        contact_reason: '',
        note_text: '',
        attachment_url: ''
      })
      setSelectedFile(null)
      setSelectedFiles([])
      onClose()
    } catch (error) {
      console.error('Error saving note:', error)
      alert('Er is een fout opgetreden bij het opslaan van de notitie')
    } finally {
      setSaving(false)
      setUploading(false)
    }
  }

  const handleCancel = () => {
    setFormData({
      contact_method: '',
      contact_reason: '',
      note_text: '',
      attachment_url: ''
    })
    setSelectedFile(null)
    onClose()
  }

  return (
    <StandardModal
      isOpen={isOpen}
      title="Notitie / contactmoment aanmaken"
      onClose={handleCancel}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        {/* Contactmethode */}
        <div>
          <label className="block text-base font-bold text-gray-800 mb-2">
            Contactmethode
          </label>
          <select
            value={formData.contact_method}
            onChange={(e) => setFormData({...formData, contact_method: e.target.value})}
            className="w-full px-4 py-3 border-2 border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800"
          >
            <option value="">Contactmethode</option>
            <option value="Telefoon">Telefoon</option>
            <option value="E-mail">E-mail</option>
            <option value="Whatsapp">Whatsapp</option>
            <option value="In persoon">In persoon</option>
          </select>
        </div>

        {/* Reden */}
        <div>
          <label className="block text-base font-bold text-gray-800 mb-2">
            Reden
          </label>
          <select
            value={formData.contact_reason}
            onChange={(e) => setFormData({...formData, contact_reason: e.target.value})}
            className="w-full px-4 py-3 border-2 border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800"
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

        {/* Notitie */}
        <div>
          <label className="block text-base font-bold text-gray-800 mb-2">
            Notitie
          </label>
          <textarea
            value={formData.note_text}
            onChange={(e) => setFormData({...formData, note_text: e.target.value})}
            rows={5}
            className="w-full px-4 py-3 border-2 border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 resize-none"
            placeholder="Voer hier uw notitie in..."
          />
        </div>

        {/* Bijlage */}
        <div>
          <label className="block text-base font-bold text-gray-800 mb-2">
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
              className="w-full px-4 py-3 border-2 border-yellow-400 rounded-lg cursor-pointer flex items-center justify-center text-yellow-400 font-bold hover:bg-yellow-50 transition-colors"
            >
              {selectedFiles.length > 0 ? `${selectedFiles.length} bestand(en) geselecteerd` : 'Upload bijlage(n)'}
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end space-x-4 pt-4">
          <button
            onClick={handleCancel}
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
