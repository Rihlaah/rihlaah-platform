'use client';

import { useEffect, useRef, useState } from 'react';

import { MoreHorizontal, Paperclip } from 'lucide-react';

import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import BookingNoteCreateModal from '@/components/modals/BookingNoteCreateModal';
import BookingNoteEditModal from '@/components/modals/BookingNoteEditModal';

interface BookingNote {
  id: string;
  note_text: string;
  attachments: string[];
  created_at: string;
  updated_at: string;
  author_name: string;
  author_id: string | null;
}

interface BookingNotesSectionProps {
  bookingId: string;
  notes: BookingNote[];
  onNotesChange: () => void;
}

function formatDateTime(dateString: string) {
  const date = new Date(dateString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}-${month}-${year} ${hours}:${minutes}`;
}

async function getSessionToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  return session.access_token;
}

async function authenticatedFetch(url: string, options: RequestInit) {
  const token = await getSessionToken();
  const organizationId = getCurrentOrganizationId();
  const baseHeaders: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  if (organizationId) {
    baseHeaders['X-Organization-Id'] = organizationId;
  }
  const response = await fetch(url, {
    ...options,
    headers: { ...baseHeaders, ...options.headers },
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
  }
  return response;
}

function NoteAttachments({ attachments }: { attachments: string[] }) {
  if (!attachments || attachments.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {attachments.map((url, idx) => (
        <a
          key={idx}
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900"
        >
          <Paperclip className="h-4 w-4" />
          <span>Bijlage {idx + 1}</span>
        </a>
      ))}
    </div>
  );
}

function NoteDropdownMenu({
  menuRef,
  onEdit,
  onCreateAction,
  onDelete,
}: {
  menuRef: (el: HTMLDivElement | null) => void;
  onEdit: () => void;
  onCreateAction: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      ref={menuRef}
      className="absolute right-0 z-10 mt-2 w-48 rounded-lg border border-gray-200 bg-white shadow-lg"
    >
      <button
        type="button"
        onClick={onEdit}
        className="block w-full rounded-t-lg px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
      >
        Bewerken
      </button>
      <button
        type="button"
        onClick={onCreateAction}
        className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
      >
        Actie aanmaken
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="block w-full rounded-b-lg px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
      >
        Verwijderen
      </button>
    </div>
  );
}

function NoteCard({
  note,
  isMenuOpen,
  onToggleMenu,
  menuRef,
  onEdit,
  onCreateAction,
  onDelete,
}: {
  note: BookingNote;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  menuRef: (el: HTMLDivElement | null) => void;
  onEdit: () => void;
  onCreateAction: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="relative rounded-lg border border-gray-200 bg-white p-4">
      <div className="absolute top-4 right-4">
        <button
          type="button"
          onClick={onToggleMenu}
          className="text-gray-400 transition-colors hover:text-gray-600"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
        {isMenuOpen && (
          <NoteDropdownMenu
            menuRef={menuRef}
            onEdit={onEdit}
            onCreateAction={onCreateAction}
            onDelete={onDelete}
          />
        )}
      </div>
      <div className="pr-12">
        <p className="mb-4 whitespace-pre-wrap text-gray-900">{note.note_text}</p>
        <NoteAttachments attachments={note.attachments} />
        <div className="text-sm text-gray-500">
          {note.author_name} {formatDateTime(note.created_at)}
        </div>
      </div>
    </div>
  );
}

async function createNote(
  bookingId: string,
  noteData: { note_text: string; attachments?: string[] },
  onNotesChange: () => void,
) {
  try {
    await authenticatedFetch(`/api/organizer/bookings/${bookingId}/notes`, {
      method: 'POST',
      body: JSON.stringify(noteData),
    });
    onNotesChange();
  } catch (error: unknown) {
    console.error('Error creating note:', error);
    alert(error instanceof Error ? error.message : 'Fout bij aanmaken notitie');
    throw error;
  }
}

type UpdateNoteParams = {
  bookingId: string;
  noteId: string;
  noteData: { note_text: string; attachments?: string[] | null };
  onNotesChange: () => void;
};

async function updateNote({ bookingId, noteId, noteData, onNotesChange }: UpdateNoteParams) {
  try {
    await authenticatedFetch(`/api/organizer/bookings/${bookingId}/notes/${noteId}`, {
      method: 'PATCH',
      body: JSON.stringify(noteData),
    });
    onNotesChange();
  } catch (error: unknown) {
    console.error('Error updating note:', error);
    alert(error instanceof Error ? error.message : 'Fout bij bijwerken notitie');
    throw error;
  }
}

type DeleteNoteParams = {
  bookingId: string;
  noteId: string;
  onNotesChange: () => void;
  onMenuClose: () => void;
};

async function deleteNote({ bookingId, noteId, onNotesChange, onMenuClose }: DeleteNoteParams) {
  if (!confirm('Weet je zeker dat je deze notitie wilt verwijderen?')) {
    return;
  }
  try {
    await authenticatedFetch(`/api/organizer/bookings/${bookingId}/notes/${noteId}`, {
      method: 'DELETE',
    });
    onNotesChange();
    onMenuClose();
  } catch (error: unknown) {
    console.error('Error deleting note:', error);
    alert(error instanceof Error ? error.message : 'Fout bij verwijderen notitie');
  }
}

function NotesList({
  notes,
  openMenuId,
  menuRefs,
  onToggleMenu,
  onEdit,
  onDelete,
  onCloseMenu,
}: {
  notes: BookingNote[];
  openMenuId: string | null;
  menuRefs: React.MutableRefObject<{ [key: string]: HTMLDivElement | null }>;
  onToggleMenu: (noteId: string) => void;
  onEdit: (note: BookingNote) => void;
  onDelete: (noteId: string) => void;
  onCloseMenu: () => void;
}) {
  if (notes.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-gray-500">Er zijn nog geen notities. Maak een nieuwe notitie aan.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {notes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          isMenuOpen={openMenuId === note.id}
          onToggleMenu={() => onToggleMenu(note.id)}
          menuRef={(el) => {
            menuRefs.current[note.id] = el;
          }}
          onEdit={() => onEdit(note)}
          onCreateAction={onCloseMenu}
          onDelete={() => onDelete(note.id)}
        />
      ))}
    </div>
  );
}

function useMenuOutsideClick(
  openMenuId: string | null,
  menuRefs: React.MutableRefObject<{ [key: string]: HTMLDivElement | null }>,
  setOpenMenuId: (id: string | null) => void,
) {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!openMenuId) {
        return;
      }
      const menuElement = menuRefs.current[openMenuId];
      if (menuElement && !menuElement.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenuId, menuRefs, setOpenMenuId]);
}

function useNoteEditHandlers(bookingId: string, onNotesChange: () => void) {
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingNote, setEditingNote] = useState<BookingNote | null>(null);

  const openEditModal = (note: BookingNote) => {
    setEditingNote(note);
    setShowEditModal(true);
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setEditingNote(null);
  };

  const handleUpdateNote = async (
    noteId: string,
    noteData: { note_text: string; attachments?: string[] | null },
  ) => {
    await updateNote({ bookingId, noteId, noteData, onNotesChange });
    closeEditModal();
  };

  return { showEditModal, editingNote, openEditModal, closeEditModal, handleUpdateNote };
}

function NotesPanel({
  notes,
  bookingId,
  openMenuId,
  menuRefs,
  onNotesChange,
  onToggleMenu,
  onEdit,
  onOpenCreate,
}: {
  notes: BookingNote[];
  bookingId: string;
  openMenuId: string | null;
  menuRefs: React.MutableRefObject<{ [key: string]: HTMLDivElement | null }>;
  onNotesChange: () => void;
  onToggleMenu: (noteId: string) => void;
  onEdit: (note: BookingNote) => void;
  onOpenCreate: () => void;
}) {
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-800">Notities</h2>
        <button
          type="button"
          onClick={onOpenCreate}
          className="rounded bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
        >
          Nieuw
        </button>
      </div>
      <NotesList
        notes={notes}
        openMenuId={openMenuId}
        menuRefs={menuRefs}
        onToggleMenu={onToggleMenu}
        onEdit={onEdit}
        onDelete={(noteId) =>
          deleteNote({ bookingId, noteId, onNotesChange, onMenuClose: () => onToggleMenu('') })
        }
        onCloseMenu={() => onToggleMenu('')}
      />
    </div>
  );
}

function NotesModals({
  bookingId,
  showCreateModal,
  showEditModal,
  editingNote,
  onNotesChange,
  onCloseCreate,
  onCloseEdit,
  onUpdateNote,
}: {
  bookingId: string;
  showCreateModal: boolean;
  showEditModal: boolean;
  editingNote: BookingNote | null;
  onNotesChange: () => void;
  onCloseCreate: () => void;
  onCloseEdit: () => void;
  onUpdateNote: (
    noteId: string,
    noteData: { note_text: string; attachments?: string[] | null },
  ) => Promise<void>;
}) {
  return (
    <>
      <BookingNoteCreateModal
        isOpen={showCreateModal}
        onClose={onCloseCreate}
        onSave={(noteData) => createNote(bookingId, noteData, onNotesChange)}
      />
      <BookingNoteEditModal
        key={editingNote?.id ?? 'no-note'}
        isOpen={showEditModal}
        onClose={onCloseEdit}
        onSave={onUpdateNote}
        note={editingNote}
      />
    </>
  );
}

export default function BookingNotesSection({
  bookingId,
  notes,
  onNotesChange,
}: BookingNotesSectionProps) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const { showEditModal, editingNote, openEditModal, closeEditModal, handleUpdateNote } =
    useNoteEditHandlers(bookingId, onNotesChange);

  useMenuOutsideClick(openMenuId, menuRefs, setOpenMenuId);

  const handleEditClick = (note: BookingNote) => {
    openEditModal(note);
    setOpenMenuId(null);
  };

  const handleToggleMenu = (noteId: string) =>
    setOpenMenuId(noteId && openMenuId !== noteId ? noteId : null);

  return (
    <>
      <NotesPanel
        notes={notes}
        bookingId={bookingId}
        openMenuId={openMenuId}
        menuRefs={menuRefs}
        onNotesChange={onNotesChange}
        onToggleMenu={handleToggleMenu}
        onEdit={handleEditClick}
        onOpenCreate={() => setShowCreateModal(true)}
      />
      <NotesModals
        bookingId={bookingId}
        showCreateModal={showCreateModal}
        showEditModal={showEditModal}
        editingNote={editingNote}
        onNotesChange={onNotesChange}
        onCloseCreate={() => setShowCreateModal(false)}
        onCloseEdit={closeEditModal}
        onUpdateNote={handleUpdateNote}
      />
    </>
  );
}
