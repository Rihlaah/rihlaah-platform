'use client'

import { useState, useEffect, useRef } from 'react'
import { MoreHorizontal, Paperclip } from 'lucide-react'
import BookingNoteCreateModal from './BookingNoteCreateModal'
import BookingNoteEditModal from './BookingNoteEditModal'
import { supabase } from '@/lib/supabaseClient'

interface BookingNote {
  id: string
  note_text: string
  attachments: string[]
  created_at: string
  updated_at: string
  author_name: string
  author_id: string | null
}

interface BookingNotesSectionProps {
  bookingId: string
  notes: BookingNote[]
  onNotesChange: () => void
}

export default function BookingNotesSection({ 
  bookingId, 
  notes, 
  onNotesChange
}: BookingNotesSectionProps) {
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingNote, setEditingNote] = useState<BookingNote | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const menuRefs = useRef<{ [key: string]: HTMLDivElement | null }>({})

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openMenuId) {
        const menuElement = menuRefs.current[openMenuId]
        if (menuElement && !menuElement.contains(event.target as Node)) {
          setOpenMenuId(null)
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [openMenuId])

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString)
    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    return `${day}-${month}-${year} ${hours}:${minutes}`
  }

  const handleCreateNote = async (noteData: { note_text: string; attachments?: string[] }) => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      const response = await fetch(`/api/organizer/bookings/${bookingId}/notes`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(noteData),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
      }

      onNotesChange()
      setShowCreateModal(false)
    } catch (error: any) {
      console.error('Error creating note:', error)
      alert(error.message || 'Er is een fout opgetreden bij het aanmaken van de notitie')
    }
  }

  const handleUpdateNote = async (noteId: string, noteData: { note_text: string; attachments?: string[] | null }) => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      const response = await fetch(`/api/organizer/bookings/${bookingId}/notes/${noteId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(noteData),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
      }

      onNotesChange()
      setShowEditModal(false)
      setEditingNote(null)
    } catch (error: any) {
      console.error('Error updating note:', error)
      alert(error.message || 'Er is een fout opgetreden bij het bijwerken van de notitie')
    }
  }

  const handleDeleteNote = async (noteId: string) => {
    if (!confirm('Weet je zeker dat je deze notitie wilt verwijderen?')) {
      return
    }

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      const response = await fetch(`/api/organizer/bookings/${bookingId}/notes/${noteId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
        },
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
      }

      onNotesChange()
      setOpenMenuId(null)
    } catch (error: any) {
      console.error('Error deleting note:', error)
      alert(error.message || 'Er is een fout opgetreden bij het verwijderen van de notitie')
    }
  }

  const handleCreateAction = (noteId: string) => {
    // Placeholder - log for now
    console.log('Create action for note:', noteId)
    setOpenMenuId(null)
  }

  return (
    <>
      <div className="bg-white rounded-lg shadow p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-gray-800">Notities</h2>
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-yellow-400 text-black font-medium px-4 py-2 rounded hover:bg-yellow-500 transition-colors"
          >
            Nieuw
          </button>
        </div>

        {/* Notes List */}
        {notes.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500">
              Er zijn nog geen notities. Maak een nieuwe notitie aan.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {notes.map((note) => (
              <div
                key={note.id}
                className="border border-gray-200 rounded-lg p-4 bg-white relative"
              >
                {/* Dropdown Menu Button */}
                <div className="absolute top-4 right-4">
                  <button
                    onClick={() => setOpenMenuId(openMenuId === note.id ? null : note.id)}
                    className="text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                  
                  {/* Dropdown Menu */}
                  {openMenuId === note.id && (
                    <div
                      ref={(el) => { menuRefs.current[note.id] = el }}
                      className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-10"
                    >
                      <button
                        onClick={() => {
                          setEditingNote(note)
                          setShowEditModal(true)
                          setOpenMenuId(null)
                        }}
                        className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-t-lg"
                      >
                        Bewerken
                      </button>
                      <button
                        onClick={() => handleCreateAction(note.id)}
                        className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        Actie aanmaken
                      </button>
                      <button
                        onClick={() => handleDeleteNote(note.id)}
                        className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-b-lg"
                      >
                        Verwijderen
                      </button>
                    </div>
                  )}
                </div>

                {/* Note Content */}
                <div className="pr-12">
                  <p className="text-gray-900 mb-4 whitespace-pre-wrap">{note.note_text}</p>

                  {/* Attachments */}
                  {note.attachments && note.attachments.length > 0 && (
                    <div className="mb-4 flex flex-wrap gap-2">
                      {note.attachments.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900"
                        >
                          <Paperclip className="w-4 h-4" />
                          <span>Bijlage {idx + 1}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Footer */}
                  <div className="text-sm text-gray-500">
                    {note.author_name} {formatDateTime(note.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modals */}
      <BookingNoteCreateModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSave={handleCreateNote}
      />

      <BookingNoteEditModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false)
          setEditingNote(null)
        }}
        onSave={handleUpdateNote}
        note={editingNote}
      />
    </>
  )
}

