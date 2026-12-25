'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { isUnauthorizedFailure, UnauthorizedError } from '@/lib/auth/session-guard';
import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import { GENDER_OPTIONS, RELATIONSHIP_OPTIONS } from '@/lib/i18n/option-labels';
import { translatePilgrimMessage } from '@/lib/i18n/pilgrim-messages';
import { queryKeys } from '@/lib/query-keys';
import { describeAccountCreationRefusal } from '@/lib/services/auth/account-creation-message';
import {
  clearPilgrimPhotoUpload,
  markPilgrimPhotoFailed,
  markPilgrimPhotoUploading,
} from '@/lib/services/upload/pilgrim-upload-tracker';
import { spokenLanguageLabel } from '@/lib/spoken-languages';
import { readUploadErrorMessage } from '@/lib/utils/backend-error-message';
import { normalizeEmailAddress } from '@/lib/utils/normalize-email-address';
import { firstContactError, normalizePilgrimContactFields } from '@/lib/utils/pilgrim-contact';
import { validatePilgrimIdentity } from '@/lib/validations/pilgrim-form';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useOptionLabel } from '@/hooks/useOptionLabel';
import { useOrganizationSpokenLanguages } from '@/hooks/useOrganizationSpokenLanguages';
import { useSessionGuard } from '@/hooks/useSessionGuard';
import { useSpokenLanguageNames } from '@/hooks/useSpokenLanguageNames';

import type { Pilgrim } from '@/lib/types';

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
  medical_conditions: string;
  wheelchair: boolean;
  preferred_contact_method: string;
  status: 'active' | 'inactive';
  document_verification_status: 'Complete' | 'Incomplete';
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
  medical_conditions: '',
  wheelchair: false,
  preferred_contact_method: '',
  status: 'inactive',
  document_verification_status: 'Incomplete',
};

// Card #587: one server call creates the login, the users row and the
// pilgrims row (and undoes a login it created when a row fails). The answer
// is the same whether or not the address already had a login.
async function requestAddPilgrim(input: {
  formData: PilgrimFormData;
  organizationId: string;
  createFailedMessage: string;
}): Promise<string> {
  const response = await fetch('/api/pilgrims', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      organization_id: input.organizationId,
      status: input.formData.status,
      pilgrim: buildPilgrimData(input.formData),
    }),
  });
  if (response.status === 401) {
    throw new UnauthorizedError();
  }
  const body = (await response.json().catch(() => ({}))) as {
    pilgrim_id?: string;
    code?: string;
    error?: string;
  };
  if (!response.ok || !body.pilgrim_id) {
    throw new Error(
      describeAccountCreationRefusal({ status: response.status, body }, input.createFailedMessage),
    );
  }
  return body.pilgrim_id;
}

async function uploadProfilePhoto(
  pilgrimId: string,
  photo: File,
  failedMessage: string,
): Promise<void> {
  const photoFormData = new FormData();
  photoFormData.append('file', photo);
  photoFormData.append('pilgrimId', pilgrimId);
  photoFormData.append('skipCleanup', 'true');

  const uploadResponse = await fetch('/api/upload/pilgrim-photo', {
    method: 'POST',
    body: photoFormData,
  });

  if (!uploadResponse.ok) {
    throw new Error(await readUploadErrorMessage(uploadResponse, failedMessage));
  }
}

function describeCreateFailure(err: unknown, createFailedMessage: string): string {
  return err instanceof Error ? err.message : createFailedMessage;
}

function buildPilgrimData(
  formData: PilgrimFormData,
): Omit<Pilgrim, 'id' | 'organization_id' | 'created_at' | 'updated_at'> {
  return {
    first_name: formData.first_name,
    last_name: formData.last_name,
    date_of_birth: formData.date_of_birth,
    nationality: formData.nationality,
    gender: formData.gender as 'male' | 'female',
    // Card #735: the dropdown holds a spoken-language code. The backend writes its Dutch
    // name into preferred_language from the first spoken language.
    preferred_language: formData.preferred_language,
    spoken_languages: formData.preferred_language ? [formData.preferred_language] : [],
    profile_photo_url: formData.profile_photo_url || undefined,
    email: normalizeEmailAddress(formData.email),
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
    medical_conditions: formData.medical_conditions || undefined,
    wheelchair: formData.wheelchair,
    registration_date: new Date().toISOString().split('T')[0],
    preferred_contact_method: formData.preferred_contact_method || undefined,
    document_verification_status: formData.document_verification_status,
  };
}

export default function NieuwePelgrimPage() {
  const translate = useTranslations('pilgrims.new');
  const translateMessage = useTranslations('pilgrims.messages');
  const translateCommon = useTranslations('common');
  const optionLabel = useOptionLabel();
  const spokenLanguageName = useSpokenLanguageNames();
  const showMessage = (message: string) => translatePilgrimMessage(message, translateMessage);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user, isPending: loading } = useCurrentUser();
  const offeredLanguages = useOrganizationSpokenLanguages(user?.organization_id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);

  const [formData, setFormData] = useState<PilgrimFormData>(INITIAL_FORM_DATA);

  useDashboardGuard();
  const sessionGuard = useSessionGuard({
    values: formData,
    restore: setFormData,
    isDirty: formData !== INITIAL_FORM_DATA,
  });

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
      setError(translate('errors.photoType'));
      return;
    }

    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setError(translate('errors.photoSize'));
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
      setError(translate('errors.noOrganization'));
      return;
    }

    const validationMessage = validatePilgrimIdentity(formData);
    if (validationMessage) {
      setError(showMessage(validationMessage));
      return;
    }

    if (!(await sessionGuard.ensureSession())) {
      return;
    }
    const { fields: contactFields, errors: contactErrors } = normalizePilgrimContactFields({
      mobile: formData.mobile,
      country_code: formData.country_code,
      postal_code: formData.postal_code,
      emergency_contact_mobile: formData.emergency_contact_mobile,
    });
    const contactError = firstContactError(contactErrors);
    if (contactError) {
      setError(showMessage(contactError));
      return;
    }
    const normalizedFormData = { ...formData, ...contactFields } as PilgrimFormData;

    setSaving(true);

    try {
      const pilgrimId = await requestAddPilgrim({
        formData: normalizedFormData,
        organizationId: user.organization_id,
        createFailedMessage: translate('errors.createFailed'),
      });

      if (profilePhoto) {
        markPilgrimPhotoUploading(pilgrimId);
        uploadProfilePhoto(pilgrimId, profilePhoto, translate('errors.photoUploadFailed'))
          .then(() => clearPilgrimPhotoUpload(pilgrimId))
          .catch((_uploadErr: unknown) => {
            markPilgrimPhotoFailed(pilgrimId);
          });
      }

      await queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root });
      router.push(`/dashboard/organisator/pelgrims/${pilgrimId}`);
    } catch (err: unknown) {
      if (isUnauthorizedFailure(err)) {
        sessionGuard.handleSessionExpired();
        return;
      }
      setError(showMessage(describeCreateFailure(err, translate('errors.createFailed'))));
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
            <div className="text-lg text-gray-600">{translate('loading')}</div>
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
          <PageTitle title={translate('title')} subtitle={translate('subtitle')} />
        </div>

        <OwnAppSignInNotice organizationId={user?.organization_id} />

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
              <SectionTitle title={translate('sections.profilePhoto')} />
              <div className="flex items-center gap-4">
                <div className="flex-shrink-0">
                  {profilePhotoPreview ? (
                    <Image
                      src={profilePhotoPreview}
                      alt={translate('photoPreviewAlt')}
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
                    className="block w-full text-sm text-gray-500 file:me-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500"
                  />
                  <p className="mt-1 text-xs text-gray-500">{translate('photoHint')}</p>
                </div>
              </div>
            </div>

            {/* Personal Information */}
            <div>
              <SectionTitle title={translate('sections.personal')} />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.firstName')}
                  </label>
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
                    {translate('fields.lastName')}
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
                    {translate('fields.dateOfBirth')}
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
                    {translate('fields.nationality')}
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
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.gender')}
                  </label>
                  <select
                    required
                    value={formData.gender}
                    onChange={(e) => handleInputChange('gender', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">{translate('placeholders.gender')}</option>
                    <option value="male">{optionLabel(GENDER_OPTIONS, 'male')}</option>
                    <option value="female">{optionLabel(GENDER_OPTIONS, 'female')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.preferredLanguage')}
                  </label>
                  <select
                    required
                    value={formData.preferred_language}
                    onChange={(e) => handleInputChange('preferred_language', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">{translate('placeholders.preferredLanguage')}</option>
                    {offeredLanguages.map((code) => (
                      <option key={code} value={code}>
                        {spokenLanguageLabel(code, spokenLanguageName)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.status')}
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleInputChange('status', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="active">{translate('status.active')}</option>
                    <option value="inactive">{translate('status.inactive')}</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Contact Information */}
            <div>
              <SectionTitle title={translate('sections.contact')} />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.email')}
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
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.mobile')}
                  </label>
                  <MobileWithCountryField
                    countryCode={formData.country_code}
                    phone={formData.mobile}
                    onCountryChange={(val) => handleInputChange('country_code', val)}
                    onPhoneChange={(val) => handleInputChange('mobile', val)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.address')}
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.address}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.postalCode')}
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.postal_code}
                    onChange={(e) => handleInputChange('postal_code', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.city')}
                  </label>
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
              <SectionTitle title={translate('sections.emergency')} />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.relationship')}
                  </label>
                  <select
                    required
                    value={formData.emergency_contact_relationship}
                    onChange={(e) =>
                      handleInputChange('emergency_contact_relationship', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">{translate('placeholders.relationship')}</option>
                    {Object.keys(RELATIONSHIP_OPTIONS.slugs).map((relationship) => (
                      <option key={relationship} value={relationship}>
                        {optionLabel(RELATIONSHIP_OPTIONS, relationship)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.emergencyName')}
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
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.mobile')}
                  </label>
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
              <SectionTitle title={translate('sections.documents')} />
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.passportNumber')}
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
                    {translate('fields.passportExpiry')}
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.passport_expiry_date}
                    onChange={(e) => handleInputChange('passport_expiry_date', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
            </div>

            {/* Medical and Special Needs */}
            <div>
              <SectionTitle title={translate('sections.medical')} />
              <div className="grid grid-cols-1 gap-6">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.medicalConditions')}
                  </label>
                  <textarea
                    value={formData.medical_conditions}
                    onChange={(e) => handleInputChange('medical_conditions', e.target.value)}
                    dir="auto"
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
                    <span className="ms-2 text-sm font-medium text-gray-700">
                      {translate('fields.wheelchair')}
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Form Actions */}
            <div className="flex justify-end gap-4 border-t border-gray-200 pt-6">
              <button
                type="button"
                onClick={() => router.push('/dashboard/organisator/pelgrims')}
                className="rounded-lg border border-gray-300 bg-white px-6 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50"
              >
                {translateCommon('actions.cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
              >
                {saving ? translate('submitting') : translate('submit')}
              </button>
            </div>
          </form>
        </div>
      </PageContainer>
    </div>
  );
}
