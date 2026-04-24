'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { pilgrimService, userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { Pilgrim } from '@/lib/types';

export default function NieuwePelgrimPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    // Personal information
    voornaam: '',
    achternaam: '',
    geboortedatum: '',
    nationaliteit: '',
    geslacht: '',
    voorkeurstaal: '',
    profielfoto_url: '',

    // Contact information
    email: '',
    mobiel: '',
    adres: '',
    postcode: '',
    woonplaats: '',

    // Emergency contact
    noodcontact_relatie: '',
    noodcontact_naam: '',
    noodcontact_mobiel: '',

    // Travel documents
    paspoortnummer: '',
    paspoort_vervaldatum: '',
    visum_status: '',
    visum_vervaldatum: '',

    // Medical and special needs
    medische_aandoeningen: '',
    rolstoel: false,

    // Customer interaction
    voorkeursmethode_contact: '',

    // Account and app usage
    status: 'actief' as 'actief' | 'inactief',
    verificatiestatus_documenten: 'Incompleet' as 'Compleet' | 'Incompleet',
    appversie: '1.0.1',
  });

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
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(file.type)) {
        setError('Alleen JPEG, PNG en WebP bestanden zijn toegestaan');
        return;
      }

      // Validate file size (max 5MB)
      const maxSize = 5 * 1024 * 1024; // 5MB
      if (file.size > maxSize) {
        setError('Bestand is te groot. Maximum grootte is 5MB');
        return;
      }

      setProfilePhoto(file);

      // Create preview
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfilePhotoPreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user?.organisatie_id) {
      setError('Geen organisatie gevonden');
      return;
    }

    if (!profilePhoto) {
      setError('Profielfoto is verplicht.');
      return;
    }

    setSaving(true);

    let userId: string | undefined = undefined;
    let authUserWasNewlyCreated = false;

    try {
      // Use standard temporary password (same as guides and organisators)
      const temporaryPassword = 'TempPassword123!';

      // First, create auth user via API
      const response = await fetch('/api/auth/create-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: formData.email,
          password: temporaryPassword,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create auth user');
      }

      const { userId: responseUserId, wasAlreadyCreated } = await response.json();
      userId = responseUserId;
      authUserWasNewlyCreated = !wasAlreadyCreated; // Track if auth user was newly created

      const pilgrimData: Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'> = {
        organisatie_id: user.organisatie_id,
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        geboortedatum: formData.geboortedatum,
        nationaliteit: formData.nationaliteit,
        geslacht: formData.geslacht as 'man' | 'vrouw',
        voorkeurstaal: formData.voorkeurstaal,
        profielfoto_url: formData.profielfoto_url || undefined,
        email: formData.email,
        mobiel: formData.mobiel,
        adres: formData.adres,
        postcode: formData.postcode,
        woonplaats: formData.woonplaats,
        noodcontact_relatie: formData.noodcontact_relatie,
        noodcontact_naam: formData.noodcontact_naam,
        noodcontact_mobiel: formData.noodcontact_mobiel,
        paspoortnummer: formData.paspoortnummer,
        paspoort_vervaldatum: formData.paspoort_vervaldatum,
        visum_status: formData.visum_status as
          | 'Geldig'
          | 'Verlopen'
          | 'Aangevraagd'
          | 'Nog aanvragen',
        visum_vervaldatum: formData.visum_vervaldatum || undefined,
        medische_aandoeningen: formData.medische_aandoeningen || undefined,
        rolstoel: formData.rolstoel,
        registratiedatum: new Date().toISOString().split('T')[0],
        voorkeursmethode_contact: formData.voorkeursmethode_contact || undefined,
        verificatiestatus_documenten: formData.verificatiestatus_documenten,
        appversie: formData.appversie,
      };

      if (!userId) {
        throw new Error('Failed to get user ID from auth creation');
      }
      const pilgrimResult = await pilgrimService.createWithUser(
        pilgrimData,
        temporaryPassword,
        userId,
        user.id,
        formData.status,
      );
      const newPilgrim = pilgrimResult.pilgrim;

      // Upload profile photo
      if (profilePhoto) {
        const photoFormData = new FormData();
        photoFormData.append('file', profilePhoto);
        photoFormData.append('pilgrimId', newPilgrim.id);

        const uploadResponse = await fetch('/api/upload/pilgrim-photo', {
          method: 'POST',
          body: photoFormData,
        });

        if (!uploadResponse.ok) {
          const errorData = await uploadResponse.json();
          console.error('Upload failed:', errorData);
          throw new Error(errorData.error || 'Fout bij het uploaden van de profielfoto');
        }

        const uploadData = await uploadResponse.json();
        console.log('Photo uploaded successfully:', uploadData.url);
      }

      router.push('/dashboard/organisator/pelgrims');
    } catch (error: any) {
      console.error('Error creating pilgrim:', error);

      // Rollback: If auth user was newly created and pilgrim creation failed, delete the auth user
      // Note: createWithUser already handles rollback of public.users, but the auth user
      // is created before createWithUser is called, so we need to handle it here
      if (authUserWasNewlyCreated && userId) {
        console.log(
          'Rolling back: Deleting newly created auth user due to pilgrim creation failure',
        );
        try {
          const deleteResponse = await fetch('/api/auth/delete-user', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ userId }),
          });

          if (!deleteResponse.ok) {
            console.error('Failed to delete auth user during rollback');
          } else {
            console.log('Successfully deleted auth user during rollback');
          }
        } catch (rollbackError) {
          console.error('Error during auth user rollback cleanup:', rollbackError);
          // Log but don't throw - we want the original error to be shown to the user
        }
      }

      setError(error.message || 'Er is een fout opgetreden bij het aanmaken van de pelgrim');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="pelgrims" />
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
      <OrganisatorHeader currentPage="pelgrims" />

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
                    <img
                      src={profilePhotoPreview}
                      alt="Profielfoto preview"
                      className="h-20 w-20 rounded-full border-2 border-gray-300 object-cover"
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
                <div>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.rolstoel}
                      onChange={(e) => handleInputChange('rolstoel', e.target.checked)}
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
