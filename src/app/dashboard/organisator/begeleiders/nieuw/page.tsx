'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { createGuide } from '@/lib/actions/guides';
import { queryKeys } from '@/lib/query-keys';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Translate } from '@/lib/i18n/translate';

interface GuideFormData {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  nationality: string;
  gender: string;
  preferred_language: string;
  profile_photo_url: string;
  email: string;
  mobile: string;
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
  status: string;
}

const initialFormData: GuideFormData = {
  first_name: '',
  last_name: '',
  date_of_birth: '',
  nationality: '',
  gender: '',
  preferred_language: '',
  profile_photo_url: '',
  email: '',
  mobile: '',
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
  status: 'active',
};

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;

function validateProfilePhoto(file: File, translate: Translate): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return translate('errors.photoType');
  }
  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    return translate('errors.photoSize');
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
    await uploadResponse.json();
  }
}

/** Replaces the form: the guide exists, so it must not be sent a second time. */
function AddedWithoutMail({ message, onContinue }: { message: string; onContinue: () => void }) {
  const translate = useTranslations('trips.guides.new');
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="begeleiders" />
      <PageContainer>
        <PageTitle title={translate('title')} />
        <div role="status" className="my-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-amber-900">{message}</p>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500"
        >
          {translate('actions.toList')}
        </button>
      </PageContainer>
    </div>
  );
}

export default function NieuweBegeleiderPage() {
  const translate = useTranslations('trips.guides.new');
  const options = useTranslations('trips.guides.options');
  const commonStatus = useTranslations('common.status');
  const commonActions = useTranslations('common.actions');
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user, isPending: loading } = useCurrentUser();
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Card #819: the guide is added, but no activation mail could be sent.
  const [noMailNotice, setNoMailNotice] = useState<string | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);

  const [formData, setFormData] = useState<GuideFormData>(initialFormData);

  useDashboardGuard();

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

    const validationMessage = validateProfilePhoto(file, translate);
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
    if (!user?.organization_id) {
      setFormError(translate('errors.noOrganization'));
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
      const notice = await submitGuideForm();
      await queryClient.invalidateQueries({ queryKey: queryKeys.guides.root });
      if (notice) {
        setNoMailNotice(notice);
        return;
      }
      router.push('/dashboard/organisator/begeleiders');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : translate('errors.createFailed');
      setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  const submitGuideForm = async (): Promise<string | null> => {
    const result = await createGuide(
      user!.organization_id!,
      formData as unknown as Record<string, unknown>,
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    if (profilePhoto && result.guideId) {
      await uploadProfilePhoto(result.guideId, profilePhoto);
    }
    return result.accountPagesMissing ? result.message : null;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="begeleiders" />
        <PageContainer>
          <div className="flex h-64 items-center justify-center">
            <div className="text-lg text-gray-600">{commonStatus('loading')}</div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (noMailNotice) {
    return (
      <AddedWithoutMail
        message={noMailNotice}
        onContinue={() => router.push('/dashboard/organisator/begeleiders')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="begeleiders" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle title={translate('title')} subtitle={translate('subtitle')} />
        </div>

        <OwnAppSignInNotice organizationId={user?.organization_id} />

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
              <SectionTitle title={translate('sections.photo')} />
              <div className="flex items-center space-x-4 rtl:space-x-reverse">
                <div className="flex-shrink-0">
                  {profilePhotoPreview ? (
                    <Image
                      src={profilePhotoPreview}
                      alt={translate('photo.preview')}
                      width={80}
                      height={80}
                      className="ph-no-capture h-20 w-20 rounded-full border-2 border-gray-300 object-cover"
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
                  <p className="mt-1 text-xs text-gray-500">{translate('photo.hint')}</p>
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
                    <option value="">{options('placeholders.gender')}</option>
                    <option value="male">{options('gender.male')}</option>
                    <option value="female">{options('gender.female')}</option>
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
                    <option value="">{options('placeholders.preferredLanguage')}</option>
                    <option value="Nederlands">{options('languages.dutch')}</option>
                    <option value="Arabisch (darija)">{options('languages.arabicDarija')}</option>
                    <option value="Arabisch(فصحى)">{options('languages.arabicFusha')}</option>
                    <option value="Engels">{options('languages.english')}</option>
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
                    <option value="active">{translate('fields.statusActive')}</option>
                    <option value="inactive">{translate('fields.statusInactive')}</option>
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
                    dir="ltr"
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
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={formData.mobile}
                    onChange={(e) => handleInputChange('mobile', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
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
                    <option value="">{options('placeholders.relationship')}</option>
                    <option value="Partner">{options('relations.partner')}</option>
                    <option value="Ouder">{options('relations.parent')}</option>
                    <option value="Kind">{options('relations.child')}</option>
                    <option value="Broer/Zus">{options('relations.sibling')}</option>
                    <option value="Vriend/Vriendin">{options('relations.friend')}</option>
                    <option value="Anders">{options('relations.other')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.fullName')}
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
                    dir="ltr"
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
                    dir="ltr"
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
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.visaStatus')}
                  </label>
                  <select
                    required
                    value={formData.visa_status}
                    onChange={(e) => handleInputChange('visa_status', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">{options('placeholders.visaStatus')}</option>
                    <option value="Valid">{options('visa.valid')}</option>
                    <option value="Expired">{options('visa.expired')}</option>
                    <option value="Requested">{options('visa.requested')}</option>
                    <option value="To request">{options('visa.toRequest')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    {translate('fields.visaExpiry')}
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
              </div>
            </div>

            {/* Form Actions */}
            <div className="flex justify-end space-x-4 border-t border-gray-200 pt-6 rtl:space-x-reverse">
              <button
                type="button"
                onClick={() => router.push('/dashboard/organisator/begeleiders')}
                className="rounded-lg border border-gray-300 bg-white px-6 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50"
              >
                {commonActions('cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
              >
                {saving ? translate('actions.creating') : translate('actions.create')}
              </button>
            </div>
          </form>
        </div>
      </PageContainer>
    </div>
  );
}
