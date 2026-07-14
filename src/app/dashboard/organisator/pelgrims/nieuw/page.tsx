'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import { pilgrimService, userService } from '@/lib/database';
import {
  clearPilgrimPhotoUpload,
  markPilgrimPhotoFailed,
  markPilgrimPhotoUploading,
} from '@/lib/services/upload/pilgrim-upload-tracker';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { Pilgrim, User } from '@/lib/types';

interface PilgrimFormData {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  nationality: string;
  gender: string;
  preferred_language: string;
  profile_photo_url: string;
  email: string;
  mobile: string;
  country_code: string;
  address: string;
  postal_code: string;
  city: string;
  emergency_contact_relationship: string;
  emergency_contact_name: string;
  emergency_contact_mobile: string;
  passport_number: string;
  passport_expiry_date: string;
  visa_status: string;
  visa_expiry_date: string;
  medical_conditions: string;
  wheelchair: boolean;
  preferred_contact_method: string;
  status: 'active' | 'inactive';
  document_verification_status: 'Complete' | 'Incomplete';
  app_version: string;
}

function generateTemporaryPassword(): string {
  return `${crypto.randomUUID().replace(/-/g, '')}A1!`;
}

const INITIAL_FORM_DATA: PilgrimFormData = {
  first_name: '',
  last_name: '',
  date_of_birth: '',
  nationality: '',
  gender: '',
  preferred_language: '',
  profile_photo_url: '',
  email: '',
  mobile: '',
  country_code: DEFAULT_COUNTRY_CODE,
  address: '',
  postal_code: '',
  city: '',
  emergency_contact_relationship: '',
  emergency_contact_name: '',
  emergency_contact_mobile: '',
  passport_number: '',
  passport_expiry_date: '',
  visa_status: '',
  visa_expiry_date: '',
  medical_conditions: '',
  wheelchair: false,
  preferred_contact_method: '',
  status: 'inactive',
  document_verification_status: 'Incomplete',
  app_version: '1.0.1',
};

async function createAuthUser(
  email: string,
  password: string,
): Promise<{ userId: string; wasAlreadyCreated: boolean }> {
  const response = await fetch('/api/auth/create-user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error || 'Failed to create auth user');
  }

  return response.json() as Promise<{ userId: string; wasAlreadyCreated: boolean }>;
}

async function uploadProfilePhoto(pilgrimId: string, photo: File): Promise<void> {
  const photoFormData = new FormData();
  photoFormData.append('file', photo);
  photoFormData.append('pilgrimId', pilgrimId);
  photoFormData.append('skipCleanup', 'true');

  const uploadResponse = await fetch('/api/upload/pilgrim-photo', {
    method: 'POST',
    body: photoFormData,
  });

  if (!uploadResponse.ok) {
    const errorData = (await uploadResponse.json()) as { error?: string };
    throw new Error(errorData.error || 'Fout bij het uploaden van de profielfoto');
  }
}

async function rollbackAuthUser(userId: string): Promise<void> {
  try {
    const deleteResponse = await fetch('/api/auth/delete-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });

    if (!deleteResponse.ok) {
      console.error('Failed to delete auth user during rollback');
    }
  } catch (rollbackErr: unknown) {
    console.error('Error during auth user rollback cleanup:', rollbackErr);
  }
}

async function createPilgrimWithAuth(
  formData: PilgrimFormData,
  creatorUserId: string,
  organizationId: string,
): Promise<{ pilgrimId: string; authUserId: string; authUserWasNewlyCreated: boolean }> {
  const temporaryPassword = generateTemporaryPassword();
  const { userId, wasAlreadyCreated } = await createAuthUser(formData.email, temporaryPassword);
  if (!userId) {
    throw new Error('Failed to get user ID from auth creation');
  }
  const pilgrimData = buildPilgrimData(formData, organizationId);
  const result = await pilgrimService.createWithUser(
    pilgrimData,
    temporaryPassword,
    userId,
    creatorUserId,
    formData.status,
  );
  return {
    pilgrimId: result.pilgrim.id,
    authUserId: userId,
    authUserWasNewlyCreated: !wasAlreadyCreated,
  };
}

function buildPilgrimData(
  formData: PilgrimFormData,
  organizationId: string,
): Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'> {
  return {
    organization_id: organizationId,
    first_name: formData.first_name,
    last_name: formData.last_name,
    date_of_birth: formData.date_of_birth,
    nationality: formData.nationality,
    gender: formData.gender as 'male' | 'female',
    preferred_language: formData.preferred_language,
    profile_photo_url: formData.profile_photo_url || undefined,
    email: formData.email,
    mobile: formData.mobile,
    country_code: formData.country_code || DEFAULT_COUNTRY_CODE,
    address: formData.address,
    postal_code: formData.postal_code,
    city: formData.city,
    emergency_contact_relationship: formData.emergency_contact_relationship,
    emergency_contact_name: formData.emergency_contact_name,
    emergency_contact_mobile: formData.emergency_contact_mobile,
    passport_number: formData.passport_number,
    passport_expiry_date: formData.passport_expiry_date,
    visa_status: formData.visa_status as 'Valid' | 'Expired' | 'Requested' | 'To request',
    visa_expiry_date: formData.visa_expiry_date || undefined,
    medical_conditions: formData.medical_conditions || undefined,
    wheelchair: formData.wheelchair,
    registration_date: new Date().toISOString().split('T')[0],
    preferred_contact_method: formData.preferred_contact_method || undefined,
    document_verification_status: formData.document_verification_status,
    app_version: formData.app_version,
  };
}

export default function NieuwePelgrimPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);

  const [formData, setFormData] = useState<PilgrimFormData>(INITIAL_FORM_DATA);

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

        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData as User);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };

    getUser();
  }, [router]);

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleProfilePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setError('Alleen JPEG, PNG en WebP bestanden zijn toegestaan');
      return;
    }

    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setError('Bestand is te groot. Maximum grootte is 5MB');
      return;
    }

    setProfilePhoto(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      setProfilePhotoPreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user?.organization_id) {
      setError('Geen organisatie gevonden');
      return;
    }

    if (!profilePhoto) {
      setError('Profielfoto is verplicht.');
      return;
    }

    setSaving(true);

    let authUserId: string | undefined = undefined;
    let authUserWasNewlyCreated = false;

    try {
      const created = await createPilgrimWithAuth(formData, user.id, user.organization_id);
      authUserId = created.authUserId;
      authUserWasNewlyCreated = created.authUserWasNewlyCreated;

      markPilgrimPhotoUploading(created.pilgrimId);
      uploadProfilePhoto(created.pilgrimId, profilePhoto)
        .then(() => clearPilgrimPhotoUpload(created.pilgrimId))
        .catch((uploadErr: unknown) => {
          console.error('Background photo upload failed:', uploadErr);
          markPilgrimPhotoFailed(created.pilgrimId);
        });

      router.push(`/dashboard/organisator/pelgrims/${created.pilgrimId}`);
    } catch (err: unknown) {
      console.error('Error creating pilgrim:', err);

      if (authUserWasNewlyCreated && authUserId) {
        await rollbackAuthUser(authUserId);
      }

      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het aanmaken van de pelgrim',
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="pelgrims" />
        <PageContainer>
          <div className="flex h-64 items-center justify-center">
            <div className="text-lg text-gray-600">Laden...</div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="pelgrims" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle
            title="Nieuwe pelgrim"
            subtitle="Voeg een nieuwe pelgrim toe aan jouw organisatie"
          />
        </div>

        {/* Form Card */}
        <div className="rounded-lg bg-white p-8 shadow">
          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Profile Photo */}
            <div>
              <SectionTitle title="Profielfoto *" />
              <div className="flex items-center space-x-4">
                <div className="flex-shrink-0">
                  {profilePhotoPreview ? (
                    <Image
                      src={profilePhotoPreview}
                      alt="Profielfoto preview"
                      width={80}
                      height={80}
                      className="rounded-full border-2 border-gray-300 object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-gray-300 bg-gray-200">
                      <svg
                        className="h-8 w-8 text-gray-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleProfilePhotoChange}
                    className="block w-full text-sm text-gray-500 file:mr-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500"
                  />
                  <p className="mt-1 text-xs text-gray-500">JPEG, PNG of WebP. Maximaal 5MB.</p>
                </div>
              </div>
            </div>

            {/* Personal Information */}
            <div>
              <SectionTitle title="Persoonsgegevens" />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Voornaam *</label>
                  <input
                    type="text"
                    required
                    value={formData.first_name}
                    onChange={(e) => handleInputChange('first_name', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Achternaam *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.last_name}
                    onChange={(e) => handleInputChange('last_name', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Geboortedatum *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.date_of_birth}
                    onChange={(e) => handleInputChange('date_of_birth', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Nationaliteit *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.nationality}
                    onChange={(e) => handleInputChange('nationality', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Geslacht *</label>
                  <select
                    required
                    value={formData.gender}
                    onChange={(e) => handleInputChange('gender', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer geslacht</option>
                    <option value="male">Man</option>
                    <option value="female">Vrouw</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Voorkeurstaal *
                  </label>
                  <select
                    required
                    value={formData.preferred_language}
                    onChange={(e) => handleInputChange('preferred_language', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer voorkeurstaal</option>
                    <option value="Nederlands">Nederlands</option>
                    <option value="Arabisch (darija)">Arabisch (darija)</option>
                    <option value="Arabisch(فصحى)">Arabisch(فصحى)</option>
                    <option value="Engels">Engels</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleInputChange('status', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="active">Actief</option>
                    <option value="inactive">Inactief</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Contact Information */}
            <div>
              <SectionTitle title="Contactgegevens" />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    E-mailadres *
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Mobiel *</label>
                  <MobileWithCountryField
                    countryCode={formData.country_code}
                    phone={formData.mobile}
                    onCountryChange={(val) => handleInputChange('country_code', val)}
                    onPhoneChange={(val) => handleInputChange('mobile', val)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Adres *</label>
                  <input
                    type="text"
                    required
                    value={formData.address}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Postcode *</label>
                  <input
                    type="text"
                    required
                    value={formData.postal_code}
                    onChange={(e) => handleInputChange('postal_code', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Stad *</label>
                  <input
                    type="text"
                    required
                    value={formData.city}
                    onChange={(e) => handleInputChange('city', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
            </div>

            {/* Emergency Contact */}
            <div>
              <SectionTitle title="Noodcontact" />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Relatie *</label>
                  <select
                    required
                    value={formData.emergency_contact_relationship}
                    onChange={(e) =>
                      handleInputChange('emergency_contact_relationship', e.target.value)
                    }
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
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Volledige naam *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.emergency_contact_name}
                    onChange={(e) => handleInputChange('emergency_contact_name', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Mobiel *</label>
                  <input
                    type="tel"
                    required
                    value={formData.emergency_contact_mobile}
                    onChange={(e) => handleInputChange('emergency_contact_mobile', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
            </div>

            {/* Travel Documents */}
            <div>
              <SectionTitle title="Reis- en documentinformatie" />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Paspoortnummer *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.passport_number}
                    onChange={(e) => handleInputChange('passport_number', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Vervaldatum paspoort *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.passport_expiry_date}
                    onChange={(e) => handleInputChange('passport_expiry_date', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Visum status *
                  </label>
                  <select
                    required
                    value={formData.visa_status}
                    onChange={(e) => handleInputChange('visa_status', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer status</option>
                    <option value="Valid">Geldig</option>
                    <option value="Expired">Verlopen</option>
                    <option value="Requested">Aangevraagd</option>
                    <option value="To request">Nog aanvragen</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Vervaldatum visum
                  </label>
                  <input
                    type="date"
                    value={formData.visa_expiry_date}
                    onChange={(e) => handleInputChange('visa_expiry_date', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
            </div>

            {/* Medical and Special Needs */}
            <div>
              <SectionTitle title="Medische en bijzondere behoeften" />
              <div className="grid grid-cols-1 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Medische aandoeningen
                  </label>
                  <textarea
                    value={formData.medical_conditions}
                    onChange={(e) => handleInputChange('medical_conditions', e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.wheelchair}
                      onChange={(e) => handleInputChange('wheelchair', e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-yellow-400 focus:ring-yellow-400"
                    />
                    <span className="ml-2 text-sm font-medium text-gray-700">Rolstoelgebruik</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Form Actions */}
            <div className="flex justify-end space-x-4 border-t border-gray-200 pt-6">
              <button
                type="button"
                onClick={() => router.push('/dashboard/organisator/pelgrims')}
                className="rounded-lg border border-gray-300 bg-white px-6 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50"
              >
                Annuleren
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
              >
                {saving ? 'Aanmaken...' : 'Aanmaken'}
              </button>
            </div>
          </form>
        </div>
      </PageContainer>
    </div>
  );
}
