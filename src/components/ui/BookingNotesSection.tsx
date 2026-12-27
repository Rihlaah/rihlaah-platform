'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { MoreHorizontal, Paperclip } from 'lucide-react';

import BookingNoteCreateModal from '@/components/modals/BookingNoteCreateModal';
import BookingNoteEditModal from '@/components/modals/BookingNoteEditModal';
import LocalDateTime from '@/components/time-zone/LocalDateTime';
import {
  useCreateBookingNote,
  useDeleteBookingNote,
  useUpdateBookingNote,
} from '@/hooks/queries/useBookings';

import type { Translate } from '@/lib/i18n/translate';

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
}

type NoteData = {
  note_text: string;
  attachments?: string[] | null;
  /** The note's `updated_at` as loaded; the server refuses the edit when it changed since. */
  expected_updated_at?: string | null;
};
type CreateNoteFn = (vars: { bookingId: string; noteData: NoteData }) => Promise<void>;
type UpdateNoteFn = (vars: {
  bookingId: string;
  noteId: string;
  noteData: NoteData;
}) => Promise<void>;
type DeleteNoteFn = (vars: { bookingId: string; noteId: string }) => Promise<void>;

function NoteAttachments({ attachments }: { attachments: string[] }) {
  const translate = useTranslations('bookings.notes');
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
          <span>{translate('field.attachmentNumber', { number: idx + 1 })}</span>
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
  const translate = useTranslations('bookings.notes');
  return (
    <div
      ref={menuRef}
      className="absolute end-0 z-10 mt-2 w-48 rounded-lg border border-gray-200 bg-white shadow-lg"
    >
      <button
        type="button"
        onClick={onEdit}
        className="block w-full rounded-t-lg px-4 py-2 text-start text-sm text-gray-700 hover:bg-gray-50"
      >
        {translate('action.edit')}
      </button>
      <button
        type="button"
        onClick={onCreateAction}
        className="block w-full px-4 py-2 text-start text-sm text-gray-700 hover:bg-gray-50"
      >
        {translate('action.createAction')}
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="block w-full rounded-b-lg px-4 py-2 text-start text-sm text-red-600 hover:bg-red-50"
      >
        {translate('action.remove')}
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
      <div className="absolute end-4 top-4">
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
      <div className="pe-12">
        <p dir="auto" className="mb-4 whitespace-pre-wrap text-gray-900" data-ph-mask>
          {note.note_text}
        </p>
        <NoteAttachments attachments={note.attachments} />
        <div className="text-sm text-gray-500">
          <span data-ph-mask>{note.author_name}</span> <LocalDateTime value={note.created_at} />
        </div>
      </div>
    </div>
  );
}

type CreateNoteParams = {
  createNoteMutation: CreateNoteFn;
  bookingId: string;
  noteData: NoteData;
  failureMessage: string;
};

async function createNote({
  createNoteMutation,
  bookingId,
  noteData,
  failureMessage,
}: CreateNoteParams) {
  try {
    await createNoteMutation({ bookingId, noteData });
  } catch (error: unknown) {
    alert(error instanceof Error ? error.message : failureMessage);
    throw error;
  }
}

type UpdateNoteParams = {
  updateNoteMutation: UpdateNoteFn;
  bookingId: string;
  noteId: string;
  noteData: NoteData;
};

// The edit modal shows a failure (e.g. the EDIT_CONFLICT notice) once, in its own catch.
async function updateNote({ updateNoteMutation, bookingId, noteId, noteData }: UpdateNoteParams) {
  await updateNoteMutation({ bookingId, noteId, noteData });
}

type DeleteNoteParams = {
  deleteNoteMutation: DeleteNoteFn;
  bookingId: string;
  noteId: string;
  onMenuClose: () => void;
  translate: Translate;
};

async function deleteNote({
  deleteNoteMutation,
  bookingId,
  noteId,
  onMenuClose,
  translate,
}: DeleteNoteParams) {
  if (!confirm(translate('section.confirmDelete'))) {
    return;
  }
  try {
    await deleteNoteMutation({ bookingId, noteId });
    onMenuClose();
  } catch (error: unknown) {
    alert(error instanceof Error ? error.message : translate('error.deleteFailed'));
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
  const translate = useTranslations('bookings.notes');
  if (notes.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-gray-500">{translate('section.empty')}</p>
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

function useNoteEditHandlers(bookingId: string, updateNoteMutation: UpdateNoteFn) {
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

  const handleUpdateNote = async (noteId: string, noteData: NoteData) => {
    const expected_updated_at = editingNote?.updated_at ?? null;
    await updateNote({
      updateNoteMutation,
      bookingId,
      noteId,
      noteData: { ...noteData, expected_updated_at },
    });
    closeEditModal();
  };

  return { showEditModal, editingNote, openEditModal, closeEditModal, handleUpdateNote };
}

function NotesPanelHeader({ onOpenCreate }: { onOpenCreate: () => void }) {
  const translate = useTranslations('bookings.notes');
  return (
    <div className="mb-6 flex items-center justify-between">
      <h2 className="text-xl font-semibold text-gray-800">{translate('section.title')}</h2>
      <button
        type="button"
        onClick={onOpenCreate}
        className="rounded bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
      >
        {translate('action.new')}
      </button>
    </div>
  );
}

function NotesPanel({
  notes,
  bookingId,
  openMenuId,
  menuRefs,
  deleteNoteMutation,
  onToggleMenu,
  onEdit,
  onOpenCreate,
}: {
  notes: BookingNote[];
  bookingId: string;
  openMenuId: string | null;
  menuRefs: React.MutableRefObject<{ [key: string]: HTMLDivElement | null }>;
  deleteNoteMutation: DeleteNoteFn;
  onToggleMenu: (noteId: string) => void;
  onEdit: (note: BookingNote) => void;
  onOpenCreate: () => void;
}) {
  const translate = useTranslations('bookings.notes');
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <NotesPanelHeader onOpenCreate={onOpenCreate} />
      <NotesList
        notes={notes}
        openMenuId={openMenuId}
        menuRefs={menuRefs}
        onToggleMenu={onToggleMenu}
        onEdit={onEdit}
        onDelete={(noteId) =>
          deleteNote({
            deleteNoteMutation,
            bookingId,
            noteId,
            onMenuClose: () => onToggleMenu(''),
            translate,
          })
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
  createNoteMutation,
  onCloseCreate,
  onCloseEdit,
  onUpdateNote,
}: {
  bookingId: string;
  showCreateModal: boolean;
  showEditModal: boolean;
  editingNote: BookingNote | null;
  createNoteMutation: CreateNoteFn;
  onCloseCreate: () => void;
  onCloseEdit: () => void;
  onUpdateNote: (noteId: string, noteData: NoteData) => Promise<void>;
}) {
  const translate = useTranslations('bookings.notes');
  return (
    <>
      <BookingNoteCreateModal
        isOpen={showCreateModal}
        onClose={onCloseCreate}
        onSave={(noteData) =>
          createNote({
            createNoteMutation,
            bookingId,
            noteData,
            failureMessage: translate('error.createFailed'),
          })
        }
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

export default function BookingNotesSection({ bookingId, notes }: BookingNotesSectionProps) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const createNoteMutation = useCreateBookingNote();
  const updateNoteMutation = useUpdateBookingNote();
  const deleteNoteMutation = useDeleteBookingNote();
  const { showEditModal, editingNote, openEditModal, closeEditModal, handleUpdateNote } =
    useNoteEditHandlers(bookingId, updateNoteMutation.mutateAsync);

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
        deleteNoteMutation={deleteNoteMutation.mutateAsync}
        onToggleMenu={handleToggleMenu}
        onEdit={handleEditClick}
        onOpenCreate={() => setShowCreateModal(true)}
      />
      <NotesModals
        bookingId={bookingId}
        showCreateModal={showCreateModal}
        showEditModal={showEditModal}
        editingNote={editingNote}
        createNoteMutation={createNoteMutation.mutateAsync}
        onCloseCreate={() => setShowCreateModal(false)}
        onCloseEdit={closeEditModal}
        onUpdateNote={handleUpdateNote}
      />
    </>
  );
}
