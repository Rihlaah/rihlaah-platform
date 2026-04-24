'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import TemplateVariableToolbar from '@/components/booking/TemplateVariableToolbar';
import InputField from '@/components/forms/InputField';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import RichTextEditor from '@/components/ui/RichTextEditor';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';

import type { RichTextEditorRef } from '@/components/ui/RichTextEditor';

interface DefaultRoomConfigItem {
  name: string;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
}

interface OrganizationBookingSettings {
  id?: string;
  organisatie_id?: string;
  branding_logo_url?: string | null;
  branding_header_image_url?: string | null;
  branding_primary_color?: string | null;
  branding_secondary_color?: string | null;
  branding_background_color?: string | null;
  branding_header_background_color?: string | null;
  branding_button_color?: string | null;
  branding_text_color?: string | null;
  welcome_text?: string | null;
  persons_config?: any;
  roomtypes_config?: any;
  extras_config?: any;
  deposit_enabled_default?: boolean;
  deposit_percentage_default?: number | null;
  payment_providers_default?: any;
  modal_config?: any;
  longinfo_default?: string | null;
  faq_default?: any;
  default_room_config?: DefaultRoomConfigItem[] | null;
  created_at?: string;
  updated_at?: string;
}

export default function BoekingenInstellingenPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [settings, setSettings] = useState<OrganizationBookingSettings | null>(null);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<any>({});
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingHeaderImage, setUploadingHeaderImage] = useState(false);
  const [uploadingRoomTypeImages, setUploadingRoomTypeImages] = useState<Record<string, boolean>>(
    {},
  );
  const [uploadingExtraImages, setUploadingExtraImages] = useState<Record<string, boolean>>({});
  const reisinformatieEditorRef = useRef<RichTextEditorRef>(null);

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
        if (userData?.organisatie_id) {
          await loadSettings(userData.organisatie_id);
        }
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };

    getUser();
  }, [router]);

  const loadSettings = async (organisatieId: string) => {
    try {
      setLoading(true);
      setError(null);

      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Get Supabase URL from environment variable
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
      }
      // Remove trailing slash if present to avoid double slashes
      const cleanUrl = supabaseUrl.replace(/\/$/, '');

      // Call Edge Function to get settings
      const response = await fetch(`${cleanUrl}/functions/v1/organizer-settings-booking`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        let errorMessage = 'Failed to load settings';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      setSettings(data.data || {});
    } catch (error: any) {
      console.error('Error loading settings:', error);
      setError(error.message || 'Er is een fout opgetreden bij het laden van de instellingen');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!user?.organisatie_id) {
      return;
    }

    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Get Supabase URL from environment variable
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
      }
      // Remove trailing slash if present to avoid double slashes
      const cleanUrl = supabaseUrl.replace(/\/$/, '');

      // Prepare data for API (only include fields that are defined)
      const payload: any = {};
      Object.keys(editFormData).forEach((key) => {
        if (editFormData[key] !== undefined) {
          // For default_room_config, remove the 'id' field as it's only for frontend tracking
          if (key === 'default_room_config' && Array.isArray(editFormData[key])) {
            payload[key] = editFormData[key].map((room: any) => {
              const { id, ...rest } = room;
              return rest;
            });
          } else if (key === 'extras_config' && Array.isArray(editFormData[key])) {
            // For extras_config, remove the 'id' field as it's only for frontend tracking
            payload[key] = editFormData[key].map((extra: any) => {
              const { id, ...rest } = extra;
              return rest;
            });
          } else if (key === 'persons_config' && Array.isArray(editFormData[key])) {
            // For persons_config, remove the 'id' field as it's only for frontend tracking
            payload[key] = editFormData[key].map((person: any) => {
              const { id, ...rest } = person;
              return rest;
            });
          } else if (key === 'faq_default' && Array.isArray(editFormData[key])) {
            // For faq_default, remove the 'id' field as it's only for frontend tracking
            payload[key] = editFormData[key].map((faq: any) => {
              const { id, ...rest } = faq;
              return rest;
            });
          } else {
            payload[key] = editFormData[key];
          }
        }
      });

      // Debug logging
      console.log(
        'Saving organization booking settings - payload:',
        JSON.stringify(payload, null, 2),
      );
      console.log('default_room_config in payload:', payload.default_room_config);
      console.log(
        'default_room_config with image_urls:',
        payload.default_room_config?.map((r: any) => ({ name: r.name, image_url: r.image_url })),
      );
      console.log(
        'editFormData.default_room_config before save:',
        editFormData.default_room_config?.map((r: any) => ({
          name: r.name,
          image_url: r.image_url,
        })),
      );

      // Call Edge Function to save settings
      const response = await fetch(`${cleanUrl}/functions/v1/organizer-settings-booking`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let errorMessage = 'Failed to save settings';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      setSettings(data.data);
      setEditingSection(null);
      setEditFormData({});
      setSuccess('Instellingen succesvol opgeslagen');

      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(null), 3000);
    } catch (error: any) {
      console.error('Error saving settings:', error);
      setError(error.message || 'Er is een fout opgetreden bij het opslaan van de instellingen');
    } finally {
      setSaving(false);
    }
  };

  const handleEditSection = (section: string) => {
    setEditingSection(section);
    // Initialize form data with current values
    if (settings) {
      // For persons_config, ensure each item has an id and proper structure
      if (
        section === 'personen' &&
        settings.persons_config &&
        Array.isArray(settings.persons_config)
      ) {
        const normalizedPersons = settings.persons_config.map((person: any, index: number) => ({
          id:
            person.id || `person_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
          name: person.name || '',
          description: person.description || '',
          active: person.active !== undefined ? person.active : true,
          sortOrder:
            person.sortOrder !== undefined
              ? person.sortOrder
              : person.order !== undefined
                ? person.order
                : index,
          order: person.order !== undefined ? person.order : index, // Keep for backward compatibility
        }));
        setEditFormData({ ...settings, persons_config: normalizedPersons });
      } else if (
        section === 'extras' &&
        settings.extras_config &&
        Array.isArray(settings.extras_config)
      ) {
        // For extras_config, ensure each item has an id and proper structure
        const normalizedExtras = settings.extras_config.map((extra: any, index: number) => ({
          id: extra.id || `extra_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
          name: extra.name || '',
          text_field_1: extra.text_field_1 || '',
          text_field_2: extra.text_field_2 || '',
          text_field_3: extra.text_field_3 || '',
          price_per_person: extra.price_per_person || 0,
          order: extra.order !== undefined ? extra.order : index,
          image_url: extra.image_url || null,
        }));
        setEditFormData({ ...settings, extras_config: normalizedExtras });
      } else if (
        section === 'standaard-kamerteksten' &&
        settings.default_room_config &&
        Array.isArray(settings.default_room_config)
      ) {
        // For default_room_config, ensure each item has an id and proper structure
        const normalizedRooms = settings.default_room_config.map((room: any, index: number) => ({
          id: room.id || `room_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
          name: room.name || '',
          description_1: room.description_1 || '',
          description_2: room.description_2 || '',
          description_3: room.description_3 || '',
          image_url: room.image_url || null,
        }));
        setEditFormData({ ...settings, default_room_config: normalizedRooms });
      } else if (section === 'faq' && settings.faq_default && Array.isArray(settings.faq_default)) {
        // For faq_default, ensure each item has an id and proper structure
        const normalizedFaqs = settings.faq_default.map((faq: any, index: number) => ({
          id: faq.id || `faq_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
          order: faq.order !== undefined ? faq.order : index + 1,
          question: faq.question || '',
          answer: faq.answer || '',
        }));
        setEditFormData({ ...settings, faq_default: normalizedFaqs });
      } else {
        setEditFormData({ ...settings });
      }
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    setEditFormData({});
  };

  const handleInputChange = (field: string, value: any) => {
    setEditFormData((prev: any) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleToggleChange = (field: string, value: boolean) => {
    handleInputChange(field, value);
  };

  const handleInsertTemplateVariable = (variable: string) => {
    if (reisinformatieEditorRef.current) {
      reisinformatieEditorRef.current.insertContent(variable);
    } else {
      // Fallback: append to end of text
      const currentValue = editFormData.longinfo_default || '';
      handleInputChange('longinfo_default', currentValue + variable);
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user?.organisatie_id) {
      return;
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.type)) {
      setError('Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      setUploadingLogo(true);
      setError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organisationId', user.organisatie_id);

      // Upload to API
      const response = await fetch('/api/upload/organization-logo', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { url: logoUrl } = await response.json();

      // Update settings state with new logo URL
      setSettings((prev) => (prev ? { ...prev, branding_logo_url: logoUrl } : null));

      // Also update the editFormData state with the new logo URL
      setEditFormData((prev: any) => ({
        ...prev,
        branding_logo_url: logoUrl,
      }));

      // Reload settings to ensure everything is in sync
      if (user?.organisatie_id) {
        await loadSettings(user.organisatie_id);
      }
    } catch (error) {
      console.error('Error uploading logo:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van het logo',
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleHeaderImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user?.organisatie_id) {
      return;
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.type)) {
      setError('Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      setUploadingHeaderImage(true);
      setError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organisationId', user.organisatie_id);

      // Upload to API
      const response = await fetch('/api/upload/organization-header-image', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { url: headerImageUrl } = await response.json();

      // Update settings state with new header image URL
      setSettings((prev) => (prev ? { ...prev, branding_header_image_url: headerImageUrl } : null));

      // Also update the editFormData state with the new header image URL
      setEditFormData((prev: any) => ({
        ...prev,
        branding_header_image_url: headerImageUrl,
      }));

      // Reload settings to ensure everything is in sync
      if (user?.organisatie_id) {
        await loadSettings(user.organisatie_id);
      }
    } catch (error) {
      console.error('Error uploading header image:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van de omslagfoto',
      );
    } finally {
      setUploadingHeaderImage(false);
    }
  };

  // Handle room type image upload
  const handleRoomTypeImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    index: number,
  ) => {
    console.log('handleRoomTypeImageUpload called', { index, hasFile: !!event.target.files?.[0] });
    const file = event.target.files?.[0];
    if (!file) {
      console.log('No file selected');
      return;
    }
    if (!user?.organisatie_id) {
      console.log('No organisation ID');
      setError('Organisatie ID ontbreekt');
      return;
    }

    const room = editFormData.default_room_config?.[index];
    console.log('Room data:', room);
    if (!room) {
      console.log('No room found at index', index);
      setError('Kamertype niet gevonden');
      return;
    }
    // Use room name if available, otherwise use a temporary name based on index
    const roomTypeName =
      room.name && room.name.trim() !== '' ? room.name.trim() : `kamertype_${index}_${Date.now()}`;

    if (!room.name || room.name.trim() === '') {
      console.log('Room name is empty, using temporary name:', roomTypeName);
      // Update the room with the temporary name so it can be used for the upload
      const updated = [...(editFormData.default_room_config || [])];
      updated[index] = { ...updated[index], name: roomTypeName };
      handleInputChange('default_room_config', updated);
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.type)) {
      setError('Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      console.log('Starting upload for room:', room.name);
      setUploadingRoomTypeImages((prev) => ({ ...prev, [room.id || index]: true }));
      setError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organisationId', user.organisatie_id);
      // Use the room name (which might be the temporary name we just set)
      const currentRoom = editFormData.default_room_config?.[index];
      const roomTypeName = currentRoom?.name || room.name || `kamertype_${index}_${Date.now()}`;
      formData.append('roomTypeName', roomTypeName);

      console.log('Uploading to API:', {
        fileName: file.name,
        fileSize: file.size,
        roomTypeName: room.name,
      });

      // Upload to API
      const response = await fetch('/api/upload/room-type-image', {
        method: 'POST',
        body: formData,
      });

      console.log('API response status:', response.status, response.ok);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        console.error('API error:', errorData);
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const data = await response.json();
      console.log('Upload successful, received URL:', data.url);

      const { url: imageUrl } = data;

      // Update editFormData with new image URL
      const updated = [...(editFormData.default_room_config || [])];
      updated[index] = { ...updated[index], image_url: imageUrl };
      handleInputChange('default_room_config', updated);

      console.log('Image URL updated in state');
    } catch (error) {
      console.error('Error uploading room type image:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van de kamertype foto',
      );
    } finally {
      setUploadingRoomTypeImages((prev) => ({ ...prev, [room.id || index]: false }));
    }
  };

  // Handle extra image upload
  const handleExtraImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    index: number,
  ) => {
    console.log('handleExtraImageUpload called', { index, hasFile: !!event.target.files?.[0] });
    const file = event.target.files?.[0];
    if (!file) {
      console.log('No file selected');
      return;
    }
    if (!user?.organisatie_id) {
      console.log('No organisation ID');
      setError('Organisatie ID ontbreekt');
      return;
    }

    const extra = editFormData.extras_config?.[index];
    console.log('Extra data:', extra);
    if (!extra) {
      console.log('No extra found at index', index);
      setError('Extra niet gevonden');
      return;
    }
    // Use extra name if available, otherwise use a temporary name based on index
    const extraName =
      extra.name && extra.name.trim() !== '' ? extra.name.trim() : `extra_${index}_${Date.now()}`;

    if (!extra.name || extra.name.trim() === '') {
      console.log('Extra name is empty, using temporary name:', extraName);
      // Update the extra with the temporary name so it can be used for the upload
      const updated = [...(editFormData.extras_config || [])];
      updated[index] = { ...updated[index], name: extraName };
      handleInputChange('extras_config', updated);
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.type)) {
      setError('Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      console.log('Starting upload for extra:', extraName);
      setUploadingExtraImages((prev) => ({ ...prev, [extra.id || index]: true }));
      setError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organisationId', user.organisatie_id);
      // Use the extra name (which might be the temporary name we just set)
      const currentExtra = editFormData.extras_config?.[index];
      const finalExtraName = currentExtra?.name || extra.name || `extra_${index}_${Date.now()}`;
      formData.append('extraName', finalExtraName);

      console.log('Uploading to API:', {
        fileName: file.name,
        fileSize: file.size,
        extraName: finalExtraName,
      });

      // Upload to API
      const response = await fetch('/api/upload/extra-image', {
        method: 'POST',
        body: formData,
      });

      console.log('API response status:', response.status, response.ok);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        console.error('API error:', errorData);
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const data = await response.json();
      console.log('Upload successful, received URL:', data.url);

      const { url: imageUrl } = data;

      // Update editFormData with new image URL
      const updated = [...(editFormData.extras_config || [])];
      updated[index] = { ...updated[index], image_url: imageUrl };
      handleInputChange('extras_config', updated);

      console.log('Image URL updated in state');
    } catch (error) {
      console.error('Error uploading extra image:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van de extra foto',
      );
    } finally {
      setUploadingExtraImages((prev) => ({ ...prev, [extra.id || index]: false }));
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen-instellingen" />
        <PageContainer className="py-6">
          <div className="px-4 py-6 sm:px-0">
            <div className="animate-pulse">
              <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
              <div className="space-y-6">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="rounded-lg bg-white p-6 shadow">
                    <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="boekingen-instellingen" />

      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          {/* Page Title */}
          <PageTitle title="Boeking-instellingen" className="mb-8" />

          {/* Success/Error Messages */}
          {success && (
            <div className="mb-6 rounded-md border border-green-200 bg-green-50 p-4">
              <div className="text-green-700">{success}</div>
            </div>
          )}
          {error && (
            <div className="mb-6 rounded-md border border-red-200 bg-red-50 p-4">
              <div className="text-red-700">{error}</div>
            </div>
          )}

          <div className="space-y-6">
            {/* Welcome Text Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Welkomsttekst" />
                  {editingSection !== 'welcome' && (
                    <button
                      onClick={() => handleEditSection('welcome')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'welcome' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              {editingSection === 'welcome' ? (
                <textarea
                  value={editFormData.welcome_text || ''}
                  onChange={(e) => handleInputChange('welcome_text', e.target.value)}
                  className="min-h-[100px] w-full rounded-lg border border-yellow-400 p-3 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
                  placeholder="Welkomsttekst voor de boekingspagina..."
                />
              ) : (
                <div className="border-b border-dashed border-yellow-400 pb-1 whitespace-pre-line text-gray-600">
                  {settings?.welcome_text || '-'}
                </div>
              )}
            </div>

            {/* Branding Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Branding" />
                  {editingSection !== 'branding' && (
                    <button
                      onClick={() => handleEditSection('branding')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'branding' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-1 font-bold text-gray-800">Bedrijfslogo</p>
                  {editingSection === 'branding' ? (
                    <div className="space-y-3">
                      {/* Current logo preview */}
                      {editFormData.branding_logo_url || settings?.branding_logo_url ? (
                        <div className="mb-3">
                          <img
                            src={
                              editFormData.branding_logo_url || settings?.branding_logo_url || ''
                            }
                            alt="Huidig logo"
                            className="max-h-[100px] max-w-[200px] rounded border border-gray-200 bg-white object-contain p-2"
                          />
                        </div>
                      ) : null}

                      {/* File input */}
                      <div className="relative">
                        <input
                          type="file"
                          accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                          onChange={handleLogoUpload}
                          disabled={uploadingLogo}
                          className="hidden"
                          id="logo-upload-input"
                        />
                        <label
                          htmlFor="logo-upload-input"
                          className={`inline-flex cursor-pointer items-center rounded px-4 py-2 text-sm transition-colors ${
                            uploadingLogo
                              ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                              : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500'
                          }`}
                        >
                          {uploadingLogo ? (
                            <>
                              <svg
                                className="mr-2 -ml-1 h-4 w-4 animate-spin text-gray-800"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Uploaden...
                            </>
                          ) : (
                            <>
                              <svg
                                className="mr-2 h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                />
                              </svg>
                              {editFormData.branding_logo_url || settings?.branding_logo_url
                                ? 'Logo vervangen'
                                : 'Logo uploaden'}
                            </>
                          )}
                        </label>
                      </div>
                      {editFormData.branding_logo_url || settings?.branding_logo_url ? (
                        <p className="text-xs text-gray-500">
                          Klik op "Logo vervangen" om een nieuw logo te uploaden
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div>
                      {settings?.branding_logo_url ? (
                        <div className="mb-2">
                          <img
                            src={settings.branding_logo_url}
                            alt="Bedrijfslogo"
                            className="max-h-[100px] max-w-[200px] rounded border border-gray-200 bg-white object-contain p-2"
                          />
                        </div>
                      ) : (
                        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                          Geen logo geüpload
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Header en footer</p>
                  {editingSection === 'branding' ? (
                    <InputField
                      type="text"
                      value={editFormData.branding_header_background_color || ''}
                      onChange={(value) =>
                        handleInputChange('branding_header_background_color', value)
                      }
                      placeholder="#f2eadf"
                    />
                  ) : (
                    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                      {settings?.branding_header_background_color || '-'}
                    </p>
                  )}
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Pagina-achtergrondkleur</p>
                  {editingSection === 'branding' ? (
                    <InputField
                      type="text"
                      value={editFormData.branding_background_color || ''}
                      onChange={(value) => handleInputChange('branding_background_color', value)}
                      placeholder="#f0f7f3"
                    />
                  ) : (
                    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                      {settings?.branding_background_color || '-'}
                    </p>
                  )}
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Modal-achtergrondkleur</p>
                  {editingSection === 'branding' ? (
                    <InputField
                      type="text"
                      value={editFormData.branding_secondary_color || ''}
                      onChange={(value) => handleInputChange('branding_secondary_color', value)}
                      placeholder="#f5efe7"
                    />
                  ) : (
                    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                      {settings?.branding_secondary_color || '-'}
                    </p>
                  )}
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Knopkleur</p>
                  {editingSection === 'branding' ? (
                    <InputField
                      type="text"
                      value={editFormData.branding_button_color || ''}
                      onChange={(value) => handleInputChange('branding_button_color', value)}
                      placeholder="#b38944"
                    />
                  ) : (
                    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                      {settings?.branding_button_color || '-'}
                    </p>
                  )}
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Algemene Tekstkleur</p>
                  {editingSection === 'branding' ? (
                    <InputField
                      type="text"
                      value={editFormData.branding_text_color || ''}
                      onChange={(value) => handleInputChange('branding_text_color', value)}
                      placeholder="#000000"
                    />
                  ) : (
                    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                      {settings?.branding_text_color || '-'}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Reisinformatie-modal Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Reisinformatie-modal" />
                  {editingSection !== 'modal' && (
                    <button
                      onClick={() => handleEditSection('modal')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'modal' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <p className="mb-1 font-bold text-gray-800">Omslagfoto</p>
                  {editingSection === 'modal' ? (
                    <div className="space-y-3">
                      {/* Current header image preview */}
                      {editFormData.branding_header_image_url ||
                      settings?.branding_header_image_url ? (
                        <div className="mb-3">
                          <img
                            src={
                              editFormData.branding_header_image_url ||
                              settings?.branding_header_image_url ||
                              ''
                            }
                            alt="Huidige omslagfoto"
                            className="max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
                          />
                        </div>
                      ) : null}

                      {/* File input */}
                      <div className="relative">
                        <input
                          type="file"
                          accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                          onChange={handleHeaderImageUpload}
                          disabled={uploadingHeaderImage}
                          className="hidden"
                          id="header-image-upload-input"
                        />
                        <label
                          htmlFor="header-image-upload-input"
                          className={`inline-flex cursor-pointer items-center rounded px-4 py-2 text-sm transition-colors ${
                            uploadingHeaderImage
                              ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                              : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500'
                          }`}
                        >
                          {uploadingHeaderImage ? (
                            <>
                              <svg
                                className="mr-2 -ml-1 h-4 w-4 animate-spin text-gray-800"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Uploaden...
                            </>
                          ) : (
                            <>
                              <svg
                                className="mr-2 h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                />
                              </svg>
                              {editFormData.branding_header_image_url ||
                              settings?.branding_header_image_url
                                ? 'Omslagfoto vervangen'
                                : 'Omslagfoto uploaden'}
                            </>
                          )}
                        </label>
                      </div>
                      {editFormData.branding_header_image_url ||
                      settings?.branding_header_image_url ? (
                        <p className="text-xs text-gray-500">
                          Klik op "Omslagfoto vervangen" om een nieuwe omslagfoto te uploaden
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div>
                      {settings?.branding_header_image_url ? (
                        <div className="mb-2">
                          <img
                            src={settings.branding_header_image_url}
                            alt="Omslagfoto"
                            className="max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
                          />
                        </div>
                      ) : (
                        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                          Geen omslagfoto geüpload
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Promotielabel</p>
                  {editingSection === 'modal' ? (
                    <InputField
                      type="text"
                      value={editFormData.modal_config?.promotion_label || ''}
                      onChange={(value) =>
                        handleInputChange('modal_config', {
                          ...(editFormData.modal_config || {}),
                          promotion_label: value,
                        })
                      }
                      placeholder="Mega deal!"
                    />
                  ) : (
                    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                      {settings?.modal_config?.promotion_label || '-'}
                    </p>
                  )}
                </div>
                {[1, 2, 3, 4, 5].map((num) => (
                  <div key={num}>
                    <p className="mb-1 font-bold text-gray-800">Tekstveld {num}</p>
                    {editingSection === 'modal' ? (
                      <InputField
                        type="text"
                        value={editFormData.modal_config?.[`text_field_${num}`] || ''}
                        onChange={(value) =>
                          handleInputChange('modal_config', {
                            ...(editFormData.modal_config || {}),
                            [`text_field_${num}`]: value,
                          })
                        }
                        placeholder={`Tekstveld ${num}`}
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {settings?.modal_config?.[`text_field_${num}`] || '-'}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Personen Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Personen" />
                  {editingSection !== 'personen' && (
                    <button
                      onClick={() => handleEditSection('personen')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'personen' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              {editingSection === 'personen' ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">
                            Omschrijving
                          </th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Actief</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editFormData.persons_config &&
                        Array.isArray(editFormData.persons_config) &&
                        editFormData.persons_config.length > 0 ? (
                          editFormData.persons_config.map((person: any, index: number) => (
                            <tr key={person.id || index} className="border-b border-gray-100">
                              <td className="px-4 py-2">
                                <InputField
                                  type="number"
                                  value={
                                    person.sortOrder !== undefined
                                      ? person.sortOrder
                                      : person.order !== undefined
                                        ? person.order
                                        : index
                                  }
                                  onChange={(value) => {
                                    const updated = [...(editFormData.persons_config || [])];
                                    updated[index] = {
                                      ...updated[index],
                                      sortOrder: parseInt(value) || index,
                                      order: parseInt(value) || index, // Keep backward compatibility
                                    };
                                    handleInputChange('persons_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={person.name || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.persons_config || [])];
                                    updated[index] = { ...updated[index], name: value };
                                    handleInputChange('persons_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={person.description || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.persons_config || [])];
                                    updated[index] = { ...updated[index], description: value };
                                    handleInputChange('persons_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <label className="relative inline-flex cursor-pointer items-center">
                                  <input
                                    type="checkbox"
                                    checked={
                                      person.active !== undefined
                                        ? person.active
                                        : person.active === false
                                          ? false
                                          : true
                                    }
                                    onChange={(e) => {
                                      const updated = [...(editFormData.persons_config || [])];
                                      updated[index] = {
                                        ...updated[index],
                                        active: e.target.checked,
                                      };
                                      handleInputChange('persons_config', updated);
                                    }}
                                    className="peer sr-only"
                                  />
                                  <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                                </label>
                              </td>
                              <td className="px-4 py-2">
                                <button
                                  onClick={() => {
                                    const updated = [...(editFormData.persons_config || [])];
                                    updated.splice(index, 1);
                                    handleInputChange('persons_config', updated);
                                  }}
                                  className="text-red-500 transition-colors hover:text-red-700"
                                  title="Verwijderen"
                                >
                                  <svg
                                    className="h-5 w-5"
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
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="px-4 py-4 text-center text-gray-500">
                              Geen personen geconfigureerd
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <button
                    onClick={() => {
                      const currentConfig = editFormData.persons_config || [];
                      const newPerson = {
                        id: `person_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        name: '',
                        description: '',
                        active: true,
                        sortOrder: currentConfig.length,
                        order: currentConfig.length, // Backward compatibility
                      };
                      handleInputChange('persons_config', [...currentConfig, newPerson]);
                    }}
                    className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                    <span>+ Type toevoegen</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">
                          Omschrijving
                        </th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Actief</th>
                      </tr>
                    </thead>
                    <tbody>
                      {settings?.persons_config && Array.isArray(settings.persons_config) ? (
                        settings.persons_config
                          .filter((person: any) => person.active !== false) // Show only active by default, or all if active is not set
                          .sort((a: any, b: any) => {
                            const orderA =
                              a.sortOrder !== undefined
                                ? a.sortOrder
                                : a.order !== undefined
                                  ? a.order
                                  : 0;
                            const orderB =
                              b.sortOrder !== undefined
                                ? b.sortOrder
                                : b.order !== undefined
                                  ? b.order
                                  : 0;
                            return orderA - orderB;
                          })
                          .map((person: any, index: number) => (
                            <tr key={person.id || index} className="border-b border-gray-100">
                              <td className="px-4 py-2 text-gray-600">
                                {person.sortOrder !== undefined
                                  ? person.sortOrder
                                  : person.order !== undefined
                                    ? person.order
                                    : index + 1}
                              </td>
                              <td className="px-4 py-2 text-gray-600">{person.name || '-'}</td>
                              <td className="px-4 py-2 text-gray-600">
                                {person.description || '-'}
                              </td>
                              <td className="px-4 py-2 text-gray-600">
                                <div
                                  className={`h-6 w-11 rounded-full ${person.active !== false ? 'bg-yellow-400' : 'bg-gray-200'}`}
                                >
                                  <div
                                    className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${person.active !== false ? 'translate-x-5' : ''}`}
                                  ></div>
                                </div>
                              </td>
                            </tr>
                          ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                            Geen personen geconfigureerd
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Standaard Kamerteksten Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Standaard Kamerteksten" />
                  {editingSection !== 'standaard-kamerteksten' && (
                    <button
                      onClick={() => handleEditSection('standaard-kamerteksten')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'standaard-kamerteksten' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              {editingSection === 'standaard-kamerteksten' ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="px-4 py-2 text-left font-bold text-gray-800">
                            Kamertype Naam
                          </th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 1</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 2</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 3</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editFormData.default_room_config &&
                        Array.isArray(editFormData.default_room_config) &&
                        editFormData.default_room_config.length > 0 ? (
                          editFormData.default_room_config.map((room: any, index: number) => (
                            <tr key={room.id || index} className="border-b border-gray-100">
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={room.name || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.default_room_config || [])];
                                    updated[index] = { ...updated[index], name: value };
                                    handleInputChange('default_room_config', updated);
                                  }}
                                  placeholder="Bijv. 2-persoonskamer"
                                />
                              </td>
                              <td className="px-4 py-2">
                                <div className="space-y-2">
                                  {room.image_url ? (
                                    <div className="mb-2">
                                      <img
                                        src={room.image_url}
                                        alt={`Foto voor ${room.name || 'kamertype'}`}
                                        className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                      />
                                    </div>
                                  ) : null}
                                  <div className="relative">
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                                      onChange={(e) => handleRoomTypeImageUpload(e, index)}
                                      disabled={uploadingRoomTypeImages[room.id || index] || false}
                                      className="hidden"
                                      id={`room-type-image-upload-${room.id || index}`}
                                    />
                                    <label
                                      htmlFor={`room-type-image-upload-${room.id || index}`}
                                      className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${
                                        uploadingRoomTypeImages[room.id || index]
                                          ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                                          : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500'
                                      }`}
                                    >
                                      {uploadingRoomTypeImages[room.id || index] ? (
                                        <>
                                          <svg
                                            className="mr-1 -ml-1 h-3 w-3 animate-spin text-gray-800"
                                            xmlns="http://www.w3.org/2000/svg"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                          >
                                            <circle
                                              className="opacity-25"
                                              cx="12"
                                              cy="12"
                                              r="10"
                                              stroke="currentColor"
                                              strokeWidth="4"
                                            ></circle>
                                            <path
                                              className="opacity-75"
                                              fill="currentColor"
                                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                            ></path>
                                          </svg>
                                          Uploaden...
                                        </>
                                      ) : (
                                        <>
                                          <svg
                                            className="mr-1 h-3 w-3"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                          >
                                            <path
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                              strokeWidth={2}
                                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                            />
                                          </svg>
                                          {room.image_url ? 'Vervangen' : 'Uploaden'}
                                        </>
                                      )}
                                    </label>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={room.description_1 || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.default_room_config || [])];
                                    updated[index] = { ...updated[index], description_1: value };
                                    handleInputChange('default_room_config', updated);
                                  }}
                                  placeholder="Beschrijving 1"
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={room.description_2 || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.default_room_config || [])];
                                    updated[index] = { ...updated[index], description_2: value };
                                    handleInputChange('default_room_config', updated);
                                  }}
                                  placeholder="Beschrijving 2"
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={room.description_3 || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.default_room_config || [])];
                                    updated[index] = { ...updated[index], description_3: value };
                                    handleInputChange('default_room_config', updated);
                                  }}
                                  placeholder="Beschrijving 3"
                                />
                              </td>
                              <td className="px-4 py-2">
                                <button
                                  onClick={() => {
                                    const updated = [...(editFormData.default_room_config || [])];
                                    updated.splice(index, 1);
                                    handleInputChange('default_room_config', updated);
                                  }}
                                  className="text-red-500 transition-colors hover:text-red-700"
                                  title="Verwijderen"
                                >
                                  <svg
                                    className="h-5 w-5"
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
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={6} className="px-4 py-4 text-center text-gray-500">
                              Geen kamerteksten geconfigureerd
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <button
                    onClick={() => {
                      const currentConfig = editFormData.default_room_config || [];
                      const newRoom = {
                        id: `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        name: '',
                        description_1: '',
                        description_2: '',
                        description_3: '',
                        image_url: null,
                      };
                      handleInputChange('default_room_config', [...currentConfig, newRoom]);
                    }}
                    className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                    <span>+ Kamertekst toevoegen</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="px-4 py-2 text-left font-bold text-gray-800">
                          Kamertype Naam
                        </th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 1</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 2</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 3</th>
                      </tr>
                    </thead>
                    <tbody>
                      {settings?.default_room_config &&
                      Array.isArray(settings.default_room_config) &&
                      settings.default_room_config.length > 0 ? (
                        settings.default_room_config.map((room: any, index: number) => (
                          <tr key={room.id || index} className="border-b border-gray-100">
                            <td className="px-4 py-2 font-medium text-gray-600">
                              {room.name || '-'}
                            </td>
                            <td className="px-4 py-2">
                              {room.image_url ? (
                                <img
                                  src={room.image_url}
                                  alt={`Foto voor ${room.name || 'kamertype'}`}
                                  className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                />
                              ) : (
                                <span className="text-sm text-gray-400">Geen foto</span>
                              )}
                            </td>
                            <td className="px-4 py-2 text-gray-600">{room.description_1 || '-'}</td>
                            <td className="px-4 py-2 text-gray-600">{room.description_2 || '-'}</td>
                            <td className="px-4 py-2 text-gray-600">{room.description_3 || '-'}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5} className="px-4 py-4 text-center text-gray-500">
                            Geen kamerteksten geconfigureerd
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Extra's Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Extra's" />
                  {editingSection !== 'extras' && (
                    <button
                      onClick={() => handleEditSection('extras')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'extras' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              {editingSection === 'extras' ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">
                            Tekstveld 1
                          </th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">
                            Tekstveld 2
                          </th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">
                            Tekstveld 3
                          </th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">
                            Prijs per persoon
                          </th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editFormData.extras_config &&
                        Array.isArray(editFormData.extras_config) &&
                        editFormData.extras_config.length > 0 ? (
                          editFormData.extras_config.map((extra: any, index: number) => (
                            <tr key={extra.id || index} className="border-b border-gray-100">
                              <td className="px-4 py-2">
                                <InputField
                                  type="number"
                                  value={extra.order !== undefined ? extra.order : index + 1}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.extras_config || [])];
                                    updated[index] = {
                                      ...updated[index],
                                      order: parseInt(value) || index + 1,
                                    };
                                    handleInputChange('extras_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={extra.name || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.extras_config || [])];
                                    updated[index] = { ...updated[index], name: value };
                                    handleInputChange('extras_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <div className="space-y-2">
                                  {extra.image_url ? (
                                    <div className="mb-2">
                                      <img
                                        src={extra.image_url}
                                        alt={`Foto voor ${extra.name || 'extra'}`}
                                        className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                      />
                                    </div>
                                  ) : null}
                                  <div className="relative">
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                                      onChange={(e) => handleExtraImageUpload(e, index)}
                                      disabled={uploadingExtraImages[extra.id || index] || false}
                                      className="hidden"
                                      id={`extra-image-upload-${extra.id || index}`}
                                    />
                                    <label
                                      htmlFor={`extra-image-upload-${extra.id || index}`}
                                      className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${
                                        uploadingExtraImages[extra.id || index]
                                          ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                                          : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500'
                                      }`}
                                    >
                                      {uploadingExtraImages[extra.id || index] ? (
                                        <>
                                          <svg
                                            className="mr-1 -ml-1 h-3 w-3 animate-spin text-gray-800"
                                            xmlns="http://www.w3.org/2000/svg"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                          >
                                            <circle
                                              className="opacity-25"
                                              cx="12"
                                              cy="12"
                                              r="10"
                                              stroke="currentColor"
                                              strokeWidth="4"
                                            ></circle>
                                            <path
                                              className="opacity-75"
                                              fill="currentColor"
                                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                            ></path>
                                          </svg>
                                          Uploaden...
                                        </>
                                      ) : (
                                        <>
                                          <svg
                                            className="mr-1 h-3 w-3"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                          >
                                            <path
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                              strokeWidth={2}
                                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                            />
                                          </svg>
                                          {extra.image_url ? 'Vervangen' : 'Uploaden'}
                                        </>
                                      )}
                                    </label>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={extra.text_field_1 || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.extras_config || [])];
                                    updated[index] = { ...updated[index], text_field_1: value };
                                    handleInputChange('extras_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={extra.text_field_2 || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.extras_config || [])];
                                    updated[index] = { ...updated[index], text_field_2: value };
                                    handleInputChange('extras_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={extra.text_field_3 || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.extras_config || [])];
                                    updated[index] = { ...updated[index], text_field_3: value };
                                    handleInputChange('extras_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="number"
                                  value={extra.price_per_person || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.extras_config || [])];
                                    updated[index] = {
                                      ...updated[index],
                                      price_per_person: parseFloat(value) || 0,
                                    };
                                    handleInputChange('extras_config', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <button
                                  onClick={() => {
                                    const updated = [...(editFormData.extras_config || [])];
                                    updated.splice(index, 1);
                                    handleInputChange('extras_config', updated);
                                  }}
                                  className="text-red-500 transition-colors hover:text-red-700"
                                  title="Verwijderen"
                                >
                                  <svg
                                    className="h-5 w-5"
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
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={8} className="px-4 py-4 text-center text-gray-500">
                              Geen extra's geconfigureerd
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <button
                    onClick={() => {
                      const currentConfig = editFormData.extras_config || [];
                      const newExtra = {
                        id: `extra_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        name: '',
                        text_field_1: '',
                        text_field_2: '',
                        text_field_3: '',
                        price_per_person: 0,
                        order: currentConfig.length,
                        image_url: null,
                      };
                      handleInputChange('extras_config', [...currentConfig, newExtra]);
                    }}
                    className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                    <span>+ Extra toevoegen</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 1</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 2</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 3</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">
                          Prijs per persoon
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {settings?.extras_config && Array.isArray(settings.extras_config) ? (
                        settings.extras_config.map((extra: any, index: number) => (
                          <tr key={index} className="border-b border-gray-100">
                            <td className="px-4 py-2 text-gray-600">{extra.order || index + 1}</td>
                            <td className="px-4 py-2 text-gray-600">{extra.name || '-'}</td>
                            <td className="px-4 py-2">
                              {extra.image_url ? (
                                <img
                                  src={extra.image_url}
                                  alt={`Foto voor ${extra.name || 'extra'}`}
                                  className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                />
                              ) : (
                                <span className="text-sm text-gray-400">Geen foto</span>
                              )}
                            </td>
                            <td className="px-4 py-2 text-gray-600">{extra.text_field_1 || '-'}</td>
                            <td className="px-4 py-2 text-gray-600">{extra.text_field_2 || '-'}</td>
                            <td className="px-4 py-2 text-gray-600">{extra.text_field_3 || '-'}</td>
                            <td className="px-4 py-2 text-gray-600">
                              €{extra.price_per_person || '0'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="px-4 py-4 text-center text-gray-500">
                            Geen extra's geconfigureerd
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Aanbetaling Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Aanbetaling" />
                  {editingSection !== 'aanbetaling' && (
                    <button
                      onClick={() => handleEditSection('aanbetaling')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'aanbetaling' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex items-center space-x-4">
                  <p className="font-bold text-gray-800">Actief</p>
                  {editingSection === 'aanbetaling' ? (
                    <label className="relative inline-flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        checked={editFormData.deposit_enabled_default || false}
                        onChange={(e) =>
                          handleToggleChange('deposit_enabled_default', e.target.checked)
                        }
                        className="peer sr-only"
                      />
                      <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                    </label>
                  ) : (
                    <div className="flex items-center">
                      <div
                        className={`h-6 w-11 rounded-full ${settings?.deposit_enabled_default ? 'bg-yellow-400' : 'bg-gray-200'}`}
                      >
                        <div
                          className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${settings?.deposit_enabled_default ? 'translate-x-5' : ''}`}
                        ></div>
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Percentage</p>
                  {editingSection === 'aanbetaling' ? (
                    <InputField
                      type="number"
                      value={editFormData.deposit_percentage_default || ''}
                      onChange={(value) =>
                        handleInputChange(
                          'deposit_percentage_default',
                          value ? parseInt(value) : null,
                        )
                      }
                      placeholder="25"
                      min={0}
                      max={100}
                    />
                  ) : (
                    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                      {settings?.deposit_percentage_default || '-'}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Betaalmethoden Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Betaalmethoden" />
                  {editingSection !== 'betaalmethoden' && (
                    <button
                      onClick={() => handleEditSection('betaalmethoden')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'betaalmethoden' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {['IDEAL', 'Bancontact', 'Credit-/Debetkaarten (EER)', 'Contante betaling'].map(
                  (method) => (
                    <div key={method} className="flex items-center justify-between">
                      <p className="font-bold text-gray-800">{method}</p>
                      {editingSection === 'betaalmethoden' ? (
                        <label className="relative inline-flex cursor-pointer items-center">
                          <input
                            type="checkbox"
                            checked={
                              editFormData.payment_providers_default?.[
                                method.toLowerCase().replace(/[^a-z0-9]/g, '_')
                              ] || false
                            }
                            onChange={(e) => {
                              const updated = {
                                ...(editFormData.payment_providers_default || {}),
                                [method.toLowerCase().replace(/[^a-z0-9]/g, '_')]: e.target.checked,
                              };
                              handleInputChange('payment_providers_default', updated);
                            }}
                            className="peer sr-only"
                          />
                          <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                        </label>
                      ) : (
                        <div className="flex items-center">
                          <div
                            className={`h-6 w-11 rounded-full ${settings?.payment_providers_default?.[method.toLowerCase().replace(/[^a-z0-9]/g, '_')] ? 'bg-yellow-400' : 'bg-gray-200'}`}
                          >
                            <div
                              className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${settings?.payment_providers_default?.[method.toLowerCase().replace(/[^a-z0-9]/g, '_')] ? 'translate-x-5' : ''}`}
                            ></div>
                          </div>
                        </div>
                      )}
                    </div>
                  ),
                )}
              </div>
            </div>

            {/* Reisinformatie Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Reisinformatie" />
                  {editingSection !== 'reisinformatie' && (
                    <button
                      onClick={() => handleEditSection('reisinformatie')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'reisinformatie' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              {editingSection === 'reisinformatie' ? (
                <RichTextEditor
                  ref={reisinformatieEditorRef}
                  content={editFormData.longinfo_default || ''}
                  onChange={(html) => handleInputChange('longinfo_default', html)}
                >
                  <div className="mb-2">
                    <label className="mb-2 block text-sm font-medium text-gray-700">
                      Variabelen invoegen:
                    </label>
                    <TemplateVariableToolbar onInsert={handleInsertTemplateVariable} />
                    <p className="mt-2 text-xs text-gray-500">
                      Klik op een variabele om deze in te voegen op de cursor positie in de editor
                      hierboven.
                    </p>
                  </div>
                </RichTextEditor>
              ) : (
                <div
                  className="border-b border-dashed border-yellow-400 pb-1 text-gray-600"
                  dangerouslySetInnerHTML={{ __html: settings?.longinfo_default || '-' }}
                />
              )}
            </div>

            {/* Veelgestelde vragen Section */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Veelgestelde vragen" />
                  {editingSection !== 'faq' && (
                    <button
                      onClick={() => handleEditSection('faq')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <img
                        src="/icons/Edit_icon.png"
                        alt="Bewerken"
                        className="h-[30px] w-[25px]"
                      />
                    </button>
                  )}
                </div>
                {editingSection === 'faq' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              {editingSection === 'faq' ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Vraag</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Antwoord</th>
                          <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editFormData.faq_default &&
                        Array.isArray(editFormData.faq_default) &&
                        editFormData.faq_default.length > 0 ? (
                          editFormData.faq_default.map((faq: any, index: number) => (
                            <tr key={faq.id || index} className="border-b border-gray-100">
                              <td className="px-4 py-2">
                                <InputField
                                  type="number"
                                  value={faq.order !== undefined ? faq.order : index + 1}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.faq_default || [])];
                                    updated[index] = {
                                      ...updated[index],
                                      order: parseInt(value) || index + 1,
                                    };
                                    handleInputChange('faq_default', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={faq.question || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.faq_default || [])];
                                    updated[index] = { ...updated[index], question: value };
                                    handleInputChange('faq_default', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <InputField
                                  type="text"
                                  value={faq.answer || ''}
                                  onChange={(value) => {
                                    const updated = [...(editFormData.faq_default || [])];
                                    updated[index] = { ...updated[index], answer: value };
                                    handleInputChange('faq_default', updated);
                                  }}
                                />
                              </td>
                              <td className="px-4 py-2">
                                <button
                                  onClick={() => {
                                    const updated = [...(editFormData.faq_default || [])];
                                    updated.splice(index, 1);
                                    handleInputChange('faq_default', updated);
                                  }}
                                  className="text-red-500 transition-colors hover:text-red-700"
                                  title="Verwijderen"
                                >
                                  <svg
                                    className="h-5 w-5"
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
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                              Geen FAQ's geconfigureerd
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <button
                    onClick={() => {
                      const currentConfig = editFormData.faq_default || [];
                      const newFaq = {
                        id: `faq_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        order:
                          currentConfig.length > 0
                            ? Math.max(...currentConfig.map((f: any) => f.order || 0)) + 1
                            : currentConfig.length + 1,
                        question: '',
                        answer: '',
                      };
                      handleInputChange('faq_default', [...currentConfig, newFaq]);
                    }}
                    className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                    <span>+ Vraag toevoegen</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Vraag</th>
                        <th className="px-4 py-2 text-left font-bold text-gray-800">Antwoord</th>
                      </tr>
                    </thead>
                    <tbody>
                      {settings?.faq_default && Array.isArray(settings.faq_default) ? (
                        settings.faq_default.map((faq: any, index: number) => (
                          <tr key={index} className="border-b border-gray-100">
                            <td className="px-4 py-2 text-gray-600">{faq.order || index + 1}</td>
                            <td className="px-4 py-2 text-gray-600">{faq.question || '-'}</td>
                            <td className="px-4 py-2 text-gray-600">{faq.answer || '-'}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={3} className="px-4 py-4 text-center text-gray-500">
                            Geen FAQ's geconfigureerd
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
