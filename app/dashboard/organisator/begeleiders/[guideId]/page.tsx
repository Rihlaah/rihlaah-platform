'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import { guideService, userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import DataField from '@/components/forms/DataField';
import EditButton from '@/components/ui/EditButton';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { Guide, GuideDocument, GuideFormData, GuideTravel } from '@/lib/types';

export default function GuideProfilePage() {
  const router = useRouter();
  const params = useParams();
  const guideId = params.guideId as string;

  const [user, setUser] = useState<any>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [guideUser, setGuideUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [travels, setTravels] = useState<GuideTravel[]>([]);
  const [documents, setDocuments] = useState<GuideDocument[]>([]);
  const [deleteConfirmation, setDeleteConfirmation] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [showDocumentUpload, setShowDocumentUpload] = useState(false);
  const [overwritingDocument, setOverwritingDocument] = useState<string | null>(null);
  const [deletingDocument, setDeletingDocument] = useState<string | null>(null);
  const [formData, setFormData] = useState<GuideFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
    profielfoto_url: '',
    geboortedatum: '',
    nationaliteit: '',
    geslacht: '',
    voorkeurstaal: 'Nederlands',
    adres: '',
    postcode: '',
    woonplaats: '',
    noodcontact_relatie: '',
    noodcontact_naam: '',
    noodcontact_mobiel: '',
    paspoortnummer: '',
    paspoort_vervaldatum: '',
    visum_status: '',
    visum_vervaldatum: '',
    medische_aandoeningen: '',
    rolstoel: false,
  });

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);

        // Get current user
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          router.push('/login');
          return;
        }

        setUser(user);

        // Get user data to find organisatie_id
        const userData = await userService.getById(user.id);
        if (!userData || !userData.organisatie_id) {
          setError('Geen organisatie gevonden voor deze gebruiker');
          return;
        }

        // Check if this is a new guide creation
        if (guideId === 'nieuw') {
          // Initialize empty guide for new creation
          setGuide({
            id: '',
            voornaam: '',
            achternaam: '',
            email: '',
            mobiel: '',
            profielfoto_url: undefined,
            organisatie_id: userData.organisatie_id,
            auth_user_id: undefined,
            groep_id: undefined,
            status: 'actief',
            geboortedatum: '',
            nationaliteit: '',
            geslacht: undefined,
            voorkeurstaal: 'Nederlands',
            adres: '',
            postcode: '',
            woonplaats: '',
            noodcontact_relatie: '',
            noodcontact_naam: '',
            noodcontact_mobiel: '',
            paspoortnummer: '',
            paspoort_vervaldatum: '',
            visum_status: '',
            visum_vervaldatum: '',
            medische_aandoeningen: '',
            rolstoel: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          } as Guide);
        } else {
          // Load guide data for existing guide
          const guideData = await guideService.getById(guideId);

          // Security check: ensure the guide belongs to the user's organization
          if (guideData.organisatie_id !== userData.organisatie_id) {
            setError('Je hebt geen toegang tot deze begeleider');
            return;
          }

          setGuide(guideData);

          // Initialize formData with the loaded guideData immediately
          // This ensures formData is populated before any edit action
          setFormData({
            voornaam: guideData.voornaam,
            achternaam: guideData.achternaam,
            email: guideData.email,
            mobiel: guideData.mobiel || '',
            status: guideUser?.status || 'actief', // status uit users tabel, niet guides tabel
            profielfoto_url: guideData.profielfoto_url || '',
            geboortedatum: guideData.geboortedatum || '',
            nationaliteit: guideData.nationaliteit || '',
            geslacht: guideData.geslacht || '',
            voorkeurstaal: guideData.voorkeurstaal || 'Nederlands',
            adres: guideData.adres || '',
            postcode: guideData.postcode || '',
            woonplaats: guideData.woonplaats || '',
            noodcontact_relatie: guideData.noodcontact_relatie || '',
            noodcontact_naam: guideData.noodcontact_naam || '',
            noodcontact_mobiel: guideData.noodcontact_mobiel || '',
            paspoortnummer: guideData.paspoortnummer || '',
            paspoort_vervaldatum: guideData.paspoort_vervaldatum || '',
            visum_status: guideData.visum_status || '',
            visum_vervaldatum: guideData.visum_vervaldatum || '',
            medische_aandoeningen: guideData.medische_aandoeningen || '',
            rolstoel: guideData.rolstoel || false,
          });

          // Load guide user data (for last_login) - only for existing guides
          // In multi-org model, we need to get the user for this specific organisation
          if ((guideData as any).auth_user_id && guideData.organisatie_id) {
            try {
              // Get user by auth_user_id AND organisatie_id (multi-org support)
              const { data: guideUserData, error: userError } = await supabase
                .from('users')
                .select('*')
                .eq('auth_user_id', (guideData as any).auth_user_id)
                .eq('organisatie_id', guideData.organisatie_id)
                .maybeSingle();

              if (userError) {
                console.error('Error loading guide user data:', userError);
              } else {
                setGuideUser(guideUserData);
              }
            } catch (err) {
              console.error('Error loading guide user data:', err);
            }
          }
        }

        // Load travels and documents - only for existing guides
        if (guideId !== 'nieuw') {
          const [travelsData, documentsData] = await Promise.all([
            guideService.getTravelsByGuideId(guideId),
            guideService.getDocumentsByGuideId(guideId),
          ]);

          setTravels(travelsData);
          setDocuments(documentsData);
        } else {
          // Initialize empty arrays for new guide
          setTravels([]);
          setDocuments([]);
        }
      } catch (error) {
        console.error('Error loading guide data:', error);
        setError('Er is een fout opgetreden bij het laden van de begeleider gegevens');
      } finally {
        setLoading(false);
      }
    };

    if (guideId) {
      loadData();
    }
  }, [guideId, router]);

  const handleInputChange = (field: keyof GuideFormData, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleEditSection = (section: string) => {
    // Update formData from guide before opening edit mode
    // This ensures the form fields are populated with current guide data
    if (guide) {
      updateFormDataFromGuide(guide);
    }
    setEditingSection(section);
  };

  const updateFormDataFromGuide = (guideData: Guide) => {
    setFormData({
      voornaam: guideData.voornaam,
      achternaam: guideData.achternaam,
      email: guideData.email,
      mobiel: guideData.mobiel || '',
      status: guideUser?.status || 'actief', // status uit users tabel, niet guides tabel
      profielfoto_url: guideData.profielfoto_url || '',
      geboortedatum: guideData.geboortedatum || '',
      nationaliteit: guideData.nationaliteit || '',
      geslacht: guideData.geslacht || '',
      voorkeurstaal: guideData.voorkeurstaal || 'Nederlands',
      adres: guideData.adres || '',
      postcode: guideData.postcode || '',
      woonplaats: guideData.woonplaats || '',
      noodcontact_relatie: guideData.noodcontact_relatie || '',
      noodcontact_naam: guideData.noodcontact_naam || '',
      noodcontact_mobiel: guideData.noodcontact_mobiel || '',
      paspoortnummer: guideData.paspoortnummer || '',
      paspoort_vervaldatum: guideData.paspoort_vervaldatum || '',
      visum_status: guideData.visum_status || '',
      visum_vervaldatum: guideData.visum_vervaldatum || '',
      medische_aandoeningen: guideData.medische_aandoeningen || '',
      rolstoel: guideData.rolstoel || false,
    });
  };

  const handleSaveSection = async (section: string) => {
    if (!guide) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      // Ensure profielfoto_url is preserved from current guide data
      const dataToSave: Partial<GuideFormData> = {
        ...formData,
        profielfoto_url: guide.profielfoto_url || formData.profielfoto_url || undefined,
        geslacht: (formData.geslacht as 'man' | 'vrouw' | 'anders' | undefined) || undefined,
      };

      // Update guide
      const updatedGuide = await guideService.update(guide.id, dataToSave);
      setGuide(updatedGuide);
      setEditingSection(null);

      // Update formData to match the updated guide data
      updateFormDataFromGuide(updatedGuide);
    } catch (error) {
      console.error('Error saving guide:', error);
      setError('Er is een fout opgetreden bij het opslaan van de begeleider');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGuide = async () => {
    if (!guide) {
      return;
    }

    try {
      setDeleting(true);
      setError(null);

      // Call API route for server-side deletion (includes storage cleanup)
      const response = await fetch(`/api/guides/${guide.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || 'Er is een fout opgetreden bij het verwijderen van de begeleider',
        );
      }

      router.push('/dashboard/organisator/begeleiders');
    } catch (error: any) {
      console.error('Error deleting guide:', error);
      setError(error.message || 'Er is een fout opgetreden bij het verwijderen van de begeleider');
    } finally {
      setDeleting(false);
      setDeleteConfirmation(null);
    }
  };

  const handleResetPassword = async () => {
    if (!guide || !guide.email) {
      return;
    }

    if (
      !confirm(
        `Weet je zeker dat je een wachtwoord-herstelmail wilt sturen naar ${guide.voornaam} ${guide.achternaam}?`,
      )
    ) {
      return;
    }

    try {
      const { error } = await supabase.functions.invoke('forgot-password', {
        body: {
          email: guide.email,
          platform: 'web',
        },
      });

      if (error) {
        throw error;
      }

      alert(`Er is een herstelmail verzonden naar ${guide.email}.`);
    } catch (error) {
      console.error('Error sending reset email:', error);
      alert('Er is iets misgegaan bij het versturen van de mail.');
    }
  };

  const handleToggleStatus = async () => {
    if (!guide || !guideUser) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const newStatus = guideUser.status === 'actief' ? 'inactief' : 'actief';

      // Update status only in public.users (not in guides table)
      const updatedUser = await userService.updateStatus(guideUser.id, newStatus);
      setGuideUser(updatedUser);
    } catch (error) {
      console.error('Error updating guide status:', error);
      setError('Er is een fout opgetreden bij het wijzigen van de accountstatus');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !guide) {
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
      formData.append('guideId', guide.id);

      // Upload to API
      const response = await fetch('/api/upload/profile-photo', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { url: photoUrl } = await response.json();

      // Update guide with new photo URL using the specific updateProfilePhoto function
      const updatedGuide = await guideService.updateProfilePhoto(guide.id, photoUrl);
      setGuide(updatedGuide);

      // Also update the formData state with the new photo URL
      setFormData((prev) => ({
        ...prev,
        profielfoto_url: photoUrl,
      }));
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
    if (!file || !guide) {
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
      formData.append('guideId', guide.id);
      formData.append('documentName', documentName);
      if (documentType) {
        formData.append('documentType', documentType);
      }

      // Upload to API
      const response = await fetch('/api/upload/guide-document', {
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
      setShowDocumentUpload(false);
      (document.getElementById('documentName') as HTMLInputElement).value = '';
      (document.getElementById('documentType') as HTMLSelectElement).value = '';
      (document.getElementById('documentFile') as HTMLInputElement).value = '';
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

    console.log('Starting document overwrite for document ID:', documentId);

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
      const response = await fetch('/api/upload/guide-document-overwrite', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        let errorMessage = 'Upload mislukt';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (parseError) {
          console.error('Error parsing response:', parseError);
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const responseData = await response.json();
      console.log('Upload response:', responseData);

      if (!responseData.document) {
        throw new Error('Geen document data ontvangen van server');
      }

      const { document: updatedDocument } = responseData;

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
      const response = await fetch(`/api/guides/documents/${documentId}`, {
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

  const handleCancelEdit = () => {
    setEditingSection(null);
    // Reset form data to original guide data
    if (guide) {
      updateFormDataFromGuide(guide);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) {
      return '-';
    }
    return new Date(dateString).toLocaleDateString('nl-NL');
  };

  const formatDateTime = (dateString: string) => {
    if (!dateString) {
      return '-';
    }
    return new Date(dateString).toLocaleString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status: string) => {
    const statusColors = {
      actief: 'bg-green-100 text-green-800',
      inactief: 'bg-red-100 text-red-800',
      pending: 'bg-yellow-100 text-yellow-800',
    };
    return statusColors[status as keyof typeof statusColors] || 'bg-gray-100 text-gray-800';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-48 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="h-64 rounded bg-gray-200"></div>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (error || !guide) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <PageContainer>
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="text-center">
              <h1 className="mb-4 text-2xl font-bold text-gray-900">Fout</h1>
              <p className="mb-6 text-gray-600">{error || 'Begeleider niet gevonden'}</p>
              <button
                onClick={() => router.push('/dashboard/organisator/begeleiders')}
                className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
              >
                Terug naar Begeleiders
              </button>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="begeleiders" />

      <PageContainer>
        {/* Page Title */}
        <PageTitle title={`${guide.voornaam} ${guide.achternaam}`} />

        {/* Error Message */}
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-600">{error}</p>
          </div>
        )}

        {/* Persoonsgegevens Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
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
                    disabled={saving}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-8">
              {/* Left side - Personal details */}
              <div className="max-w-4xl flex-1">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Voornaam
                        </label>
                        <input
                          type="text"
                          value={formData.voornaam}
                          onChange={(e) => handleInputChange('voornaam', e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField label="Voornaam" value={guide.voornaam} />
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
                          value={formData.achternaam}
                          onChange={(e) => handleInputChange('achternaam', e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField label="Achternaam" value={guide.achternaam} />
                    )}
                  </div>
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Geslacht
                        </label>
                        <select
                          value={formData.geslacht}
                          onChange={(e) => handleInputChange('geslacht', e.target.value)}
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
                          guide.geslacht
                            ? guide.geslacht.charAt(0).toUpperCase() + guide.geslacht.slice(1)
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
                          value={formData.geboortedatum}
                          onChange={(e) => handleInputChange('geboortedatum', e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField
                        label="Geboortedatum"
                        value={formatDate(guide.geboortedatum || '')}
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
                          value={formData.nationaliteit}
                          onChange={(e) => handleInputChange('nationaliteit', e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        />
                      </>
                    ) : (
                      <DataField label="Nationaliteit" value={guide.nationaliteit || '-'} />
                    )}
                  </div>
                  <div>
                    {editingSection === 'persoonsgegevens' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Voorkeurstaal
                        </label>
                        <select
                          value={formData.voorkeurstaal}
                          onChange={(e) => handleInputChange('voorkeurstaal', e.target.value)}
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
                        value={guide.voorkeurstaal || 'Nederlands'}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Right side - Profile photo */}
              <div className="flex-shrink-0">
                <div className="mb-3 flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gray-200">
                  {guide.profielfoto_url ? (
                    <img
                      src={guide.profielfoto_url}
                      alt={`${guide.voornaam} ${guide.achternaam}`}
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
        </div>

        {/* Contactgegevens Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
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
                    disabled={saving}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                </div>
              )}
            </div>

            <div className="max-w-4xl">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        E-mail adres
                      </label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => handleInputChange('email', e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="E-mail adres" value={guide.email} />
                  )}
                </div>
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
                      <input
                        type="tel"
                        value={formData.mobiel}
                        onChange={(e) => handleInputChange('mobiel', e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Mobiel" value={guide.mobiel || '-'} />
                  )}
                </div>
                <div>
                  {editingSection === 'contactgegevens' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Adres</label>
                      <input
                        type="text"
                        value={formData.adres}
                        onChange={(e) => handleInputChange('adres', e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Adres" value={guide.adres || '-'} />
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
                        value={formData.postcode}
                        onChange={(e) => handleInputChange('postcode', e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Postcode" value={guide.postcode || '-'} />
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
                        value={formData.woonplaats}
                        onChange={(e) => handleInputChange('woonplaats', e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      />
                    </>
                  ) : (
                    <DataField label="Woonplaats" value={guide.woonplaats || '-'} />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Noodcontact Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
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
                    disabled={saving}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                </div>
              )}
            </div>

            <div className="max-w-4xl">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Relatie</label>
                  {editingSection === 'noodcontact' ? (
                    <select
                      value={formData.noodcontact_relatie}
                      onChange={(e) => handleInputChange('noodcontact_relatie', e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    >
                      <option value="">Selecteer relatie</option>
                      <option value="Partner">Partner</option>
                      <option value="Ouder">Ouder</option>
                      <option value="Kind">Kind</option>
                      <option value="Broer/Zus">Broer/Zus</option>
                      <option value="Vriend/Vriendin">Vriend/Vriendin</option>
                      <option value="Anders">Anders</option>
                    </select>
                  ) : (
                    <p className="text-gray-900">{guide.noodcontact_relatie || '-'}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
                  {editingSection === 'noodcontact' ? (
                    <input
                      type="tel"
                      value={formData.noodcontact_mobiel}
                      onChange={(e) => handleInputChange('noodcontact_mobiel', e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  ) : (
                    <p className="text-gray-900">{guide.noodcontact_mobiel || '-'}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Volledige naam
                  </label>
                  {editingSection === 'noodcontact' ? (
                    <input
                      type="text"
                      value={formData.noodcontact_naam}
                      onChange={(e) => handleInputChange('noodcontact_naam', e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  ) : (
                    <p className="text-gray-900">{guide.noodcontact_naam || '-'}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Reis- en documentinformatie Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <SectionTitle title="Reis- en documentinformatie" />
                {editingSection !== 'documentinformatie' && (
                  <EditButton onClick={() => handleEditSection('documentinformatie')} />
                )}
              </div>
              {editingSection === 'documentinformatie' && (
                <div className="flex space-x-2">
                  <button
                    onClick={handleCancelEdit}
                    className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                  >
                    Annuleer
                  </button>
                  <button
                    onClick={() => handleSaveSection('documentinformatie')}
                    disabled={saving}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                </div>
              )}
            </div>

            <div className="max-w-4xl">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Paspoortnummer
                  </label>
                  {editingSection === 'documentinformatie' ? (
                    <input
                      type="text"
                      value={formData.paspoortnummer}
                      onChange={(e) => handleInputChange('paspoortnummer', e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  ) : (
                    <p className="text-gray-900">{guide.paspoortnummer || '-'}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Vervaldatum paspoort
                  </label>
                  {editingSection === 'documentinformatie' ? (
                    <input
                      type="date"
                      value={formData.paspoort_vervaldatum}
                      onChange={(e) => handleInputChange('paspoort_vervaldatum', e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  ) : (
                    <p className="text-gray-900">{formatDate(guide.paspoort_vervaldatum || '')}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Visum status
                  </label>
                  {editingSection === 'documentinformatie' ? (
                    <select
                      value={formData.visum_status}
                      onChange={(e) => handleInputChange('visum_status', e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    >
                      <option value="">Selecteer status</option>
                      <option value="Geldig">Geldig</option>
                      <option value="Verlopen">Verlopen</option>
                      <option value="Aangevraagd">Aangevraagd</option>
                      <option value="Nog aanvragen">Nog aanvragen</option>
                    </select>
                  ) : (
                    <p className="text-gray-900">{guide.visum_status || '-'}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Vervaldatum visum
                  </label>
                  {editingSection === 'documentinformatie' ? (
                    <input
                      type="date"
                      value={formData.visum_vervaldatum}
                      onChange={(e) => handleInputChange('visum_vervaldatum', e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  ) : (
                    <p className="text-gray-900">{formatDate(guide.visum_vervaldatum || '')}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Medische en bijzondere behoeften Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <SectionTitle title="Medische en bijzondere behoeften" />
                {editingSection !== 'medische' && (
                  <EditButton onClick={() => handleEditSection('medische')} />
                )}
              </div>
              {editingSection === 'medische' && (
                <div className="flex space-x-2">
                  <button
                    onClick={handleCancelEdit}
                    className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                  >
                    Annuleer
                  </button>
                  <button
                    onClick={() => handleSaveSection('medische')}
                    disabled={saving}
                    className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                </div>
              )}
            </div>

            <div className="max-w-4xl">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Medische aandoeningen
                </label>
                {editingSection === 'medische' ? (
                  <textarea
                    value={formData.medische_aandoeningen}
                    onChange={(e) => handleInputChange('medische_aandoeningen', e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    placeholder="Vermeld relevante medische informatie..."
                  />
                ) : (
                  <p className="text-gray-900">{guide.medische_aandoeningen || 'Geen'}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Reizen Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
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
                        className="px-6 py-4 text-center text-base whitespace-nowrap text-gray-500"
                      >
                        Geen reizen gevonden.
                      </td>
                    </tr>
                  ) : (
                    travels.map((travel) => (
                      <tr key={travel.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 text-base whitespace-nowrap text-gray-900">
                          {formatDate(travel.travel_date)}
                        </td>
                        <td className="px-6 py-4 text-base whitespace-nowrap text-gray-900">
                          {travel.travel_name}
                        </td>
                        <td className="px-6 py-4 text-base whitespace-nowrap text-gray-900">
                          <span
                            className={`inline-flex rounded-full px-2 text-sm leading-5 font-semibold ${
                              travel.travel_status === 'op_reis'
                                ? 'bg-blue-100 text-blue-800'
                                : travel.travel_status === 'voltooid'
                                  ? 'bg-green-100 text-green-800'
                                  : travel.travel_status === 'gearchiveerd'
                                    ? 'bg-gray-100 text-gray-800'
                                    : travel.travel_status === 'geannuleerd'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-yellow-100 text-yellow-800'
                            }`}
                          >
                            {travel.travel_status === 'gepland'
                              ? 'Gepland'
                              : travel.travel_status === 'op_reis'
                                ? 'Op reis'
                                : travel.travel_status === 'gearchiveerd'
                                  ? 'Gearchiveerd'
                                  : travel.travel_status === 'voltooid'
                                    ? 'Voltooid'
                                    : travel.travel_status === 'geannuleerd'
                                      ? 'Geannuleerd'
                                      : 'Onbekend'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right text-base font-medium whitespace-nowrap">
                          <button
                            onClick={() =>
                              router.push(`/dashboard/organisator/reizen/${travel.id}`)
                            }
                            className="text-yellow-400 hover:text-yellow-600"
                          >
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
        </div>

        {/* Documenten Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Documenten</h2>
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
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
                      onChange={handleDocumentUpload}
                      disabled={uploadingDocument}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 file:mr-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  </div>
                </div>
                {uploadingDocument && (
                  <div className="mt-3 text-sm text-gray-600">Document wordt geüpload...</div>
                )}
              </div>
            )}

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
                        className="px-6 py-4 text-center text-sm whitespace-nowrap text-gray-500"
                      >
                        Geen documenten gevonden.
                      </td>
                    </tr>
                  ) : (
                    documents.map((document) => (
                      <tr key={document.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 text-sm whitespace-nowrap text-gray-900">
                          {document.document_name}
                        </td>
                        <td className="px-6 py-4 text-sm whitespace-nowrap text-gray-900">
                          {formatDateTime(document.upload_date)}
                        </td>
                        <td className="px-6 py-4 text-sm font-medium whitespace-nowrap">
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
                            <div className="relative flex items-center">
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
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
        </div>

        {/* Toegang & appgebruik Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
            <SectionTitle title="Toegang & appgebruik" className="mb-4" />

            <div className="max-w-4xl">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Accountstatus
                  </label>
                  <span
                    className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${getStatusBadge(guideUser?.status || 'pending')}`}
                  >
                    {(guideUser?.status || 'pending').charAt(0).toUpperCase() +
                      (guideUser?.status || 'pending').slice(1)}
                  </span>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Laatste app login
                  </label>
                  <p className="text-gray-900">
                    {guideUser?.last_login ? formatDateTime(guideUser.last_login) : 'Geen'}
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Appversie</label>
                  <p className="text-gray-900">{guide.app_versie || '1.0.1'}</p>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Verificatiestatus documenten
                  </label>
                  <span
                    className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${
                      guide.documenten_verificatiestatus === 'compleet'
                        ? 'bg-green-100 text-green-800'
                        : guide.documenten_verificatiestatus === 'pending'
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {guide.documenten_verificatiestatus
                      ? guide.documenten_verificatiestatus.charAt(0).toUpperCase() +
                        guide.documenten_verificatiestatus.slice(1)
                      : 'Pending'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Beheer Section */}
        <div className="mb-6 rounded-lg bg-white shadow">
          <div className="p-6">
            <SectionTitle title="Beheer" className="mb-4" />

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleResetPassword}
                className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
              >
                Wachtwoord resetten
              </button>
              <button className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500">
                Opnieuw uitnodigen
              </button>
              <button
                onClick={handleToggleStatus}
                disabled={saving}
                className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? 'Bezig...'
                  : guideUser?.status === 'actief'
                    ? 'Account deactiveren'
                    : 'Account activeren'}
              </button>
              <button className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500">
                AVG anonimiseren
              </button>
              <button
                onClick={() => setDeleteConfirmation(guide.id)}
                className="rounded bg-red-600 px-4 py-2 text-sm text-white transition-colors hover:bg-red-700"
              >
                Begeleider verwijderen
              </button>
            </div>
          </div>
        </div>

        {/* Back Button */}
        <div className="flex justify-start">
          <button
            onClick={() => router.push('/dashboard/organisator/begeleiders')}
            className="px-4 py-2 text-gray-600 transition-colors hover:text-gray-800"
          >
            ← Terug naar Begeleiders
          </button>
        </div>

        {/* Delete Confirmation Modal */}
        <ConfirmationModal
          isOpen={!!deleteConfirmation}
          title="Begeleider Verwijderen"
          message="Weet je zeker dat je deze begeleider wilt verwijderen? Dit kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
          confirmationText="verwijder"
          requireTextInput={true}
          onConfirm={handleDeleteGuide}
          onCancel={() => setDeleteConfirmation(null)}
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          isLoading={deleting}
        />
      </PageContainer>
    </div>
  );
}
