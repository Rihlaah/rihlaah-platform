'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { createGuide } from '@/lib/actions/guides';
import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { User } from '@/lib/types/user';

interface GuideFormData {
  voornaam: string;
  achternaam: string;
  geboortedatum: string;
  nationaliteit: string;
  geslacht: string;
  voorkeurstaal: string;
  profielfoto_url: string;
  email: string;
  mobiel: string;
  adres: string;
  postcode: string;
  woonplaats: string;
  noodcontact_relatie: string;
  noodcontact_naam: string;
  noodcontact_mobiel: string;
  paspoortnummer: string;
  paspoort_vervaldatum: string;
  visum_status: string;
  visum_vervaldatum: string;
  medische_aandoeningen: string;
  rolstoel: boolean;
  status: string;
}

const initialFormData: GuideFormData = {
  voornaam: '',
  achternaam: '',
  geboortedatum: '',
  nationaliteit: '',
  geslacht: '',
  voorkeurstaal: '',
  profielfoto_url: '',
  email: '',
  mobiel: '',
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
  status: 'actief',
};

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;

function validateProfilePhoto(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan';
  }
  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    return 'Bestand is te groot. Maximum grootte is 5MB';
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (readerEvent) => {
      resolve(readerEvent.target?.result as string);
    };
    reader.readAsDataURL(file);
  });
}

async function uploadProfilePhoto(guideId: string, photo: File): Promise<void> {
  const photoFormData = new FormData();
  photoFormData.append('file', photo);
  photoFormData.append('guideId', guideId);

  const uploadResponse = await fetch('/api/upload/profile-photo', {
    method: 'POST',
    body: photoFormData,
  });

  if (!uploadResponse.ok) {
    const errorData = (await uploadResponse.json()) as { error?: string };
    console.error('Guide created but profile photo upload failed:', errorData.error);
  }
}

export default function NieuweBegeleiderPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);

  const [formData, setFormData] = useState<GuideFormData>(initialFormData);

  const redirectToLogin = useCallback(() => router.push('/login'), [router]);

  useEffect(() => {
    const fetchAuthenticatedUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          redirectToLogin();
          return;
        }

        const userData = await userService.getById(authUser.id);
        if (!userData) {
          redirectToLogin();
          return;
        }

        setUser(userData as User);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        redirectToLogin();
      } finally {
        setLoading(false);
      }
    };

    fetchAuthenticatedUser();
  }, [redirectToLogin]);

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleProfilePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }

    const validationMessage = validateProfilePhoto(file);
    if (validationMessage) {
      setFormError(validationMessage);
      return;
    }

    setProfilePhoto(file);
    const previewUrl = await readFileAsDataUrl(file);
    setProfilePhotoPreview(previewUrl);
    setFormError(null);
  };

  const handleSubmitValidation = (): boolean => {
    if (!user?.organisatie_id) {
      setFormError('Geen organisatie gevonden');
      return false;
    }
    if (!profilePhoto) {
      setFormError('Profielfoto is verplicht.');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!handleSubmitValidation()) {
      return;
    }

    setSaving(true);
    try {
      await submitGuideForm();
      router.push('/dashboard/organisator/begeleiders');
    } catch (err: unknown) {
      console.error('Error creating guide:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het aanmaken van de begeleider';
      setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  const submitGuideForm = async () => {
    const result = await createGuide(
      user!.organisatie_id!,
      formData as unknown as Record<string, unknown>,
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    if (profilePhoto && result.guideId) {
      await uploadProfilePhoto(result.guideId, profilePhoto);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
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
      <OrganisatorHeader currentPage="begeleiders" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle
            title="Nieuwe begeleider"
            subtitle="Voeg een nieuwe begeleider toe aan jouw organisatie"
          />
        </div>

        {/* Form Card */}
        <div className="rounded-lg bg-white p-8 shadow">
          {formError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-red-800">{formError}</p>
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
                      className="h-20 w-20 rounded-full border-2 border-gray-300 object-cover"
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
                    value={formData.voornaam}
                    onChange={(e) => handleInputChange('voornaam', e.target.value)}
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
                    value={formData.achternaam}
                    onChange={(e) => handleInputChange('achternaam', e.target.value)}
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
                    value={formData.geboortedatum}
                    onChange={(e) => handleInputChange('geboortedatum', e.target.value)}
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
                    value={formData.nationaliteit}
                    onChange={(e) => handleInputChange('nationaliteit', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Geslacht *</label>
                  <select
                    required
                    value={formData.geslacht}
                    onChange={(e) => handleInputChange('geslacht', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer geslacht</option>
                    <option value="man">Man</option>
                    <option value="vrouw">Vrouw</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Voorkeurstaal *
                  </label>
                  <select
                    required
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
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleInputChange('status', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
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
                    E-mail adres *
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
                  <input
                    type="tel"
                    required
                    value={formData.mobiel}
                    onChange={(e) => handleInputChange('mobiel', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Adres *</label>
                  <input
                    type="text"
                    required
                    value={formData.adres}
                    onChange={(e) => handleInputChange('adres', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Postcode *</label>
                  <input
                    type="text"
                    required
                    value={formData.postcode}
                    onChange={(e) => handleInputChange('postcode', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Woonplaats *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.woonplaats}
                    onChange={(e) => handleInputChange('woonplaats', e.target.value)}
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
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Volledige naam *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.noodcontact_naam}
                    onChange={(e) => handleInputChange('noodcontact_naam', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Mobiel *</label>
                  <input
                    type="tel"
                    required
                    value={formData.noodcontact_mobiel}
                    onChange={(e) => handleInputChange('noodcontact_mobiel', e.target.value)}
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
                    value={formData.paspoortnummer}
                    onChange={(e) => handleInputChange('paspoortnummer', e.target.value)}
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
                    value={formData.paspoort_vervaldatum}
                    onChange={(e) => handleInputChange('paspoort_vervaldatum', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Visum status *
                  </label>
                  <select
                    required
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
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Vervaldatum visum
                  </label>
                  <input
                    type="date"
                    value={formData.visum_vervaldatum}
                    onChange={(e) => handleInputChange('visum_vervaldatum', e.target.value)}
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
                    value={formData.medische_aandoeningen}
                    onChange={(e) => handleInputChange('medische_aandoeningen', e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
            </div>

            {/* Form Actions */}
            <div className="flex justify-end space-x-4 border-t border-gray-200 pt-6">
              <button
                type="button"
                onClick={() => router.push('/dashboard/organisator/begeleiders')}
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
