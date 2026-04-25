'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { resetPilgrimPassword } from '@/lib/actions/pilgrims';
import { pilgrimService, userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import DataField from '@/components/forms/DataField';
import DocumentStatusSelect from '@/components/forms/DocumentStatusSelect';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import NoteCreateModal from '@/components/modals/NoteCreateModal';
import NoteEditModal from '@/components/modals/NoteEditModal';
import StandardModal from '@/components/modals/StandardModal';
import MailLogSection from '@/components/pilgrim/MailLogSection';
import EditButton from '@/components/ui/EditButton';

import type { Pilgrim } from '@/lib/types';

export default function PelgrimProfielPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [pilgrim, setPilgrim] = useState<Pilgrim | null>(null);
  const [pilgrimUser, setPilgrimUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Pilgrim>>({});
  const [pilgrimId, setPilgrimId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [travels, setTravels] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [relatedPilgrims, setRelatedPilgrims] = useState<any[]>([]);
  const [editingRelationship, setEditingRelationship] = useState<string | null>(null);
  const [relationshipValue, setRelationshipValue] = useState<string>('');
  const [notes, setNotes] = useState<any[]>([]);
  const [showNoteCreateModal, setShowNoteCreateModal] = useState(false);
  const [showNoteEditModal, setShowNoteEditModal] = useState(false);
  const [editingNote, setEditingNote] = useState<any | null>(null);
  const [openNoteMenu, setOpenNoteMenu] = useState<string | null>(null);
  const [showNoteDeleteModal, setShowNoteDeleteModal] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [_attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetPasswordMessage, setResetPasswordMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Close note action menu on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('[data-note-menu]')) {
        setOpenNoteMenu(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);
  const [showDocumentUpload, setShowDocumentUpload] = useState(false);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [overwritingDocument, setOverwritingDocument] = useState<string | null>(null);
  const [deletingDocument, setDeletingDocument] = useState<string | null>(null);

  useEffect(() => {
    const unwrapParams = async () => {
      const { id } = await params;
      setPilgrimId(id);
    };
    unwrapParams();
  }, [params]);

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }

        const userData = await userService.getById(authUser.id);
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  useEffect(() => {
    if (user && pilgrimId) {
      loadPilgrim();
    }
  }, [user, pilgrimId]);

  const loadPilgrim = async () => {
    if (!pilgrimId) {
      return;
    }

    try {
      const pilgrimData = await pilgrimService.getById(pilgrimId);
      setPilgrim(pilgrimData);
      setEditData(pilgrimData);

      // Load pilgrim user data (for last_login)
      // In multi-org model, we need to get the user for this specific organisation
      if (pilgrimData.auth_user_id && pilgrimData.organisatie_id) {
        try {
          // Get user by auth_user_id AND organisatie_id (multi-org support)
          const { data: pilgrimUserData, error: userError } = await supabase
            .from('users')
            .select('*')
            .eq('auth_user_id', pilgrimData.auth_user_id)
            .eq('organisatie_id', pilgrimData.organisatie_id)
            .maybeSingle();

          if (userError) {
            console.error('Error loading pilgrim user data:', userError);
          } else {
            setPilgrimUser(pilgrimUserData);
          }
        } catch (err) {
          console.error('Error loading pilgrim user data:', err);
        }
      }

      // Load bookings
      try {
        const bookingsData = await pilgrimService.getBookingsByPilgrimId(pilgrimId);
        setBookings(bookingsData);
      } catch (bookingError) {
        console.error('Error loading bookings:', bookingError);
        // Don't fail the whole page if bookings fail to load
      }

      // Load trips
      try {
        const tripsData = await pilgrimService.getTripsByPilgrimId(pilgrimId);
        setTravels(tripsData);
      } catch (tripError) {
        console.error('Error loading trips:', tripError);
        // Don't fail the whole page if trips fail to load
      }

      // Load documents
      try {
        const documentsData = await pilgrimService.getDocumentsByPilgrimId(pilgrimId);
        setDocuments(documentsData);
      } catch (docError) {
        console.error('Error loading documents:', docError);
        // Don't fail the whole page if documents fail to load
      }

      // Load related pilgrims
      try {
        const relatedPilgrimsData = await pilgrimService.getRelatedPilgrims(pilgrimId);
        setRelatedPilgrims(relatedPilgrimsData);
      } catch (relatedError) {
        console.error('Error loading related pilgrims:', relatedError);
        // Don't fail the whole page if related pilgrims fail to load
      }

      // Load notes
      try {
        const notesData = await pilgrimService.getNotesByPilgrimId(pilgrimId);
        setNotes(notesData);
      } catch (notesError) {
        console.error('Error loading notes:', notesError);
        // Don't fail the whole page if notes fail to load
      }
    } catch (error) {
      console.error('Error loading pilgrim:', error);
      setError('Er is een fout opgetreden bij het laden van de pelgrim');
    } finally {
      setLoading(false);
    }
  };

  const handleEditSection = (section: string) => {
    setEditingSection(section);
    setEditData(pilgrim || {});
  };

  const handleSaveSection = async (_section: string) => {
    if (!pilgrim) {
      return;
    }

    try {
      // Remove email from editData - email cannot be changed for pilgrims
      const { email: _email, ...updateData } = editData;

      await pilgrimService.update(pilgrim.id, updateData);
      await loadPilgrim();
      setEditingSection(null);
    } catch (error: any) {
      console.error('Error updating pilgrim:', error);
      setError(error.message || 'Er is een fout opgetreden bij het opslaan');
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    setEditData(pilgrim || {});
  };

  const handleEditRelationship = (relatedPilgrim: any) => {
    setEditingRelationship(`${relatedPilgrim.id}-${relatedPilgrim.reis_id}`);
    setRelationshipValue(relatedPilgrim.relatie);
  };

  const handleSaveRelationship = async (relatedPilgrim: any) => {
    if (!pilgrimId) {
      return;
    }

    try {
      await pilgrimService.updatePilgrimRelationship(
        pilgrimId,
        relatedPilgrim.id,
        relatedPilgrim.reis_id,
        relationshipValue,
      );

      // Update local state
      setRelatedPilgrims((prev) =>
        prev.map((p) =>
          p.id === relatedPilgrim.id && p.reis_id === relatedPilgrim.reis_id
            ? { ...p, relatie: relationshipValue }
            : p,
        ),
      );

      setEditingRelationship(null);
      setRelationshipValue('');
    } catch (error) {
      console.error('Error updating relationship:', error);
      setError('Er is een fout opgetreden bij het bijwerken van de relatie');
    }
  };

  const handleCancelRelationshipEdit = () => {
    setEditingRelationship(null);
    setRelationshipValue('');
  };

  const handleCreateNote = async (noteData: {
    contact_method: string;
    contact_reason: string;
    note_text: string;
    attachment_url?: string;
  }) => {
    if (!pilgrimId || !user) {
      return;
    }

    try {
      await pilgrimService.createNote(pilgrimId, user.id, noteData);

      // Reload notes
      const notesData = await pilgrimService.getNotesByPilgrimId(pilgrimId);
      setNotes(notesData);

      setShowNoteCreateModal(false);
    } catch (error) {
      console.error('Error creating note:', error);
      setError('Er is een fout opgetreden bij het aanmaken van de notitie');
    }
  };

  const handleDeleteClick = () => {
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!pilgrim) {
      return;
    }

    try {
      // Call API route for server-side deletion (includes storage cleanup)
      const response = await fetch(`/api/pilgrims/${pilgrim.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('[Client] Error response from API:', errorData);
        console.error('[Client] Error details:', errorData.details);
        if (errorData.stack) {
          console.error('[Client] Error stack:', errorData.stack);
        }
        throw new Error(
          errorData.details ||
            errorData.error ||
            'Er is een fout opgetreden bij het verwijderen van de pelgrim',
        );
      }

      router.push('/dashboard/organisator/pelgrims');
    } catch (error: any) {
      console.error('Error deleting pilgrim:', error);
      setError(error.message || 'Er is een fout opgetreden bij het verwijderen van de pelgrim');
    }
  };

  const handleStatusToggle = async () => {
    if (!pilgrimUser) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      // Use status from public.users (lowercase)
      const currentStatus = pilgrimUser.status || 'actief';
      const newStatus = currentStatus === 'actief' ? 'inactief' : 'actief';

      // Update status in public.users table (not in pilgrims table)
      const updatedUser = await userService.updateStatus(pilgrimUser.id, newStatus);
      setPilgrimUser(updatedUser);
    } catch (error: any) {
      console.error('Error updating pilgrim status:', error);
      setError(error.message || 'Er is een fout opgetreden bij het bijwerken van de status');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!pilgrimId) {
      return;
    }

    // Bevestiging vragen
    if (
      !window.confirm(
        'Weet je zeker dat je een wachtwoord reset e-mail wilt versturen naar deze pelgrim?',
      )
    ) {
      return;
    }

    setIsResettingPassword(true);
    setResetPasswordMessage(null);

    try {
      const result = await resetPilgrimPassword(pilgrimId);

      if (result.success) {
        setResetPasswordMessage({ type: 'success', message: result.message });
      } else {
        setResetPasswordMessage({ type: 'error', message: result.message });
      }
    } catch (error: any) {
      console.error('Error resetting password:', error);
      setResetPasswordMessage({ type: 'error', message: 'Er is een fout opgetreden.' });
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !pilgrim) {
      return;
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Alleen afbeeldingen zijn toegestaan');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      setUploadingPhoto(true);
      setError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('pilgrimId', pilgrim.id);

      // Upload to API
      const response = await fetch('/api/upload/pilgrim-photo', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { url: photoUrl } = await response.json();

      // Update pilgrim state with new photo URL
      setPilgrim((prev) => (prev ? { ...prev, profielfoto_url: photoUrl } : null));

      // Also update the editData state with the new photo URL
      setEditData((prev) => ({
        ...prev,
        profielfoto_url: photoUrl,
      }));

      // Reload pilgrim data to ensure everything is in sync
      await loadPilgrim();
    } catch (error) {
      console.error('Error uploading photo:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van de foto',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDocumentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !pilgrim) {
      return;
    }

    const documentName = (document.getElementById('documentName') as HTMLInputElement)?.value;
    const documentType = (document.getElementById('documentType') as HTMLSelectElement)?.value;

    if (!documentName) {
      setError('Document naam is vereist');
      return;
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Alleen PDF, afbeeldingen, Word en Excel bestanden zijn toegestaan');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 10MB toegestaan');
      return;
    }

    try {
      setUploadingDocument(true);
      setError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('pilgrimId', pilgrim.id);
      formData.append('documentName', documentName);
      if (documentType) {
        formData.append('documentType', documentType);
      }

      // Upload to API
      const response = await fetch('/api/upload/pilgrim-document', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { document: newDocument } = await response.json();

      // Add the new document to the documents list
      setDocuments((prev) => [newDocument, ...prev]);

      // Reset form
      (document.getElementById('documentName') as HTMLInputElement).value = '';
      (document.getElementById('documentType') as HTMLSelectElement).value = '';
      (document.getElementById('documentFile') as HTMLInputElement).value = '';
      setShowDocumentUpload(false);
    } catch (error) {
      console.error('Error uploading document:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van het document',
      );
    } finally {
      setUploadingDocument(false);
    }
  };

  const handleDocumentOverwrite = async (
    documentId: string,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Alleen PDF, afbeeldingen, Word en Excel bestanden zijn toegestaan');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 10MB toegestaan');
      return;
    }

    try {
      setOverwritingDocument(documentId);
      setError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentId', documentId);

      // Upload to API
      const response = await fetch('/api/upload/pilgrim-document-overwrite', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { document: updatedDocument } = await response.json();

      // Update the document in the documents list
      setDocuments((prev) => prev.map((doc) => (doc.id === documentId ? updatedDocument : doc)));
    } catch (error) {
      console.error('Error overwriting document:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het overschrijven van het document',
      );
    } finally {
      setOverwritingDocument(null);
    }
  };

  const handleDeleteDocument = async (documentId: string) => {
    if (
      !confirm(
        'Weet je zeker dat je dit document wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.',
      )
    ) {
      return;
    }

    try {
      setDeletingDocument(documentId);
      setError(null);

      // Delete document via API (handles both database and storage cleanup)
      const response = await fetch(`/api/pilgrims/documents/${documentId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Fout bij het verwijderen van het document');
      }

      // Remove document from the documents list
      setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
    } catch (error) {
      console.error('Error deleting document:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het verwijderen van het document',
      );
    } finally {
      setDeletingDocument(null);
    }
  };

  const getPaymentStatusText = (status: string) => {
    switch (status) {
      case 'paid':
        return <span className="text-base font-medium text-gray-900">Betaald</span>;
      case 'deposit_paid':
        return <span className="text-base font-medium text-orange-600">Aanbetaald</span>;
      case 'unpaid':
      case 'awaiting_payment':
        return <span className="text-base font-medium text-red-600">Niet betaald</span>;
      default:
        return <span className="text-base font-medium text-gray-700">{status}</span>;
    }
  };

  const getBookingStatusText = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <span className="text-base text-gray-900">Bevestigd</span>;
      case 'cancelled':
        return <span className="text-base text-gray-900">Geannuleerd</span>;
      case 'pending':
        return <span className="text-base font-medium text-orange-600">In behandeling</span>;
      default:
        return <span className="text-base text-gray-900">{status}</span>;
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) {
      return '-';
    }
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL');
  };

  const formatDateTime = (dateString: string) => {
    if (!dateString) {
      return '-';
    }
    const date = new Date(dateString);
    return date.toLocaleString('nl-NL', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusColor = (status: string) => {
    // Handle both lowercase (from public.users) and capitalized (from pilgrims) formats
    const normalizedStatus = status?.toLowerCase();
    return normalizedStatus === 'actief'
      ? 'text-green-600 bg-green-100'
      : 'text-red-600 bg-red-100';
  };

  const getStatusDisplayText = (status: string | undefined) => {
    if (!status) {
      return '-';
    }
    const normalizedStatus = status.toLowerCase();
    if (normalizedStatus === 'actief') {
      return 'Actief';
    }
    if (normalizedStatus === 'inactief') {
      return 'Inactief';
    }
    if (normalizedStatus === 'pending') {
      return 'Pending';
    }
    return status; // Fallback for any other values
  };

  // Format medical conditions for display (handles JSON arrays and strings)
  const formatMedicalConditions = (value: string | string[] | null | undefined): string => {
    if (!value) {
      return 'Geen';
    }

    // If it's already an array, join it
    if (Array.isArray(value)) {
      return value.length > 0 ? value.join(', ') : 'Geen';
    }

    // If it's a string, check if it looks like a JSON array
    if (typeof value === 'string') {
      const trimmed = value.trim();

      // Try to parse as JSON if it looks like an array
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed.length > 0 ? parsed.join(', ') : 'Geen';
          }
        } catch {
          // Not valid JSON, return as-is
        }
      }

      // Return the string as-is if it's not empty
      return trimmed || 'Geen';
    }

    return 'Geen';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="pelgrims" />
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex h-64 items-center justify-center">
            <div className="text-lg text-gray-600">Laden...</div>
          </div>
        </div>
      </div>
    );
  }

  if (!pilgrim) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="pelgrims" />
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">Pelgrim niet gevonden</h1>
            <p className="mt-2 text-gray-600">De gevraagde pelgrim kon niet worden gevonden.</p>
            <button
              onClick={() => router.push('/dashboard/organisator/pelgrims')}
              className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
            >
              Terug naar pelgrims
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="pelgrims" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle title={`${pilgrim.voornaam} ${pilgrim.achternaam}`} />
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        <div className="space-y-6">
          {/* Personal Information */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <SectionTitle title="Persoonsgegevens" />
                {editingSection !== 'persoonsgegevens' && (
                  <EditButton onClick={() => handleEditSection('persoonsgegevens')} />
                )}
              </div>
              {editingSection === 'persoonsgegevens' && (
                <div className="flex space-x-2">
                  <button
                    onClick={handleCancelEdit}
                    className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                  >
                    Annuleer
                  </button>
                  <button
                    onClick={() => handleSaveSection('persoonsgegevens')}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    Opslaan
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-8">
              {/* Left side - Personal details */}
              <div className="flex-1">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Voornaam
                        </label>
                        <input
                          type="text"
                          value={editData.voornaam || ''}
                          onChange={(e) => setEditData({ ...editData, voornaam: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField label="Voornaam" value={pilgrim.voornaam} />
                    )}
                  </div>
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Achternaam
                        </label>
                        <input
                          type="text"
                          value={editData.achternaam || ''}
                          onChange={(e) => setEditData({ ...editData, achternaam: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField label="Achternaam" value={pilgrim.achternaam} />
                    )}
                  </div>
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Geslacht
                        </label>
                        <select
                          value={editData.geslacht || ''}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              geslacht: e.target.value as 'man' | 'vrouw',
                            })
                          }
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        >
                          <option value="">Selecteer geslacht</option>
                          <option value="man">Man</option>
                          <option value="vrouw">Vrouw</option>
                        </select>
                      </>
                    ) : (
                      <DataField
                        label="Geslacht"
                        value={
                          pilgrim.geslacht
                            ? pilgrim.geslacht.charAt(0).toUpperCase() + pilgrim.geslacht.slice(1)
                            : '-'
                        }
                      />
                    )}
                  </div>
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Geboortedatum
                        </label>
                        <input
                          type="date"
                          value={editData.geboortedatum || ''}
                          onChange={(e) =>
                            setEditData({ ...editData, geboortedatum: e.target.value })
                          }
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField
                        label="Geboortedatum"
                        value={formatDate(pilgrim.geboortedatum || '')}
                      />
                    )}
                  </div>
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Nationaliteit
                        </label>
                        <input
                          type="text"
                          value={editData.nationaliteit || ''}
                          onChange={(e) =>
                            setEditData({ ...editData, nationaliteit: e.target.value })
                          }
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField label="Nationaliteit" value={pilgrim.nationaliteit || '-'} />
                    )}
                  </div>
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Voorkeurstaal
                        </label>
                        <select
                          value={editData.voorkeurstaal || ''}
                          onChange={(e) =>
                            setEditData({ ...editData, voorkeurstaal: e.target.value })
                          }
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        >
                          <option value="">Selecteer voorkeurstaal</option>
                          <option value="Nederlands">Nederlands</option>
                          <option value="Arabisch (darija)">Arabisch (darija)</option>
                          <option value="Arabisch(فصحى)">Arabisch(فصحى)</option>
                          <option value="Engels">Engels</option>
                        </select>
                      </>
                    ) : (
                      <DataField
                        label="Voorkeurstaal"
                        value={pilgrim.voorkeurstaal || 'Nederlands'}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Right side - Profile photo */}
              <div className="flex-shrink-0">
                <div className="mb-3 flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gray-200">
                  {pilgrim.profielfoto_url ? (
                    <img
                      src={pilgrim.profielfoto_url}
                      alt={`${pilgrim.voornaam} ${pilgrim.achternaam}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <svg
                      className="h-16 w-16 text-gray-400"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
                        clipRule="evenodd"
                      />
                    </svg>
                  )}
                </div>
                {editingSection === 'persoonsgegevens' && (
                  <div className="text-center">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      disabled={uploadingPhoto}
                      className="hidden"
                      id="photo-upload"
                    />
                    <label
                      htmlFor="photo-upload"
                      className={`inline-flex cursor-pointer items-center rounded-md border border-transparent bg-yellow-400 px-3 py-2 text-sm leading-4 font-medium text-white transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none ${
                        uploadingPhoto ? 'cursor-not-allowed opacity-50' : ''
                      }`}
                    >
                      {uploadingPhoto ? 'Uploaden...' : 'Upload'}
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Contact Information */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <SectionTitle title="Contactgegevens" />
                {editingSection !== 'contactgegevens' && (
                  <EditButton onClick={() => handleEditSection('contactgegevens')} />
                )}
              </div>
              {editingSection === 'contactgegevens' && (
                <div className="flex space-x-2">
                  <button
                    onClick={handleCancelEdit}
                    className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                  >
                    Annuleer
                  </button>
                  <button
                    onClick={() => handleSaveSection('contactgegevens')}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    Opslaan
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              {/* Left column */}
              <div className="space-y-4">
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        E-mail adres
                      </label>
                      <input
                        type="email"
                        value={pilgrim.email || ''}
                        disabled
                        className="w-full cursor-not-allowed rounded-lg border border-gray-300 bg-gray-100 px-3 py-2 text-gray-500"
                        title="E-mail adres kan niet gewijzigd worden"
                      />
                    </>
                  ) : (
                    <DataField label="E-mail adres" value={pilgrim.email} />
                  )}
                </div>
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Adres</label>
                      <input
                        type="text"
                        value={editData.adres || ''}
                        onChange={(e) => setEditData({ ...editData, adres: e.target.value })}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Adres" value={pilgrim.adres || '-'} />
                  )}
                </div>
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Woonplaats
                      </label>
                      <input
                        type="text"
                        value={editData.woonplaats || ''}
                        onChange={(e) => setEditData({ ...editData, woonplaats: e.target.value })}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Woonplaats" value={pilgrim.woonplaats || '-'} />
                  )}
                </div>
              </div>

              {/* Right column */}
              <div className="space-y-4">
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
                      <input
                        type="tel"
                        value={editData.mobiel || ''}
                        onChange={(e) => setEditData({ ...editData, mobiel: e.target.value })}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Mobiel" value={pilgrim.mobiel || '-'} />
                  )}
                </div>
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Postcode
                      </label>
                      <input
                        type="text"
                        value={editData.postcode || ''}
                        onChange={(e) => setEditData({ ...editData, postcode: e.target.value })}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Postcode" value={pilgrim.postcode || '-'} />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <SectionTitle title="Noodcontact" />
                {editingSection !== 'noodcontact' && (
                  <EditButton onClick={() => handleEditSection('noodcontact')} />
                )}
              </div>
              {editingSection === 'noodcontact' && (
                <div className="flex space-x-2">
                  <button
                    onClick={handleCancelEdit}
                    className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                  >
                    Annuleer
                  </button>
                  <button
                    onClick={() => handleSaveSection('noodcontact')}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    Opslaan
                  </button>
                </div>
              )}
            </div>

            {editingSection === 'noodcontact' ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Relatie</label>
                  <select
                    value={editData.noodcontact_relatie || ''}
                    onChange={(e) =>
                      setEditData({ ...editData, noodcontact_relatie: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer relatie</option>
                    <option value="Familie">Familie</option>
                    <option value="Vriend/Vriendin">Vriend/Vriendin</option>
                    <option value="Anders">Anders</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Volledige naam
                  </label>
                  <input
                    type="text"
                    value={editData.noodcontact_naam || ''}
                    onChange={(e) => setEditData({ ...editData, noodcontact_naam: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
                  <input
                    type="tel"
                    value={editData.noodcontact_mobiel || ''}
                    onChange={(e) =>
                      setEditData({ ...editData, noodcontact_mobiel: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <DataField label="Relatie" value={pilgrim.noodcontact_relatie || '-'} />
                <DataField label="Volledige naam" value={pilgrim.noodcontact_naam || '-'} />
                <DataField label="Mobiel" value={pilgrim.noodcontact_mobiel || '-'} />
              </div>
            )}
          </div>

          {/* Travel Documents */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <SectionTitle title="Reis- en documentinformatie" />
                {editingSection !== 'documenten' && (
                  <EditButton onClick={() => handleEditSection('documenten')} />
                )}
              </div>
              {editingSection === 'documenten' && (
                <div className="flex space-x-2">
                  <button
                    onClick={handleCancelEdit}
                    className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                  >
                    Annuleer
                  </button>
                  <button
                    onClick={() => handleSaveSection('documenten')}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    Opslaan
                  </button>
                </div>
              )}
            </div>

            {editingSection === 'documenten' ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Paspoortnummer
                  </label>
                  <input
                    type="text"
                    value={editData.paspoortnummer || ''}
                    onChange={(e) => setEditData({ ...editData, paspoortnummer: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Vervaldatum paspoort
                  </label>
                  <input
                    type="date"
                    value={editData.paspoort_vervaldatum || ''}
                    onChange={(e) =>
                      setEditData({ ...editData, paspoort_vervaldatum: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Visum status
                  </label>
                  <select
                    value={editData.visum_status || ''}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        visum_status: e.target.value as
                          | 'Geldig'
                          | 'Verlopen'
                          | 'Aangevraagd'
                          | 'Nog aanvragen',
                      })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer status</option>
                    <option value="Geldig">Geldig</option>
                    <option value="Verlopen">Verlopen</option>
                    <option value="Aangevraagd">Aangevraagd</option>
                    <option value="Nog aanvragen">Nog aanvragen</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Vervaldatum visum
                  </label>
                  <input
                    type="date"
                    value={editData.visum_vervaldatum || ''}
                    onChange={(e) =>
                      setEditData({ ...editData, visum_vervaldatum: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <DataField label="Paspoortnummer" value={pilgrim.paspoortnummer || '-'} />
                <DataField
                  label="Vervaldatum paspoort"
                  value={formatDate(pilgrim.paspoort_vervaldatum || '')}
                />
                <DataField label="Visum status" value={pilgrim.visum_status || '-'} />
                <DataField
                  label="Vervaldatum visum"
                  value={pilgrim.visum_vervaldatum ? formatDate(pilgrim.visum_vervaldatum) : '-'}
                />
              </div>
            )}
          </div>

          {/* Documenten Section */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-800">Documenten</h2>
              <button
                onClick={() => setShowDocumentUpload(!showDocumentUpload)}
                className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
              >
                Upload
              </button>
            </div>

            {/* Document Upload Form */}
            {showDocumentUpload && (
              <div className="mb-6 rounded-lg border bg-gray-50 p-4">
                <h3 className="text-md mb-4 font-medium text-gray-900">Nieuw document uploaden</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Document naam
                    </label>
                    <input
                      type="text"
                      id="documentName"
                      placeholder="bijv. Paspoort, Visum, Certificaat"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Document type
                    </label>
                    <select
                      id="documentType"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    >
                      <option value="">Selecteer type</option>
                      <option value="paspoort">Paspoort</option>
                      <option value="visum">Visum</option>
                      <option value="certificaat">Certificaat</option>
                      <option value="verzekering">Verzekering</option>
                      <option value="overig">Overig</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">Bestand</label>
                    <input
                      type="file"
                      id="documentFile"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                      className="w-full text-sm text-gray-500 file:mr-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500"
                    />
                  </div>
                </div>
                <div className="mt-4 flex justify-end space-x-2">
                  <button
                    onClick={() => setShowDocumentUpload(false)}
                    className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
                  >
                    Annuleren
                  </button>
                  <button
                    onClick={() => {
                      const fileInput = document.getElementById('documentFile') as HTMLInputElement;
                      if (fileInput?.files?.[0]) {
                        const event = { target: fileInput } as any;
                        handleDocumentUpload(event);
                      }
                    }}
                    disabled={uploadingDocument}
                    className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                  >
                    {uploadingDocument ? 'Uploaden...' : 'Uploaden'}
                  </button>
                </div>
              </div>
            )}
            {uploadingDocument && (
              <div className="mt-3 text-sm text-gray-600">Document wordt geüpload...</div>
            )}

            {/* Documents Table */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Naam
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Uploaddatum
                    </th>
                    <th scope="col" className="relative px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {documents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-6 py-4 text-center whitespace-nowrap text-gray-500"
                      >
                        Geen documenten gevonden.
                      </td>
                    </tr>
                  ) : (
                    documents.map((document) => (
                      <tr key={document.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {document.document_name}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {formatDateTime(document.upload_date)}
                        </td>
                        <td className="px-6 py-4 font-medium whitespace-nowrap">
                          <div
                            className="flex items-center justify-end space-x-4"
                            style={{ marginRight: '50px' }}
                          >
                            <button
                              onClick={() => window.open(document.document_url, '_blank')}
                              className="text-yellow-400 transition-colors hover:text-yellow-500"
                              title="Document bekijken"
                            >
                              <svg
                                className="h-[40px] w-[40px]"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                                />
                              </svg>
                            </button>
                            <div className="relative">
                              <input
                                type="file"
                                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.xls,.xlsx"
                                onChange={(e) => handleDocumentOverwrite(document.id, e)}
                                disabled={overwritingDocument === document.id}
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                id={`overwrite-${document.id}`}
                              />
                              <button
                                className={`text-yellow-400 transition-colors hover:text-yellow-500 ${overwritingDocument === document.id ? 'cursor-not-allowed opacity-50' : ''}`}
                                title="Document overschrijven"
                                disabled={overwritingDocument === document.id}
                              >
                                <svg
                                  className="h-[40px] w-[40px]"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                  />
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M12 6v6m0 0l-2-2m2 2l2-2"
                                  />
                                </svg>
                              </button>
                            </div>
                            <button
                              onClick={() => handleDeleteDocument(document.id)}
                              disabled={deletingDocument === document.id}
                              className={`text-red-500 transition-colors hover:text-red-600 ${deletingDocument === document.id ? 'cursor-not-allowed opacity-50' : ''}`}
                              title="Document verwijderen"
                            >
                              <svg
                                className="h-[40px] w-[40px]"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Medical and Special Needs */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <SectionTitle title="Medische en bijzondere behoeften" />
                {editingSection !== 'medisch' && (
                  <EditButton onClick={() => handleEditSection('medisch')} />
                )}
              </div>
              {editingSection === 'medisch' && (
                <div className="flex space-x-2">
                  <button
                    onClick={handleCancelEdit}
                    className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                  >
                    Annuleer
                  </button>
                  <button
                    onClick={() => handleSaveSection('medisch')}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    Opslaan
                  </button>
                </div>
              )}
            </div>

            {editingSection === 'medisch' ? (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Medische aandoeningen
                  </label>
                  <textarea
                    value={editData.medische_aandoeningen || ''}
                    onChange={(e) =>
                      setEditData({ ...editData, medische_aandoeningen: e.target.value })
                    }
                    rows={3}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={editData.rolstoel || false}
                      onChange={(e) => setEditData({ ...editData, rolstoel: e.target.checked })}
                      className="h-4 w-4 rounded border-gray-300 text-yellow-400 focus:ring-yellow-400"
                    />
                    <span className="ml-2 text-sm font-medium text-gray-700">Rolstoelgebruik</span>
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <DataField
                  label="Medische aandoeningen"
                  value={formatMedicalConditions(pilgrim.medische_aandoeningen)}
                />
                <DataField label="Rolstoelgebruik" value={pilgrim.rolstoel ? 'Ja' : 'Nee'} />
              </div>
            )}
          </div>

          {/* Boekingen Section */}
          <div className="rounded-lg bg-white p-6 shadow">
            <SectionTitle title="Boekingen" className="mb-4" />

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Boekingsdatum
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Boekingsnummer
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Reis
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Boekingsstatus
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Betaalstatus
                    </th>
                    <th scope="col" className="relative px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {bookings.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-4 text-center whitespace-nowrap text-gray-500"
                      >
                        Geen boekingen gevonden.
                      </td>
                    </tr>
                  ) : (
                    bookings.map((booking) => (
                      <tr
                        key={booking.id}
                        className="cursor-pointer hover:bg-gray-50"
                        onClick={() =>
                          router.push(`/dashboard/organisator/boekingen/${booking.id}`)
                        }
                      >
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {formatDate(booking.created_at)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {booking.booking_number}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          <span className="underline">{booking.trip?.reisnaam || 'Onbekend'}</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {getBookingStatusText(booking.booking_status)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {getPaymentStatusText(booking.payment_status)}
                        </td>
                        <td className="px-6 py-4 text-right font-medium whitespace-nowrap">
                          <button className="text-yellow-400 hover:text-yellow-600">
                            <img
                              src="/icons/Arrow_icon.png"
                              alt="Navigate"
                              className="h-[40px] w-[40px]"
                            />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Reizen Section */}
          <div className="rounded-lg bg-white p-6 shadow">
            <SectionTitle title="Reizen" className="mb-4" />

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Reisdatum
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Reis
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Reisstatus
                    </th>
                    <th scope="col" className="relative px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {travels.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-6 py-4 text-center whitespace-nowrap text-gray-500"
                      >
                        Geen reizen gevonden.
                      </td>
                    </tr>
                  ) : (
                    travels.map((travel) => (
                      <tr
                        key={travel.id}
                        className="cursor-pointer hover:bg-gray-50"
                        onClick={() => router.push(`/dashboard/organisator/reizen/${travel.id}`)}
                      >
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {formatDate(travel.startdatum)} - {formatDate(travel.einddatum)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {travel.reisnaam}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          <span
                            className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${
                              travel.status === 'op_reis'
                                ? 'bg-green-100 text-green-800'
                                : travel.status === 'gepland'
                                  ? 'bg-blue-100 text-blue-800'
                                  : travel.status === 'gearchiveerd'
                                    ? 'bg-gray-100 text-gray-800'
                                    : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {travel.status === 'op_reis'
                              ? 'Op reis'
                              : travel.status === 'gepland'
                                ? 'Gepland'
                                : travel.status === 'gearchiveerd'
                                  ? 'Gearchiveerd'
                                  : travel.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right font-medium whitespace-nowrap">
                          <button className="text-yellow-400 hover:text-yellow-600">
                            <img
                              src="/icons/Arrow_icon.png"
                              alt="Navigate"
                              className="h-[40px] w-[40px]"
                            />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Relatie tot andere pelgrims Section */}
          <div className="rounded-lg bg-white p-6 shadow">
            <h2 className="mb-4 text-xl font-semibold text-gray-800">
              Relatie tot andere pelgrims
            </h2>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Voornaam
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Achternaam
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Relatie
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                    >
                      Reis
                    </th>
                    <th scope="col" className="relative px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {relatedPilgrims.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-6 py-4 text-center whitespace-nowrap text-gray-500"
                      >
                        Er zijn geen relaties tot andere pelgrims.
                      </td>
                    </tr>
                  ) : (
                    relatedPilgrims.map((relatedPilgrim, index) => (
                      <tr
                        key={`${relatedPilgrim.id}-${relatedPilgrim.reis_id}`}
                        className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
                      >
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {relatedPilgrim.voornaam}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {relatedPilgrim.achternaam}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {editingRelationship ===
                          `${relatedPilgrim.id}-${relatedPilgrim.reis_id}` ? (
                            <div className="flex items-center space-x-2">
                              <input
                                type="text"
                                value={relationshipValue}
                                onChange={(e) => setRelationshipValue(e.target.value)}
                                className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                                placeholder="Relatie type"
                                autoFocus
                              />
                              <button
                                onClick={() => handleSaveRelationship(relatedPilgrim)}
                                className="text-sm text-green-600 hover:text-green-800"
                              >
                                ✓
                              </button>
                              <button
                                onClick={handleCancelRelationshipEdit}
                                className="text-sm text-red-600 hover:text-red-800"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center space-x-2">
                              <span>{relatedPilgrim.relatie}</span>
                              <button
                                onClick={() => handleEditRelationship(relatedPilgrim)}
                                className="text-yellow-400 hover:text-yellow-600"
                              >
                                <img
                                  src="/icons/Edit_icon.png"
                                  alt="Bewerken"
                                  className="h-4 w-4"
                                />
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                          {relatedPilgrim.reis}
                        </td>
                        <td className="px-6 py-4 text-right font-medium whitespace-nowrap">
                          <button
                            onClick={() =>
                              router.push(`/dashboard/organisator/pelgrims/${relatedPilgrim.id}`)
                            }
                            className="text-yellow-400 hover:text-yellow-600"
                          >
                            <img
                              src="/icons/Arrow_icon.png"
                              alt="Bekijk profiel"
                              className="h-[40px] w-[40px]"
                            />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Klantcontact Section */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-800">Klantcontact</h2>
              <button
                onClick={() => setShowNoteCreateModal(true)}
                className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
              >
                Nieuw
              </button>
            </div>

            {/* Information Fields */}
            <div className="mb-6 grid grid-cols-3 gap-6">
              <DataField
                label="Registratiedatum"
                value={
                  pilgrim?.created_at
                    ? new Date(pilgrim.created_at).toLocaleDateString('nl-NL')
                    : '-'
                }
              />
              <DataField
                label="Laatste interactie"
                value={
                  notes.length > 0
                    ? `${new Date(notes[0].created_at).toLocaleDateString('nl-NL')}, ${new Date(notes[0].created_at).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Geen'
                }
              />
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Voorkeursmethode contact
                </label>
                {editingSection === 'klantcontact' ? (
                  <select
                    value={editData.voorkeursmethode_contact || ''}
                    onChange={(e) =>
                      setEditData({ ...editData, voorkeursmethode_contact: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer voorkeur</option>
                    <option value="Telefoon">Telefoon</option>
                    <option value="E-mail">E-mail</option>
                    <option value="Whatsapp">Whatsapp</option>
                    <option value="In persoon">In persoon</option>
                  </select>
                ) : (
                  <div className="flex items-center space-x-2">
                    <DataField label="" value={pilgrim?.voorkeursmethode_contact || 'Geen'} />
                    <EditButton onClick={() => handleEditSection('klantcontact')} />
                  </div>
                )}
              </div>
            </div>

            {/* Edit buttons for klantcontact section */}
            {editingSection === 'klantcontact' && (
              <div className="mb-6 flex justify-end space-x-2">
                <button
                  onClick={handleCancelEdit}
                  className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                >
                  Annuleer
                </button>
                <button
                  onClick={() => handleSaveSection('klantcontact')}
                  className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                >
                  Opslaan
                </button>
              </div>
            )}

            {/* Notes Section */}
            <div>
              <SectionTitle title="Notities / Contactmomenten" className="mb-4" />

              {notes.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-gray-500">
                    Er zijn geen notities / contactmomenten geregistreerd voor deze pelgrim. Maak
                    een nieuwe notitie / contactmoment aan.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {notes.map((note) => (
                    <div key={note.id} className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                      <div className="mb-2 flex items-start justify-between">
                        <div className="flex-1">
                          <p className="mb-2 text-gray-900">{note.note_text}</p>
                          <div className="flex items-center space-x-4 text-sm text-gray-600">
                            <span>Door: {note.user_name}</span>
                            <span>•</span>
                            <span>
                              {new Date(note.created_at).toLocaleDateString('nl-NL')},{' '}
                              {new Date(note.created_at).toLocaleTimeString('nl-NL', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <span>•</span>
                            <span>{note.contact_method}</span>
                            {note.contact_reason && (
                              <>
                                <span>•</span>
                                <span>{note.contact_reason}</span>
                              </>
                            )}
                            {note.attachment_urls && note.attachment_urls.length > 0 && (
                              <>
                                <span>•</span>
                                <button
                                  onClick={() => {
                                    setAttachmentUrl('multiple');
                                    setEditingNote(note);
                                    setShowAttachmentModal(true);
                                  }}
                                  className="text-yellow-500 underline hover:text-yellow-600"
                                >
                                  {`Bevat ${note.attachment_urls.length} bijlage${note.attachment_urls.length > 1 ? 'n' : ''}`}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="relative" data-note-menu>
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setOpenNoteMenu(openNoteMenu === note.id ? null : note.id);
                            }}
                            className="ml-2 text-yellow-400 hover:text-yellow-500"
                          >
                            <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                            </svg>
                          </button>
                          {openNoteMenu === note.id && (
                            <div
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              className="absolute right-0 z-10 mt-2 w-44 rounded-md border border-gray-200 bg-white shadow-lg"
                              data-note-menu
                            >
                              <button
                                onClick={() => {
                                  setEditingNote(note);
                                  setShowNoteEditModal(true);
                                  setOpenNoteMenu(null);
                                }}
                                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                              >
                                Bewerken
                              </button>
                              <button
                                onClick={() => {
                                  /* placeholder */ setOpenNoteMenu(null);
                                }}
                                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                              >
                                Actie aanmaken
                              </button>
                              <button
                                onClick={() => {
                                  setNoteToDelete(note.id);
                                  setShowNoteDeleteModal(true);
                                  setOpenNoteMenu(null);
                                }}
                                className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                              >
                                Verwijderen
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Mail Log Section */}
          {pilgrim?.email && user?.organisatie_id && (
            <MailLogSection email={pilgrim.email} organisationId={user.organisatie_id} />
          )}

          {/* Account Information */}
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 flex items-center justify-between">
              <SectionTitle title="Toegang & appgebruik" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <DataField
                label="Accountstatus"
                value={
                  <span
                    className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${getStatusColor(pilgrimUser?.status || '')}`}
                  >
                    {getStatusDisplayText(pilgrimUser?.status)}
                  </span>
                }
              />
              <DataField
                label="Laatste app login"
                value={pilgrimUser?.last_login ? formatDateTime(pilgrimUser.last_login) : 'Geen'}
              />
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-500">
                  Verificatiestatus documenten
                </label>
                <div className="block text-base font-medium break-words text-gray-900">
                  <DocumentStatusSelect
                    pilgrimId={pilgrim.id}
                    currentStatus={pilgrim.verificatiestatus_documenten}
                  />
                </div>
              </div>
              <DataField label="Appversie" value={pilgrim.appversie} />
            </div>
          </div>

          {/* Management Actions */}
          <div className="rounded-lg bg-white p-6 shadow">
            <SectionTitle title="Beheer" className="mb-4" />

            {/* Password Reset Message */}
            {resetPasswordMessage && (
              <div
                className={`mb-4 rounded-lg p-3 ${resetPasswordMessage.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
              >
                {resetPasswordMessage.message}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleResetPassword}
                disabled={isResettingPassword || !pilgrim?.email || !pilgrim?.auth_user_id}
                className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                title={
                  !pilgrim?.email
                    ? 'Pelgrim heeft geen e-mailadres'
                    : !pilgrim?.auth_user_id
                      ? 'Pelgrim heeft geen gekoppeld account'
                      : ''
                }
              >
                {isResettingPassword ? 'Bezig...' : 'Wachtwoord resetten'}
              </button>
              <button className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500">
                Opnieuw uitnodigen
              </button>
              <button
                onClick={handleStatusToggle}
                disabled={saving || !pilgrimUser}
                className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? 'Bezig...'
                  : pilgrimUser?.status === 'actief'
                    ? 'Account deactiveren'
                    : 'Account activeren'}
              </button>
              <button className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500">
                AVG anonimiseren
              </button>
              <button
                onClick={handleDeleteClick}
                className="rounded bg-red-600 px-4 py-2 text-sm text-white transition-colors hover:bg-red-700"
              >
                Pelgrim verwijderen
              </button>
            </div>
          </div>
        </div>
      </PageContainer>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteConfirm}
        title="Pelgrim verwijderen"
        message={`Weet je zeker dat je ${pilgrim.voornaam} ${pilgrim.achternaam} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen.`}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
        requireTextInput={true}
        confirmationText="verwijder"
      />

      {/* Note Create Modal */}
      <NoteCreateModal
        isOpen={showNoteCreateModal}
        onClose={() => setShowNoteCreateModal(false)}
        onSave={handleCreateNote}
      />
      <NoteEditModal
        isOpen={showNoteEditModal}
        onClose={() => setShowNoteEditModal(false)}
        onSave={async (noteId, data) => {
          // Update note via API (handles both database and storage cleanup)
          const response = await fetch(`/api/pilgrims/notes/${noteId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Fout bij het bijwerken van de notitie');
          }

          if (pilgrimId) {
            const notesData = await pilgrimService.getNotesByPilgrimId(pilgrimId);
            setNotes(notesData);
          }
          setShowNoteEditModal(false);
        }}
        note={editingNote}
      />
      <StandardModal
        isOpen={showAttachmentModal}
        title="Bijlage"
        onClose={() => {
          setShowAttachmentModal(false);
          setAttachmentUrl(null);
        }}
        showCloseButton={true}
        maxWidth="xl"
      >
        <div className="space-y-3">
          {editingNote &&
          Array.isArray(editingNote.attachment_urls) &&
          editingNote.attachment_urls.length > 0 ? (
            editingNote.attachment_urls.map((url: string, idx: number) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-lg border px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  {/* Klein voorbeeldje voor afbeeldingen */}
                  {/(\.png|\.jpg|\.jpeg|\.gif)$/i.test(url) ? (
                    <img
                      src={url}
                      alt={`Bijlage ${idx + 1}`}
                      className="h-10 w-10 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded bg-gray-100 text-sm text-gray-500">
                      PDF
                    </div>
                  )}
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-yellow-500 underline"
                  >
                    Open bijlage
                  </a>
                </div>
                <a
                  href={url}
                  download
                  className="rounded-lg bg-yellow-400 px-4 py-2 font-bold text-white transition-colors hover:bg-yellow-500"
                >
                  Downloaden
                </a>
              </div>
            ))
          ) : (
            <p className="text-gray-500">Geen bijlagen gevonden.</p>
          )}
        </div>
      </StandardModal>
      <ConfirmationModal
        isOpen={showNoteDeleteModal}
        onCancel={() => setShowNoteDeleteModal(false)}
        onConfirm={async () => {
          if (noteToDelete) {
            try {
              // Delete note via API (handles both database and storage cleanup)
              const response = await fetch(`/api/pilgrims/notes/${noteToDelete}`, {
                method: 'DELETE',
              });

              if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Fout bij het verwijderen van de notitie');
              }

              if (pilgrimId) {
                const notesData = await pilgrimService.getNotesByPilgrimId(pilgrimId);
                setNotes(notesData);
              }
            } catch (error) {
              console.error('Error deleting note:', error);
              setError(
                error instanceof Error
                  ? error.message
                  : 'Er is een fout opgetreden bij het verwijderen van de notitie',
              );
            }
          }
          setShowNoteDeleteModal(false);
          setNoteToDelete(null);
        }}
        title="Notitie verwijderen"
        message="Weet je zeker dat je deze notitie wilt verwijderen?"
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
      />
    </div>
  );
}
