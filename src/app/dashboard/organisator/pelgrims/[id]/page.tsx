'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getPilgrimAppStatuses } from '@/lib/actions/pilgrims';
import { isUnauthorizedFailure } from '@/lib/auth/session-guard';
import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import { noAccessLabel, type PilgrimAccess, pilgrimAccessOf } from '@/lib/helpers/app-status';
import { confirmSharedStatusChange } from '@/lib/helpers/shared-status-change';
import {
  CONTACT_METHOD_OPTIONS,
  EMERGENCY_RELATION_OPTIONS,
  GENDER_OPTIONS as GENDER_OPTION_LIST,
  MEDICAL_CONDITION_OPTIONS,
  NATIONALITY_OPTIONS,
  PREFERRED_LANGUAGE_OPTIONS as PREFERRED_LANGUAGE_OPTION_LIST,
  RELATIONSHIP_OPTIONS,
} from '@/lib/i18n/option-labels';
import { translatePilgrimMessage } from '@/lib/i18n/pilgrim-messages';
import { centeredPassportPhoto } from '@/lib/passport-photo/centered-passport-photo';
import {
  documentTypeKey,
  documentTypeLabel,
  normalizeDocumentType,
  PILGRIM_DOCUMENT_TYPE_OPTIONS,
} from '@/lib/passport-photo/document-types';
import { translatePassportPhotoMessage } from '@/lib/passport-photo/passport-photo-messages';
import { isPassportPhotoType } from '@/lib/passport-photo/passport-photo-rules';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import {
  clearPilgrimPhotoUpload,
  getPilgrimPhotoUploadStatus,
} from '@/lib/services/upload/pilgrim-upload-tracker';
import {
  preferredSpokenLanguageOptions,
  spokenLanguageLabel,
  withMainSpokenLanguage,
} from '@/lib/spoken-languages';
import { supabase } from '@/lib/supabase/client';
import { readUploadErrorMessage } from '@/lib/utils/backend-error-message';
import { formatDateNumeric } from '@/lib/utils/date-time';
import { entityStatusKey, ORGANIZATION_LABEL_NAMESPACE } from '@/lib/utils/organization-labels';
import { findFutureTripsWithInsufficientPassport } from '@/lib/utils/passport-validity';
import { formatPhoneForDisplay } from '@/lib/utils/phone';
import { firstContactError, normalizePilgrimContactFields } from '@/lib/utils/pilgrim-contact';
import { detailStatusKey } from '@/lib/utils/pilgrim-detail-labels';
import {
  pickPreparedFile,
  tryPrepareUploadFile,
  validateUploadSize,
} from '@/lib/utils/prepare-upload-file';
import { isUuid } from '@/lib/utils/uuid';
import { VISA_DOCUMENT_TYPE } from '@/lib/visa/visa-labels';
import AppStatusCell from '@/components/app-access/AppStatusCell';
import RecordNotFound from '@/components/dashboard/RecordNotFound';
import DocumentDownloadIcon from '@/components/documents/DocumentDownloadIcon';
import DocumentUploadForm from '@/components/documents/DocumentUploadForm';
import SecureDocumentDownloadButton from '@/components/documents/SecureDocumentDownloadButton';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';
import DataField from '@/components/forms/DataField';
import DocumentStatusSelect from '@/components/forms/DocumentStatusSelect';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import HajjPilgrimRegistrationRow from '@/components/hajj/pilgrim/HajjPilgrimRegistrationRow';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import MakeIndependentModal from '@/components/modals/MakeIndependentModal';
import NoteCreateModal from '@/components/modals/NoteCreateModal';
import NoteEditModal from '@/components/modals/NoteEditModal';
import { contactReasonLabel } from '@/components/modals/NoteFormFields';
import StaffPasswordResetModal from '@/components/modals/StaffPasswordResetModal';
import StandardModal from '@/components/modals/StandardModal';
import AccountActivationResendButton from '@/components/organizer/AccountActivationResendButton';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import PilgrimSpokenLanguagesField from '@/components/organizer/PilgrimSpokenLanguagesField';
import MailLogSection from '@/components/pilgrim/MailLogSection';
import NoteTimestamp from '@/components/pilgrim/NoteTimestamp';
import LocalDateTime from '@/components/time-zone/LocalDateTime';
import EditButton from '@/components/ui/EditButton';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useHajjPilgrimRegistrations } from '@/hooks/queries/useHajjPilgrimRegistrations';
import {
  useCreatePilgrimNote,
  useDeletePilgrim,
  useDeletePilgrimDocument,
  useDeletePilgrimNote,
  useMakePilgrimIndependent,
  useOverwritePilgrimDocument,
  usePilgrim,
  usePilgrimBookings,
  usePilgrimDependentInfo,
  usePilgrimDocuments,
  usePilgrimNotes,
  usePilgrimRelationships,
  usePilgrimTrips,
  useResendPassportUpdateLink,
  useUpdatePilgrim,
  useUpdatePilgrimNote,
  useUpdatePilgrimRelationship,
  useUpdatePilgrimUserStatus,
} from '@/hooks/queries/usePilgrims';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useLeftToRight } from '@/hooks/useMoney';
import { useOptionLabel } from '@/hooks/useOptionLabel';
import { useOrganizationSpokenLanguages } from '@/hooks/useOrganizationSpokenLanguages';
import { useSessionGuard } from '@/hooks/useSessionGuard';
import { useSpokenLanguageNames } from '@/hooks/useSpokenLanguageNames';
import { useStaffPasswordReset } from '@/hooks/useStaffPasswordReset';

import PilgrimVisasSection from './PilgrimVisasSection';

import type { DocumentUploadInput } from '@/components/documents/DocumentUploadForm';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { PilgrimDependentInfo } from '@/lib/repositories/pilgrim-repository';
import type { Pilgrim, User } from '@/lib/types';
import type { PilgrimAppStatus } from '@/lib/types/app-access';

interface PilgrimUser {
  id: string;
  auth_user_id: string;
  status: 'active' | 'inactive' | 'pending';
  role?: string[];
}

interface TravelRecord {
  id: string;
  trip_name: string;
  start_date: string;
  end_date: string;
  status: string;
}

/** Whether the pilgrim's passport falls short for any non-cancelled future trip. */
function hasInsufficientPassportForFutureTrips(
  travels: TravelRecord[],
  passportExpiryDate: string | null,
): boolean {
  const activeTravels = travels.filter((travel) => travel.status !== 'cancelled');
  return (
    findFutureTripsWithInsufficientPassport({
      trips: activeTravels,
      passportExpiryDate,
    }).length > 0
  );
}

interface BookingRecord {
  id: string;
  booking_number: string;
  created_at: string;
  booking_status: string;
  payment_status: string;
  trip?: {
    id: string;
    trip_name: string;
  } | null;
}

interface DocumentRecord {
  id: string;
  document_name: string;
  document_type?: string | null;
  document_url: string;
  upload_date: string;
}

interface RelatedPilgrimRecord {
  id: string;
  first_name: string;
  last_name: string;
  relatie: string;
  reis: string;
  trip_id: string;
}

interface NoteRecord {
  id: string;
  note_text: string;
  contact_method: string;
  contact_reason?: string | null;
  created_at: string;
  user_name: string;
  attachment_urls?: string[] | null;
}

interface CreateNoteData {
  contact_method: string;
  contact_reason: string;
  note_text: string;
  attachment_url?: string;
}

type TravelStatus = 'on_trip' | 'planned' | 'archived';

function DependentPilgrimNotice({ dependentInfo }: { dependentInfo: PilgrimDependentInfo | null }) {
  const translate = useTranslations('pilgrims.detail');
  const isolate = useLeftToRight();
  if (!dependentInfo) {
    return null;
  }

  const mainBookerName = dependentInfo.mainBooker
    ? `${dependentInfo.mainBooker.first_name} ${dependentInfo.mainBooker.last_name}`
    : translate('dependent.mainBooker');

  return (
    <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
      <p className="text-blue-800" data-ph-mask>
        {translate('dependent.notice', { name: isolate(mainBookerName) })}
      </p>
    </div>
  );
}

function BackgroundUploadErrorBanner({ show, onRetry }: { show: boolean; onRetry: () => void }) {
  const translate = useTranslations('pilgrims.detail');
  if (!show) {
    return null;
  }
  return (
    <div className="mb-6 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{translate('photo.failedBanner')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="ml-4 rounded-md bg-red-600 px-3 py-1 text-sm font-medium text-white hover:bg-red-700"
      >
        {translate('photo.retry')}
      </button>
    </div>
  );
}

interface BackgroundUploadPollingParams {
  pilgrimId: string | null;
  pilgrimPhotoUrl: string | null | undefined;
  refetchPilgrim: () => void;
  setBackgroundUploadStatus: (status: 'idle' | 'uploading' | 'error') => void;
}

function useBackgroundUploadPolling(params: BackgroundUploadPollingParams) {
  const { pilgrimId, pilgrimPhotoUrl, refetchPilgrim, setBackgroundUploadStatus } = params;
  useEffect(() => {
    if (!pilgrimId) {
      return;
    }
    const trackerStatus = getPilgrimPhotoUploadStatus(pilgrimId);
    if (trackerStatus === 'idle') {
      setBackgroundUploadStatus('idle');
      return;
    }
    if (pilgrimPhotoUrl) {
      clearPilgrimPhotoUpload(pilgrimId);
      setBackgroundUploadStatus('idle');
      return;
    }
    setBackgroundUploadStatus(trackerStatus);
    if (trackerStatus !== 'uploading') {
      return;
    }
    const intervalId = window.setInterval(() => {
      refetchPilgrim();
    }, 2000);
    const timeoutId = window.setTimeout(() => {
      window.clearInterval(intervalId);
    }, 60_000);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [pilgrimId, pilgrimPhotoUrl, refetchPilgrim, setBackgroundUploadStatus]);
}

function getTravelStatusClass(status: string): string {
  if (status === 'on_trip') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'planned') {
    return 'bg-blue-100 text-blue-800';
  }
  return 'bg-gray-100 text-gray-800';
}

const TRAVEL_STATUSES: readonly TravelStatus[] = ['on_trip', 'planned', 'archived'];

function getTravelStatusLabel(status: string, translate: Translate): string {
  return TRAVEL_STATUSES.includes(status as TravelStatus)
    ? translate(`travelStatus.${status}`)
    : status;
}

interface UploadDocumentParams {
  pilgrimId: string;
  file: File;
  documentName: string;
  documentType: string;
  failedMessage: string;
}

async function uploadDocumentToApi(params: UploadDocumentParams): Promise<string | null> {
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('pilgrimId', params.pilgrimId);
  formData.append('documentName', params.documentName);
  if (params.documentType) {
    formData.append('documentType', params.documentType);
  }

  const response = await fetch('/api/upload/pilgrim-document', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await readUploadErrorMessage(response, params.failedMessage));
  }

  const result = (await response.json()) as { document?: { id?: string } };
  return result.document?.id ?? null;
}

/** Only a freshly uploaded visa document triggers the "record a visa" prompt. */
function getVisaDocumentIdToPrompt(documentType: string, documentId: string | null) {
  return documentType === VISA_DOCUMENT_TYPE ? documentId : null;
}

// No pilgrim-user hook exists (users row joined by the pilgrim's auth_user_id +
// org). Wrapped in an inline useQuery in the page; errors are non-critical and
// resolve to null, matching the original "intentionally ignored" behavior.
async function fetchPilgrimUser(pilgrimData: Pilgrim): Promise<PilgrimUser | null> {
  if (!pilgrimData.auth_user_id || !pilgrimData.organization_id) {
    return null;
  }
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', pilgrimData.auth_user_id)
    .eq('organization_id', pilgrimData.organization_id)
    .maybeSingle();
  if (error) {
    return null;
  }
  return data as PilgrimUser | null;
}

async function uploadPilgrimPhoto(vars: {
  pilgrimId: string;
  file: File;
  failedMessage: string;
}): Promise<string> {
  const formData = new FormData();
  formData.append('file', vars.file);
  formData.append('pilgrimId', vars.pilgrimId);

  const response = await fetch('/api/upload/pilgrim-photo', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await readUploadErrorMessage(response, vars.failedMessage));
  }

  const { url } = (await response.json()) as { url: string };
  return url;
}

function getPasswordResetButtonTitle(pilgrim: Pilgrim, translate: Translate): string {
  if (!pilgrim.auth_user_id) {
    return translate('account.noLinked');
  }
  return '';
}

function getActivateDeactivateLabel(
  pilgrimUser: PilgrimUser | null,
  saving: boolean,
  translate: Translate,
): string {
  if (saving) {
    return translate('account.busy');
  }
  return pilgrimUser?.status === 'active'
    ? translate('account.deactivate')
    : translate('account.activate');
}

interface SectionEditProps {
  editingSection: string | null;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
  onEdit: (section: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

interface SelectOption {
  value: string;
  label: string;
}

function formatMobileWithDialCode(countryCode: string | null, mobile: string): string {
  if (!mobile) {
    return '-';
  }
  return formatPhoneForDisplay(mobile, countryCode);
}

function EditableMobileField({
  isEditing,
  pilgrim,
  editData,
  setEditData,
}: {
  isEditing: boolean;
  pilgrim: Pilgrim;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
}) {
  const translate = useTranslations('pilgrims.detail.fields');
  const storedMobile = pilgrim.mobile ?? '';
  const storedCountryCode = pilgrim.country_code ?? DEFAULT_COUNTRY_CODE;

  if (!isEditing) {
    return (
      <DataField
        isPersonal
        label={translate('mobile')}
        value={formatMobileWithDialCode(storedCountryCode, storedMobile)}
      />
    );
  }

  const editingMobile = editData.mobile ?? storedMobile;
  const editingCountryCode = editData.country_code ?? storedCountryCode;

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">{translate('mobile')}</label>
      <MobileWithCountryField
        countryCode={editingCountryCode}
        phone={editingMobile}
        onCountryChange={(code) => setEditData({ ...editData, country_code: code })}
        onPhoneChange={(value) => setEditData({ ...editData, mobile: value })}
      />
    </div>
  );
}

function EditableTextField({
  isEditing,
  label,
  value,
  editValue,
  inputType,
  onChange,
}: {
  isEditing: boolean;
  label: string;
  value: string;
  editValue: string;
  inputType?: string;
  onChange: (value: string) => void;
}) {
  if (!isEditing) {
    return <DataField isPersonal label={label} value={value} />;
  }
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <input
        type={inputType || 'text'}
        value={editValue}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      />
    </div>
  );
}

function EditableSelectField({
  isEditing,
  label,
  value,
  editValue,
  options,
  onChange,
}: {
  isEditing: boolean;
  label: string;
  value: string;
  editValue: string;
  options: SelectOption[];
  onChange: (value: string) => void;
}) {
  if (!isEditing) {
    return <DataField isPersonal label={label} value={value} />;
  }
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <select
        value={editValue}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function SectionSaveControls({ onSave, onCancel }: { onSave: () => void; onCancel: () => void }) {
  const translate = useTranslations('pilgrims.detail.actions');
  return (
    <div className="flex space-x-2">
      <button
        type="button"
        onClick={onCancel}
        className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
      >
        {translate('cancel')}
      </button>
      <button
        type="button"
        onClick={onSave}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
      >
        {translate('save')}
      </button>
    </div>
  );
}

type OptionLabeller = ReturnType<typeof useOptionLabel>;

function buildGenderOptions(translate: Translate, label: OptionLabeller): SelectOption[] {
  return [
    { value: '', label: translate('placeholders.gender') },
    { value: 'male', label: label(GENDER_OPTION_LIST, 'male') },
    { value: 'female', label: label(GENDER_OPTION_LIST, 'female') },
  ];
}

/** The main spoken language the organizer picked, when it differs from the stored one. */
function changedMainSpokenLanguage(
  pilgrim: Pilgrim,
  editData: Partial<Pilgrim>,
): string | undefined {
  const picked = editData.spoken_languages?.[0];
  return picked && picked !== pilgrim.spoken_languages?.[0] ? picked : undefined;
}

interface PreferredLanguageFieldProps {
  pilgrim: Pilgrim;
  isEditing: boolean;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
}

/**
 * Card #735 (findings): "Voorkeurstaal" offers the languages of the organisation's
 * booking settings and sets the pilgrim's main spoken language; the backend mirrors
 * it into the legacy preferred_language.
 */
function PreferredLanguageField({
  pilgrim,
  isEditing,
  editData,
  setEditData,
}: PreferredLanguageFieldProps) {
  const translate = useTranslations('pilgrims.detail');
  const label = useOptionLabel();
  const nameOf = useSpokenLanguageNames();
  const offered = useOrganizationSpokenLanguages(pilgrim.organization_id);
  const saved = pilgrim.spoken_languages ?? [];
  const chosen = editData.spoken_languages ?? saved;
  const options = preferredSpokenLanguageOptions(offered, chosen[0]).map((code) => ({
    value: code,
    label: spokenLanguageLabel(code, nameOf),
  }));
  const shown = saved[0]
    ? spokenLanguageLabel(saved[0], nameOf)
    : label(PREFERRED_LANGUAGE_OPTION_LIST, pilgrim.preferred_language || 'Nederlands');
  return (
    <EditableSelectField
      isEditing={isEditing}
      label={translate('fields.preferredLanguage')}
      value={shown}
      editValue={chosen[0] ?? ''}
      options={[{ value: '', label: translate('placeholders.language') }, ...options]}
      onChange={(code) =>
        code && setEditData({ ...editData, spoken_languages: withMainSpokenLanguage(chosen, code) })
      }
    />
  );
}

function formatGender(gender: string | undefined, label: OptionLabeller): string {
  if (gender === 'male' || gender === 'female') {
    return label(GENDER_OPTION_LIST, gender);
  }
  return '-';
}

function ProfilePhotoPlaceholder({ status }: { status: 'idle' | 'uploading' | 'error' }) {
  const translate = useTranslations('pilgrims.detail');
  if (status === 'error') {
    return (
      <div className="flex flex-col items-center text-red-500">
        <svg className="h-8 w-8" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
          <path
            fillRule="evenodd"
            d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l6.518 11.59c.75 1.336-.213 3.001-1.742 3.001H3.481c-1.53 0-2.493-1.665-1.743-3.001L8.257 3.1zM11 13a1 1 0 10-2 0 1 1 0 002 0zm-1-8a1 1 0 00-1 1v3a1 1 0 102 0V6a1 1 0 00-1-1z"
            clipRule="evenodd"
          />
        </svg>
        <span className="mt-1 px-2 text-center text-[10px] leading-tight">
          {translate('photo.failed')}
        </span>
      </div>
    );
  }
  if (status === 'uploading') {
    return (
      <div className="flex flex-col items-center text-gray-500">
        <svg
          className="h-8 w-8 animate-spin text-yellow-500"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
          <path
            d="M4 12a8 8 0 018-8"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        <span className="mt-1 px-2 text-center text-[10px] leading-tight">
          {translate('photo.uploading')}
        </span>
      </div>
    );
  }
  return (
    <svg className="h-16 w-16 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function ProfilePhoto({
  pilgrim,
  isEditing,
  uploadingPhoto,
  backgroundUploadStatus,
  onPhotoUpload,
}: {
  pilgrim: Pilgrim;
  isEditing: boolean;
  uploadingPhoto: boolean;
  backgroundUploadStatus: 'idle' | 'uploading' | 'error';
  onPhotoUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const translate = useTranslations('pilgrims.detail');
  return (
    <div className="ph-no-capture flex-shrink-0">
      <div className="mb-3 flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gray-200">
        {pilgrim.profile_photo_url ? (
          <Image
            src={pilgrim.profile_photo_url}
            alt={`${pilgrim.first_name} ${pilgrim.last_name}`}
            width={128}
            height={128}
            className="h-full w-full object-cover"
            unoptimized
          />
        ) : (
          <ProfilePhotoPlaceholder status={backgroundUploadStatus} />
        )}
      </div>
      {isEditing && (
        <div className="text-center">
          <input
            type="file"
            accept="image/*"
            onChange={onPhotoUpload}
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
            {uploadingPhoto ? translate('photo.uploadingButton') : translate('photo.upload')}
          </label>
        </div>
      )}
    </div>
  );
}

interface PersonalFieldsProps {
  pilgrim: Pilgrim;
  isEditing: boolean;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
}

function PersonalFields({ pilgrim, isEditing, editData, setEditData }: PersonalFieldsProps) {
  const translate = useTranslations('pilgrims.detail');
  const label = useOptionLabel();
  const locale = useAppLocale();
  const gebDatum = pilgrim.date_of_birth
    ? formatDateNumeric(pilgrim.date_of_birth, undefined, locale)
    : '-';

  return (
    <div className="grid grid-cols-2 gap-4">
      <EditableTextField
        isEditing={isEditing}
        label={translate('fields.firstName')}
        value={pilgrim.first_name}
        editValue={editData.first_name || ''}
        onChange={(val) => setEditData({ ...editData, first_name: val })}
      />
      <EditableTextField
        isEditing={isEditing}
        label={translate('fields.lastName')}
        value={pilgrim.last_name}
        editValue={editData.last_name || ''}
        onChange={(val) => setEditData({ ...editData, last_name: val })}
      />
      <EditableSelectField
        isEditing={isEditing}
        label={translate('fields.gender')}
        value={formatGender(pilgrim.gender, label)}
        editValue={editData.gender || ''}
        options={buildGenderOptions(translate, label)}
        onChange={(val) => setEditData({ ...editData, gender: val as 'male' | 'female' })}
      />
      <EditableTextField
        isEditing={isEditing}
        label={translate('fields.dateOfBirth')}
        value={gebDatum}
        editValue={editData.date_of_birth || ''}
        inputType="date"
        onChange={(val) => setEditData({ ...editData, date_of_birth: val })}
      />
      <EditableTextField
        isEditing={isEditing}
        label={translate('fields.nationality')}
        value={pilgrim.nationality ? label(NATIONALITY_OPTIONS, pilgrim.nationality) : '-'}
        editValue={editData.nationality || ''}
        onChange={(val) => setEditData({ ...editData, nationality: val })}
      />
      <PreferredLanguageField
        pilgrim={pilgrim}
        isEditing={isEditing}
        editData={editData}
        setEditData={setEditData}
      />
      <PilgrimSpokenLanguagesField languages={pilgrim.spoken_languages} />
    </div>
  );
}

function PersoonsgegevensSection({
  pilgrim,
  editingSection,
  editData,
  setEditData,
  onEdit,
  onSave,
  onCancel,
  uploadingPhoto,
  backgroundUploadStatus,
  onPhotoUpload,
}: SectionEditProps & {
  pilgrim: Pilgrim;
  uploadingPhoto: boolean;
  backgroundUploadStatus: 'idle' | 'uploading' | 'error';
  onPhotoUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const isEditing = editingSection === 'persoonsgegevens';
  const translate = useTranslations('pilgrims.detail');

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title={translate('sections.personal')} />
          {!isEditing && <EditButton onClick={() => onEdit('persoonsgegevens')} />}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
      <div className="flex gap-8">
        <div className="flex-1">
          <PersonalFields
            pilgrim={pilgrim}
            isEditing={isEditing}
            editData={editData}
            setEditData={setEditData}
          />
        </div>
        <ProfilePhoto
          pilgrim={pilgrim}
          isEditing={isEditing}
          uploadingPhoto={uploadingPhoto}
          backgroundUploadStatus={backgroundUploadStatus}
          onPhotoUpload={onPhotoUpload}
        />
      </div>
    </div>
  );
}

interface ContactFieldsProps {
  pilgrim: Pilgrim;
  isEditing: boolean;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
}

function EmailField({
  email,
  isEditing,
}: {
  email: string | null | undefined;
  isEditing: boolean;
}) {
  const translate = useTranslations('pilgrims.detail');
  if (!isEditing) {
    return <DataField isPersonal label={translate('fields.email')} value={email} />;
  }
  return (
    <>
      <label className="mb-1 block text-sm font-medium text-gray-700">
        {translate('fields.email')}
      </label>
      <input
        type="email"
        dir="ltr"
        value={email || ''}
        disabled
        className="w-full cursor-not-allowed rounded-lg border border-gray-300 bg-gray-100 px-3 py-2 text-gray-500"
        title={translate('fields.emailLocked')}
      />
    </>
  );
}

function ContactFields({ pilgrim, isEditing, editData, setEditData }: ContactFieldsProps) {
  const translate = useTranslations('pilgrims.detail');
  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
      <div className="space-y-4">
        <EmailField email={pilgrim.email} isEditing={isEditing} />
        <EditableTextField
          isEditing={isEditing}
          label={translate('fields.address')}
          value={pilgrim.address || '-'}
          editValue={editData.address || ''}
          onChange={(val) => setEditData({ ...editData, address: val })}
        />
        <EditableTextField
          isEditing={isEditing}
          label={translate('fields.city')}
          value={pilgrim.city || '-'}
          editValue={editData.city || ''}
          onChange={(val) => setEditData({ ...editData, city: val })}
        />
      </div>
      <div className="space-y-4">
        <EditableMobileField
          isEditing={isEditing}
          pilgrim={pilgrim}
          editData={editData}
          setEditData={setEditData}
        />
        <EditableTextField
          isEditing={isEditing}
          label={translate('fields.postalCode')}
          value={pilgrim.postal_code || '-'}
          editValue={editData.postal_code || ''}
          onChange={(val) => setEditData({ ...editData, postal_code: val })}
        />
      </div>
    </div>
  );
}

function ContactgegevensSection({
  pilgrim,
  editingSection,
  editData,
  setEditData,
  onEdit,
  onSave,
  onCancel,
}: SectionEditProps & { pilgrim: Pilgrim }) {
  const isEditing = editingSection === 'contactgegevens';
  const translate = useTranslations('pilgrims.detail');

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title={translate('sections.contact')} />
          {!isEditing && <EditButton onClick={() => onEdit('contactgegevens')} />}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
      <ContactFields
        pilgrim={pilgrim}
        isEditing={isEditing}
        editData={editData}
        setEditData={setEditData}
      />
    </div>
  );
}

const EMERGENCY_RELATION_VALUES = ['Familie', 'Vriend/Vriendin', 'Anders'];

function buildEmergencyRelationOptions(
  translate: Translate,
  label: OptionLabeller,
): SelectOption[] {
  return [
    { value: '', label: translate('placeholders.relation') },
    ...EMERGENCY_RELATION_VALUES.map((value) => ({
      value,
      label: label(EMERGENCY_RELATION_OPTIONS, value),
    })),
  ];
}

function NoodcontactSection({
  pilgrim,
  editingSection,
  editData,
  setEditData,
  onEdit,
  onSave,
  onCancel,
}: SectionEditProps & { pilgrim: Pilgrim }) {
  const isEditing = editingSection === 'noodcontact';
  const translate = useTranslations('pilgrims.detail');
  const label = useOptionLabel();

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title={translate('sections.emergency')} />
          {!isEditing && <EditButton onClick={() => onEdit('noodcontact')} />}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <EditableSelectField
          isEditing={isEditing}
          label={translate('fields.relation')}
          value={
            pilgrim.emergency_contact_relationship
              ? label(EMERGENCY_RELATION_OPTIONS, pilgrim.emergency_contact_relationship)
              : '-'
          }
          editValue={editData.emergency_contact_relationship || ''}
          options={buildEmergencyRelationOptions(translate, label)}
          onChange={(val) => setEditData({ ...editData, emergency_contact_relationship: val })}
        />
        <EditableTextField
          isEditing={isEditing}
          label={translate('fields.fullName')}
          value={pilgrim.emergency_contact_name || '-'}
          editValue={editData.emergency_contact_name || ''}
          onChange={(val) => setEditData({ ...editData, emergency_contact_name: val })}
        />
        <EditableTextField
          isEditing={isEditing}
          label={translate('fields.mobile')}
          value={formatPhoneForDisplay(pilgrim.emergency_contact_mobile, pilgrim.country_code)}
          editValue={editData.emergency_contact_mobile || ''}
          inputType="tel"
          onChange={(val) => setEditData({ ...editData, emergency_contact_mobile: val })}
        />
      </div>
    </div>
  );
}

interface ReisDocFieldsProps {
  pilgrim: Pilgrim;
  isEditing: boolean;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
}

function ReisDocFields({ pilgrim, isEditing, editData, setEditData }: ReisDocFieldsProps) {
  const translate = useTranslations('pilgrims.detail');
  const locale = useAppLocale();
  const paspoortVervaldatum = pilgrim.passport_expiry_date
    ? formatDateNumeric(pilgrim.passport_expiry_date, undefined, locale)
    : '-';

  return (
    <div className="grid grid-cols-2 gap-4">
      <EditableTextField
        isEditing={isEditing}
        label={translate('fields.passportNumber')}
        value={pilgrim.passport_number || '-'}
        editValue={editData.passport_number || ''}
        onChange={(val) => setEditData({ ...editData, passport_number: val })}
      />
      <EditableTextField
        isEditing={isEditing}
        label={translate('fields.passportExpiry')}
        value={paspoortVervaldatum}
        editValue={editData.passport_expiry_date || ''}
        inputType="date"
        onChange={(val) => setEditData({ ...editData, passport_expiry_date: val })}
      />
    </div>
  );
}

interface ResendPassportLinkButtonProps {
  isSending: boolean;
  onResend: () => void;
}

function ResendPassportLinkButton({ isSending, onResend }: ResendPassportLinkButtonProps) {
  const translate = useTranslations('pilgrims.detail');
  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={onResend}
        disabled={isSending}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSending ? translate('account.busy') : translate('passportLink.resend')}
      </button>
      <TooltipText>{translate('passportLink.tooltip')}</TooltipText>
    </span>
  );
}

interface ReisdocumentenSectionProps extends SectionEditProps {
  pilgrim: Pilgrim;
  showResendPassportLink: boolean;
  isResendingPassportLink: boolean;
  passportUpdateMessage: StatusMessage | null;
  onResendPassportLink: () => void;
}

function ReisdocumentenSection({
  pilgrim,
  editingSection,
  editData,
  setEditData,
  onEdit,
  onSave,
  onCancel,
  showResendPassportLink,
  isResendingPassportLink,
  passportUpdateMessage,
  onResendPassportLink,
}: ReisdocumentenSectionProps) {
  const isEditing = editingSection === 'documenten';
  const translate = useTranslations('pilgrims.detail');

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title={translate('sections.documents')} />
          {!isEditing && <EditButton onClick={() => onEdit('documenten')} />}
          {!isEditing && showResendPassportLink && (
            <ResendPassportLinkButton
              isSending={isResendingPassportLink}
              onResend={onResendPassportLink}
            />
          )}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
      <ActionMessageBanner message={passportUpdateMessage} />
      <ReisDocFields
        pilgrim={pilgrim}
        isEditing={isEditing}
        editData={editData}
        setEditData={setEditData}
      />
    </div>
  );
}

function MedischSection({
  pilgrim,
  editingSection,
  editData,
  setEditData,
  onEdit,
  onSave,
  onCancel,
}: SectionEditProps & { pilgrim: Pilgrim }) {
  const isEditing = editingSection === 'medisch';
  const translate = useTranslations('pilgrims.detail');
  const label = useOptionLabel();
  const locale = useAppLocale();

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title={translate('sections.medical')} />
          {!isEditing && <EditButton onClick={() => onEdit('medisch')} />}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
      {isEditing ? (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              {translate('fields.medicalConditions')}
            </label>
            <textarea
              value={editData.medical_conditions || ''}
              onChange={(e) => setEditData({ ...editData, medical_conditions: e.target.value })}
              dir="auto"
              rows={3}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            />
          </div>
          <div>
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={editData.wheelchair || false}
                onChange={(e) => setEditData({ ...editData, wheelchair: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-yellow-400 focus:ring-yellow-400"
              />
              <span className="ml-2 text-sm font-medium text-gray-700">
                {translate('fields.wheelchair')}
              </span>
            </label>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <DataField
            isPersonal
            label={translate('fields.medicalConditions')}
            value={formatMedicalConditions(pilgrim.medical_conditions, {
              translate,
              label,
              locale,
            })}
          />
          <DataField
            isPersonal
            label={translate('fields.wheelchair')}
            value={pilgrim.wheelchair ? translate('values.yes') : translate('values.no')}
          />
        </div>
      )}
    </div>
  );
}

function getPaymentStatusText(status: string, translate: Translate) {
  const text = translate(detailStatusKey(status));
  switch (status) {
    case 'paid':
      return <span className="text-base font-medium text-gray-900">{text}</span>;
    case 'deposit_paid':
      return <span className="text-base font-medium text-orange-600">{text}</span>;
    case 'overpaid':
      return <span className="text-base font-medium text-blue-600">{text}</span>;
    case 'unpaid':
    case 'awaiting_payment':
      return <span className="text-base font-medium text-red-600">{text}</span>;
    default:
      return <span className="text-base font-medium text-gray-700">{text}</span>;
  }
}

function getBookingStatusText(status: string, translate: Translate) {
  const text = translate(detailStatusKey(status));
  switch (status) {
    case 'confirmed':
    case 'cancelled':
      return <span className="text-base text-gray-900">{text}</span>;
    case 'pending':
      return <span className="text-base font-medium text-orange-600">{text}</span>;
    default:
      return <span className="text-base text-gray-900">{text}</span>;
  }
}

function formatDate(dateString: string, locale: EnabledLocale): string {
  if (!dateString) {
    return '-';
  }
  return formatDateNumeric(dateString, undefined, locale);
}

function getStatusColor(status: string): string {
  return status?.toLowerCase() === 'active'
    ? 'text-green-600 bg-green-100'
    : 'text-red-600 bg-red-100';
}

function getStatusDisplayText(
  status: string | undefined,
  translateOrganization: Translate,
): string {
  if (!status) {
    return '-';
  }
  return translateOrganization(entityStatusKey(status));
}

interface MedicalText {
  translate: Translate;
  label: OptionLabeller;
  locale: EnabledLocale;
}

function joinMedicalConditions(conditions: string[], text: MedicalText): string {
  const separator = text.locale === 'ar' ? '، ' : ', ';
  return conditions
    .map((condition) => text.label(MEDICAL_CONDITION_OPTIONS, condition))
    .join(separator);
}

function parseMedicalConditionsJson(trimmed: string, text: MedicalText): string {
  const none = text.translate('values.none');
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.length > 0 ? joinMedicalConditions(parsed as string[], text) : none;
    }
  } catch {
    // Not valid JSON, fall through
  }
  return trimmed || none;
}

function formatMedicalConditions(
  value: string | string[] | null | undefined,
  text: MedicalText,
): string {
  const none = text.translate('values.none');
  if (!value) {
    return none;
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? joinMedicalConditions(value, text) : none;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      return parseMedicalConditionsJson(trimmed, text);
    }
    return trimmed || none;
  }
  return none;
}

function BoekingenSection({
  pilgrimId,
  bookings,
  onNavigate,
}: {
  pilgrimId: string;
  bookings: BookingRecord[];
  onNavigate: (id: string) => void;
}) {
  const translate = useTranslations('pilgrims.detail');
  const locale = useAppLocale();
  const { data: registrations = [] } = useHajjPilgrimRegistrations(pilgrimId);
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle title={translate('sections.bookings')} className="mb-4" />
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('bookings.date')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('bookings.number')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('bookings.trip')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('bookings.status')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('bookings.paymentStatus')}
              </th>
              <th scope="col" className="relative px-6 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {registrations.map((registration) => (
              <HajjPilgrimRegistrationRow key={registration.id} registration={registration} />
            ))}
            {bookings.length + registrations.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                  {translate('bookings.empty')}
                </td>
              </tr>
            ) : (
              bookings.map((booking) => (
                <tr
                  key={booking.id}
                  className="cursor-pointer hover:bg-gray-50"
                  onClick={() => onNavigate(booking.id)}
                >
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {formatDate(booking.created_at, locale)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {booking.booking_number}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <span className="underline">
                      {booking.trip?.trip_name || translate('values.unknown')}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {getBookingStatusText(booking.booking_status, translate)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {getPaymentStatusText(booking.payment_status, translate)}
                  </td>
                  <td className="px-6 py-4 text-right font-medium whitespace-nowrap">
                    <button type="button" className="text-yellow-400 hover:text-yellow-600">
                      <Image
                        src="/icons/Arrow_icon.png"
                        alt={translate('bookings.navigate')}
                        width={40}
                        height={40}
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
  );
}

const NO_APP_STATUSES: PilgrimAppStatus[] = [];

function ReizenSection({
  travels,
  appStatuses,
  onNavigate,
}: {
  travels: TravelRecord[];
  appStatuses: PilgrimAppStatus[];
  onNavigate: (id: string) => void;
}) {
  const translate = useTranslations('pilgrims.detail');
  const locale = useAppLocale();
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle title={translate('sections.trips')} className="mb-4" />
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('trips.date')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('trips.trip')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('trips.status')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('trips.appStatus')}
              </th>
              <th scope="col" className="relative px-6 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {travels.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                  {translate('trips.empty')}
                </td>
              </tr>
            ) : (
              travels.map((travel) => (
                <tr
                  key={travel.id}
                  className="cursor-pointer hover:bg-gray-50"
                  onClick={() => onNavigate(travel.id)}
                >
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <bdi>
                      {formatDate(travel.start_date, locale)} -{' '}
                      {formatDate(travel.end_date, locale)}
                    </bdi>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <bdi>{travel.trip_name}</bdi>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <span
                      className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${getTravelStatusClass(travel.status)}`}
                    >
                      {getTravelStatusLabel(travel.status, translate)}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <AppStatusCell
                      appStatus={appStatuses.find(({ tripId }) => tripId === travel.id)}
                      showOpenedAt
                    />
                  </td>
                  <td className="px-6 py-4 text-right font-medium whitespace-nowrap">
                    <button type="button" className="text-yellow-400 hover:text-yellow-600">
                      <Image
                        src="/icons/Arrow_icon.png"
                        alt={translate('bookings.navigate')}
                        width={40}
                        height={40}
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
  );
}

interface RelatedPilgrimsProps {
  relatedPilgrims: RelatedPilgrimRecord[];
  editingRelationship: string | null;
  relationshipValue: string;
  onSetRelationshipValue: (value: string) => void;
  onEditRelationship: (pilgrim: RelatedPilgrimRecord) => void;
  onSaveRelationship: (pilgrim: RelatedPilgrimRecord) => void;
  onCancelRelationshipEdit: () => void;
  onNavigateToPilgrim: (id: string) => void;
}

function RelatedPilgrimsSection({
  relatedPilgrims,
  editingRelationship,
  relationshipValue,
  onSetRelationshipValue,
  onEditRelationship,
  onSaveRelationship,
  onCancelRelationshipEdit,
  onNavigateToPilgrim,
}: RelatedPilgrimsProps) {
  const translate = useTranslations('pilgrims.detail');
  const label = useOptionLabel();
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">
        {translate('sections.relations')}
      </h2>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('related.firstName')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('related.lastName')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('related.relation')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
              >
                {translate('related.trip')}
              </th>
              <th scope="col" className="relative px-6 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {relatedPilgrims.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                  {translate('related.empty')}
                </td>
              </tr>
            ) : (
              relatedPilgrims.map((relatedPilgrim, index) => (
                <tr
                  key={`${relatedPilgrim.id}-${relatedPilgrim.trip_id}`}
                  className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
                >
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <span data-ph-mask>{relatedPilgrim.first_name}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <span data-ph-mask>{relatedPilgrim.last_name}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {editingRelationship === `${relatedPilgrim.id}-${relatedPilgrim.trip_id}` ? (
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={relationshipValue}
                          onChange={(e) => onSetRelationshipValue(e.target.value)}
                          className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                          placeholder={translate('related.typePlaceholder')}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => onSaveRelationship(relatedPilgrim)}
                          className="text-sm text-green-600 hover:text-green-800"
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          onClick={onCancelRelationshipEdit}
                          className="text-sm text-red-600 hover:text-red-800"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center space-x-2">
                        <span>{label(RELATIONSHIP_OPTIONS, relatedPilgrim.relatie)}</span>
                        <button
                          type="button"
                          onClick={() => onEditRelationship(relatedPilgrim)}
                          className="text-yellow-400 hover:text-yellow-600"
                        >
                          <Image
                            src="/icons/Edit_icon.png"
                            alt={translate('related.edit')}
                            width={16}
                            height={16}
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
                      type="button"
                      onClick={() => onNavigateToPilgrim(relatedPilgrim.id)}
                      className="text-yellow-400 hover:text-yellow-600"
                    >
                      <Image
                        src="/icons/Arrow_icon.png"
                        alt={translate('related.viewProfile')}
                        width={40}
                        height={40}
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
  );
}

const PILGRIM_DOCUMENT_ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,.heic,.heif';

interface DocumentenSectionProps {
  documents: DocumentRecord[];
  documentsLoading: boolean;
  showDocumentUpload: boolean;
  uploadingDocument: boolean;
  overwritingDocument: string | null;
  deletingDocument: string | null;
  onToggleUploadForm: () => void;
  onDocumentOverwrite: (documentId: string, event: React.ChangeEvent<HTMLInputElement>) => void;
  onDeleteDocument: (documentId: string) => void;
  onUploadDocument: (input: DocumentUploadInput) => Promise<string | null>;
}

function useDocumentTypeOptions(): ReadonlyArray<{ value: string; label: string }> {
  const translate = useTranslations('pilgrims');
  return PILGRIM_DOCUMENT_TYPE_OPTIONS.map((option) => {
    const key = documentTypeKey(option.value);
    return { value: option.value, label: key ? translate(key) : option.label };
  });
}

function documentTypeText(documentType: string | null | undefined, translate: Translate): string {
  const key = documentTypeKey(documentType);
  return key ? translate(key) : documentTypeLabel(documentType);
}

function DocumentsLoadingSkeleton() {
  const translate = useTranslations('pilgrims.detail');
  return (
    <div className="mt-4 space-y-2" aria-label={translate('documents.loading')}>
      <div className="h-10 animate-pulse rounded bg-gray-100" />
      <div className="h-10 animate-pulse rounded bg-gray-100" />
      <div className="h-10 animate-pulse rounded bg-gray-100" />
    </div>
  );
}

function DocumentenSection({
  documents,
  documentsLoading,
  showDocumentUpload,
  uploadingDocument,
  overwritingDocument,
  deletingDocument,
  onToggleUploadForm,
  onDocumentOverwrite,
  onDeleteDocument,
  onUploadDocument,
}: DocumentenSectionProps) {
  const translate = useTranslations('pilgrims.detail');
  const documentTypeOptions = useDocumentTypeOptions();
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-800">
          {translate('sections.documentsList')}
        </h2>
        <button
          type="button"
          onClick={onToggleUploadForm}
          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
        >
          {translate('photo.upload')}
        </button>
      </div>
      {showDocumentUpload && (
        <DocumentUploadForm
          typeOptions={documentTypeOptions}
          accept={PILGRIM_DOCUMENT_ACCEPT}
          uploading={uploadingDocument}
          onUpload={onUploadDocument}
          onCancel={onToggleUploadForm}
        />
      )}
      {uploadingDocument && (
        <div className="mt-3 text-sm text-gray-600">{translate('documents.uploading')}</div>
      )}
      {documentsLoading ? (
        <DocumentsLoadingSkeleton />
      ) : (
        <DocumentenTable
          documents={documents}
          overwritingDocument={overwritingDocument}
          deletingDocument={deletingDocument}
          onDocumentOverwrite={onDocumentOverwrite}
          onDeleteDocument={onDeleteDocument}
        />
      )}
    </div>
  );
}

interface DocumentenTableProps {
  documents: DocumentRecord[];
  overwritingDocument: string | null;
  deletingDocument: string | null;
  onDocumentOverwrite: (documentId: string, event: React.ChangeEvent<HTMLInputElement>) => void;
  onDeleteDocument: (documentId: string) => void;
}

function DocumentenTable({
  documents,
  overwritingDocument,
  deletingDocument,
  onDocumentOverwrite,
  onDeleteDocument,
}: DocumentenTableProps) {
  const translate = useTranslations('pilgrims.detail');
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th
              scope="col"
              className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
            >
              {translate('documents.name')}
            </th>
            <th
              scope="col"
              className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
            >
              {translate('documents.type')}
            </th>
            <th
              scope="col"
              className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
            >
              {translate('documents.uploadDate')}
            </th>
            <th scope="col" className="relative px-6 py-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white">
          {documents.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                {translate('documents.empty')}
              </td>
            </tr>
          ) : (
            documents.map((doc) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                overwritingDocument={overwritingDocument}
                deletingDocument={deletingDocument}
                onDocumentOverwrite={onDocumentOverwrite}
                onDeleteDocument={onDeleteDocument}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

interface DocumentRowProps {
  doc: DocumentRecord;
  overwritingDocument: string | null;
  deletingDocument: string | null;
  onDocumentOverwrite: (documentId: string, event: React.ChangeEvent<HTMLInputElement>) => void;
  onDeleteDocument: (documentId: string) => void;
}

function DocumentRow({
  doc,
  overwritingDocument,
  deletingDocument,
  onDocumentOverwrite,
  onDeleteDocument,
}: DocumentRowProps) {
  const translate = useTranslations('pilgrims.detail');
  const translatePilgrims = useTranslations('pilgrims');
  return (
    <tr className="hover:bg-gray-50">
      <td className="px-6 py-4 whitespace-nowrap text-gray-900" data-ph-mask>
        {doc.document_name}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-gray-900">
        {documentTypeText(doc.document_type, translatePilgrims)}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-gray-900">
        <LocalDateTime value={doc.upload_date} fallback="-" />
      </td>
      <td className="px-6 py-4 font-medium whitespace-nowrap">
        <div
          className="flex items-center justify-end space-x-4"
          style={{ marginInlineEnd: '50px' }}
        >
          <SecureDocumentViewButton
            source="pilgrim_documents"
            documentId={doc.id}
            className="text-yellow-400 transition-colors hover:text-yellow-500"
            title={translate('documents.view')}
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
          </SecureDocumentViewButton>
          <SecureDocumentDownloadButton
            source="pilgrim_documents"
            documentId={doc.id}
            className="text-yellow-400 transition-colors hover:text-yellow-500"
            title={translate('documents.download')}
          >
            <DocumentDownloadIcon />
          </SecureDocumentDownloadButton>
          <div className="relative">
            <input
              type="file"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.heic,.heif,.xls,.xlsx"
              onChange={(e) => onDocumentOverwrite(doc.id, e)}
              disabled={overwritingDocument === doc.id}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              id={`overwrite-${doc.id}`}
            />
            <button
              type="button"
              className={`text-yellow-400 transition-colors hover:text-yellow-500 ${overwritingDocument === doc.id ? 'cursor-not-allowed opacity-50' : ''}`}
              title={translate('documents.overwrite')}
              disabled={overwritingDocument === doc.id}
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
            type="button"
            onClick={() => onDeleteDocument(doc.id)}
            disabled={deletingDocument === doc.id}
            className={`text-red-500 transition-colors hover:text-red-600 ${deletingDocument === doc.id ? 'cursor-not-allowed opacity-50' : ''}`}
            title={translate('documents.delete')}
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
  );
}

interface NoteItemProps {
  note: NoteRecord;
  openNoteMenu: string | null;
  onOpenAttachment: (note: NoteRecord) => void;
  onToggleMenu: (noteId: string) => void;
  onEditNote: (note: NoteRecord) => void;
  onDeleteNote: (noteId: string) => void;
}

function NoteItem({
  note,
  openNoteMenu,
  onOpenAttachment,
  onToggleMenu,
  onEditNote,
  onDeleteNote,
}: NoteItemProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
      <div className="mb-2 flex items-start justify-between">
        <NoteContent note={note} onOpenAttachment={onOpenAttachment} />
        <NoteMenuButton
          note={note}
          openNoteMenu={openNoteMenu}
          onToggleMenu={onToggleMenu}
          onEditNote={onEditNote}
          onDeleteNote={onDeleteNote}
        />
      </div>
    </div>
  );
}

function NoteContent({
  note,
  onOpenAttachment,
}: {
  note: NoteRecord;
  onOpenAttachment: (note: NoteRecord) => void;
}) {
  const translate = useTranslations('pilgrims.detail');
  const isolate = useLeftToRight();
  const notesTranslate = useTranslations('bookings.notes');
  const label = useOptionLabel();
  return (
    <div className="flex-1">
      <p dir="auto" className="mb-2 text-gray-900">
        <span data-ph-mask>{note.note_text}</span>
      </p>
      <div className="flex items-center space-x-4 text-sm text-gray-600">
        <span data-ph-mask>{translate('notes.by', { name: isolate(note.user_name) })}</span>
        <span>•</span>
        <span>
          <NoteTimestamp createdAt={note.created_at} />
        </span>
        <span>•</span>
        <span>{label(CONTACT_METHOD_OPTIONS, note.contact_method)}</span>
        {note.contact_reason && (
          <>
            <span>•</span>
            <span>{contactReasonLabel(note.contact_reason, notesTranslate)}</span>
          </>
        )}
        {note.attachment_urls && note.attachment_urls.length > 0 && (
          <>
            <span>•</span>
            <button
              type="button"
              onClick={() => onOpenAttachment(note)}
              className="text-yellow-500 underline hover:text-yellow-600"
            >
              {translate('notes.attachments', { count: note.attachment_urls.length })}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function NoteMenuButton({
  note,
  openNoteMenu,
  onToggleMenu,
  onEditNote,
  onDeleteNote,
}: {
  note: NoteRecord;
  openNoteMenu: string | null;
  onToggleMenu: (noteId: string) => void;
  onEditNote: (note: NoteRecord) => void;
  onDeleteNote: (noteId: string) => void;
}) {
  const translate = useTranslations('pilgrims.detail');
  return (
    <div className="relative" data-note-menu>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleMenu(note.id);
        }}
        className="ms-2 text-yellow-400 hover:text-yellow-500"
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
          className="absolute end-0 z-10 mt-2 w-44 rounded-md border border-gray-200 bg-white shadow-lg"
          data-note-menu
        >
          <button
            type="button"
            onClick={() => onEditNote(note)}
            className="block w-full px-4 py-2 text-start text-sm text-gray-700 hover:bg-gray-50"
          >
            {translate('notes.edit')}
          </button>
          <button
            type="button"
            onClick={() => onToggleMenu(note.id)}
            className="block w-full px-4 py-2 text-start text-sm text-gray-700 hover:bg-gray-50"
          >
            {translate('notes.createAction')}
          </button>
          <button
            type="button"
            onClick={() => onDeleteNote(note.id)}
            className="block w-full px-4 py-2 text-start text-sm text-red-600 hover:bg-red-50"
          >
            {translate('notes.delete')}
          </button>
        </div>
      )}
    </div>
  );
}

interface KlantcontactSectionProps {
  pilgrim: Pilgrim;
  notes: NoteRecord[];
  editingSection: string | null;
  editData: Partial<Pilgrim>;
  openNoteMenu: string | null;
  setEditData: (data: Partial<Pilgrim>) => void;
  onEdit: (section: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onNewNote: () => void;
  onOpenAttachment: (note: NoteRecord) => void;
  onToggleNoteMenu: (noteId: string) => void;
  onEditNote: (note: NoteRecord) => void;
  onDeleteNote: (noteId: string) => void;
}

function KlantcontactSection({
  pilgrim,
  notes,
  editingSection,
  editData,
  openNoteMenu,
  setEditData,
  onEdit,
  onSave,
  onCancel,
  onNewNote,
  onOpenAttachment,
  onToggleNoteMenu,
  onEditNote,
  onDeleteNote,
}: KlantcontactSectionProps) {
  const translate = useTranslations('pilgrims.detail');
  const locale = useAppLocale();
  const registration_date = pilgrim.created_at
    ? formatDateNumeric(pilgrim.created_at, undefined, locale)
    : '-';
  const lastInteraction =
    notes.length > 0 ? <NoteTimestamp createdAt={notes[0].created_at} /> : translate('values.none');

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-800">{translate('clientContact.title')}</h2>
        <button
          type="button"
          onClick={onNewNote}
          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
        >
          {translate('clientContact.new')}
        </button>
      </div>
      <KlantcontactFields
        pilgrim={pilgrim}
        registration_date={registration_date}
        lastInteraction={lastInteraction}
        editingSection={editingSection}
        editData={editData}
        setEditData={setEditData}
        onEdit={onEdit}
      />
      {editingSection === 'klantcontact' && (
        <SectionSaveControls onSave={onSave} onCancel={onCancel} />
      )}
      <NotesSubsection
        notes={notes}
        openNoteMenu={openNoteMenu}
        onOpenAttachment={onOpenAttachment}
        onToggleNoteMenu={onToggleNoteMenu}
        onEditNote={onEditNote}
        onDeleteNote={onDeleteNote}
      />
    </div>
  );
}

function KlantcontactFields({
  pilgrim,
  registration_date,
  lastInteraction,
  editingSection,
  editData,
  setEditData,
  onEdit,
}: {
  pilgrim: Pilgrim;
  registration_date: string;
  lastInteraction: React.ReactNode;
  editingSection: string | null;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
  onEdit: (section: string) => void;
}) {
  const translate = useTranslations('pilgrims.detail');
  const label = useOptionLabel();
  return (
    <div className="mb-6 grid grid-cols-3 gap-6">
      <DataField label={translate('clientContact.registrationDate')} value={registration_date} />
      <DataField label={translate('clientContact.lastInteraction')} value={lastInteraction} />
      <div>
        <label className="mb-1 block text-lg font-bold text-gray-900">
          {translate('clientContact.preferredMethod')}
        </label>

        {editingSection === 'klantcontact' ? (
          <select
            value={editData.preferred_contact_method ?? ''}
            onChange={(e) => setEditData({ ...editData, preferred_contact_method: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          >
            <option value="">{translate('clientContact.selectPreference')}</option>
            {Object.keys(CONTACT_METHOD_OPTIONS.slugs).map((method) => (
              <option key={method} value={method}>
                {label(CONTACT_METHOD_OPTIONS, method)}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center space-x-2">
            <DataField
              label=""
              value={
                pilgrim.preferred_contact_method
                  ? label(CONTACT_METHOD_OPTIONS, pilgrim.preferred_contact_method)
                  : translate('values.none')
              }
            />
            <EditButton onClick={() => onEdit('klantcontact')} />
          </div>
        )}
      </div>
    </div>
  );
}

function NotesSubsection({
  notes,
  openNoteMenu,
  onOpenAttachment,
  onToggleNoteMenu,
  onEditNote,
  onDeleteNote,
}: {
  notes: NoteRecord[];
  openNoteMenu: string | null;
  onOpenAttachment: (note: NoteRecord) => void;
  onToggleNoteMenu: (noteId: string) => void;
  onEditNote: (note: NoteRecord) => void;
  onDeleteNote: (noteId: string) => void;
}) {
  const translate = useTranslations('pilgrims.detail');
  return (
    <div>
      <SectionTitle title={translate('notes.title')} className="mb-4" />
      {notes.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-gray-500">{translate('notes.empty')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {notes.map((note) => (
            <NoteItem
              key={note.id}
              note={note}
              openNoteMenu={openNoteMenu}
              onOpenAttachment={onOpenAttachment}
              onToggleMenu={onToggleNoteMenu}
              onEditNote={onEditNote}
              onDeleteNote={onDeleteNote}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type PreparedDocumentFile = { file: File; error: null } | { file: null; error: string };

/** Card #605: a Pasfoto is cropped to its centred 200 x 200 JPEG; other types are checked as before. */
async function prepareDocumentFileForType(
  file: File,
  documentType: string | null | undefined,
): Promise<PreparedDocumentFile> {
  if (isPassportPhotoType(normalizeDocumentType(documentType))) {
    return centeredPassportPhoto(file);
  }
  const validationError = validateDocumentFile(file);
  return validationError ? { file: null, error: validationError } : { file, error: null };
}

function validateDocumentFile(file: File): string | null {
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
    return 'Alleen PDF, afbeeldingen, Word en Excel bestanden zijn toegestaan';
  }

  return validateUploadSize(file);
}

interface AccountSectionProps {
  pilgrim: Pilgrim;
  pilgrimUser: PilgrimUser | null;
}

function AccountSection({ pilgrim, pilgrimUser }: AccountSectionProps) {
  const translate = useTranslations('pilgrims.detail');
  const translateOrganization = useTranslations(ORGANIZATION_LABEL_NAMESPACE);
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <SectionTitle title={translate('account.title')} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <DataField
          label={translate('account.status')}
          value={
            <span
              className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${getStatusColor(pilgrimUser?.status || '')}`}
            >
              {getStatusDisplayText(pilgrimUser?.status, translateOrganization)}
            </span>
          }
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-500">
            {translate('account.documentVerification')}
          </label>
          <div className="block text-base font-medium break-words text-gray-900">
            <DocumentStatusSelect
              pilgrimId={pilgrim.id}
              currentStatus={pilgrim.document_verification_status}
            />
          </div>
        </div>
        <DataField
          label={translate('account.appVersion')}
          value={pilgrim.app_version?.trim() || translate('account.appNotOpened')}
        />
      </div>
    </div>
  );
}

interface BeheerSectionProps {
  pilgrim: Pilgrim;
  pilgrimUser: PilgrimUser | null;
  saving: boolean;
  access: PilgrimAccess;
  dependentInfo: PilgrimDependentInfo | null;
  makeIndependentMessage: { type: 'success' | 'error'; message: string } | null;
  onResetPassword: () => void;
  onStatusToggle: () => void;
  onDeleteClick: () => void;
  onMakeIndependent: () => void;
}

type StatusMessage = { type: 'success' | 'error'; message: string };

function ActionMessageBanner({ message }: { message: StatusMessage | null }) {
  if (!message) {
    return null;
  }
  const colorClasses =
    message.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';
  // A success can name the pilgrim or an address; an error stays readable.
  return (
    <div
      className={`mb-4 rounded-lg p-3 ${colorClasses}`}
      data-ph-mask={message.type === 'success' || undefined}
    >
      {message.message}
    </div>
  );
}

/** Why the pilgrim cannot get into the app; null when there is access (card #826). */
function useNoAccessReason(access: PilgrimAccess): string | null {
  const translate = useTranslations('pilgrims.appStatus');
  const locale = useAppLocale();
  if (access.hasAccess) {
    return null;
  }
  return access.blocking
    ? noAccessLabel(access.blocking, translate, locale)
    : translate('noTripWithAccess');
}

function TooltipText({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 hidden w-52 -translate-x-1/2 rounded bg-gray-800 px-2 py-1 text-center text-xs text-white group-hover:block">
      {children}
    </span>
  );
}

interface StatusToggleButtonProps {
  pilgrimUser: PilgrimUser | null;
  saving: boolean;
  access: PilgrimAccess;
  onStatusToggle: () => void;
}

function StatusToggleButton({
  pilgrimUser,
  saving,
  access,
  onStatusToggle,
}: StatusToggleButtonProps) {
  const translate = useTranslations('pilgrims.detail');
  const noAccessReason = useNoAccessReason(access);
  const isInactive = Boolean(pilgrimUser && pilgrimUser.status !== 'active');
  const disabled = saving || !pilgrimUser || (isInactive && !access.canSwitchOn);
  const showTooltip = isInactive && !access.canSwitchOn;

  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={onStatusToggle}
        disabled={disabled}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {getActivateDeactivateLabel(pilgrimUser, saving, translate)}
      </button>
      {showTooltip && <TooltipText>{noAccessReason}</TooltipText>}
    </span>
  );
}

function BeheerSection({
  pilgrim,
  pilgrimUser,
  saving,
  access,
  dependentInfo,
  makeIndependentMessage,
  onResetPassword,
  onStatusToggle,
  onDeleteClick,
  onMakeIndependent,
}: BeheerSectionProps) {
  const translate = useTranslations('pilgrims.detail');
  const resetDisabled = !pilgrim?.auth_user_id;
  const noAccessReason = useNoAccessReason(access);

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle title={translate('management.title')} className="mb-4" />
      <ActionMessageBanner message={makeIndependentMessage} />
      <OwnAppSignInNotice organizationId={pilgrim.organization_id} className="mb-4" />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onResetPassword}
          disabled={resetDisabled}
          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          title={getPasswordResetButtonTitle(pilgrim, translate)}
        >
          {translate('management.resetPassword')}
        </button>
        <AccountActivationResendButton
          userId={pilgrimUser?.id ?? null}
          organizationId={pilgrim.organization_id}
          disabledReason={noAccessReason}
        />
        <StatusToggleButton
          pilgrimUser={pilgrimUser}
          saving={saving}
          access={access}
          onStatusToggle={onStatusToggle}
        />
        {dependentInfo && (
          <button
            type="button"
            onClick={onMakeIndependent}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
            title={translate('management.makeIndependentHint')}
          >
            {translate('management.makeIndependent')}
          </button>
        )}
        <button
          type="button"
          onClick={onDeleteClick}
          className="rounded bg-red-600 px-4 py-2 text-sm text-white transition-colors hover:bg-red-700"
        >
          {translate('management.delete')}
        </button>
      </div>
    </div>
  );
}

function AttachmentItem({ url, index }: { url: string; index: number }) {
  const translate = useTranslations('pilgrims.detail');
  const isImage = /(\.png|\.jpg|\.jpeg|\.gif)$/i.test(url);
  return (
    <div className="ph-no-capture flex items-center justify-between rounded-lg border px-4 py-3">
      <div className="flex items-center gap-3">
        {isImage ? (
          <Image
            src={url}
            alt={translate('attachments.alt', { number: index + 1 })}
            width={40}
            height={40}
            className="rounded object-cover"
            unoptimized
          />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded bg-gray-100 text-sm text-gray-500">
            PDF
          </div>
        )}
        <a href={url} target="_blank" rel="noreferrer" className="text-yellow-500 underline">
          {translate('attachments.open')}
        </a>
      </div>
      <a
        href={url}
        download
        className="rounded-lg bg-yellow-400 px-4 py-2 font-bold text-white transition-colors hover:bg-yellow-500"
      >
        {translate('attachments.download')}
      </a>
    </div>
  );
}

function AttachmentModalContent({ note }: { note: NoteRecord | null }) {
  const translate = useTranslations('pilgrims.detail');
  if (!note || !Array.isArray(note.attachment_urls) || note.attachment_urls.length === 0) {
    return <p className="text-gray-500">{translate('attachments.none')}</p>;
  }
  return (
    <div className="space-y-3">
      {note.attachment_urls.map((url: string, idx: number) => (
        <AttachmentItem key={idx} url={url} index={idx} />
      ))}
    </div>
  );
}

function MailLogSectionGuard({ pilgrim, user }: { pilgrim: Pilgrim; user: User | null }) {
  if (!pilgrim.email || !user?.organization_id) {
    return null;
  }
  return <MailLogSection email={pilgrim.email} organizationId={user.organization_id} />;
}

function toRecordArray<T>(data: unknown): T[] {
  return (data as T[] | undefined) ?? [];
}

function hasPilgrimUserLink(pilgrim: Pilgrim | null): boolean {
  return Boolean(pilgrim?.auth_user_id) && Boolean(pilgrim?.organization_id);
}

/** Main booker's full name for the dependent being made independent, or null when unknown. */
function buildMainBookerName(dependentInfo: PilgrimDependentInfo | null): string | null {
  if (!dependentInfo?.mainBooker) {
    return null;
  }
  return `${dependentInfo.mainBooker.first_name} ${dependentInfo.mainBooker.last_name}`;
}

/**
 * Caches every read the pilgrim detail page needs (via the shared usePilgrims
 * hooks plus two inline queries for reads with no dedicated hook). Keeps the
 * page component itself small; redirect/mutation logic stays in the page.
 */
function usePilgrimDetailData(pilgrimId: string | null) {
  const pilgrimIdParam = pilgrimId ?? undefined;

  const pilgrimQuery = usePilgrim(pilgrimIdParam);
  const pilgrim = pilgrimQuery.data ?? null;

  const pilgrimUserQuery = useQuery({
    queryKey: [...queryKeys.pilgrims.detail(pilgrimIdParam ?? ''), 'user'] as const,
    queryFn: () => fetchPilgrimUser(pilgrim as Pilgrim),
    enabled: hasPilgrimUserLink(pilgrim),
    staleTime: staleTimes.standard,
  });

  const bookingsQuery = usePilgrimBookings(pilgrimIdParam);
  const travelsQuery = usePilgrimTrips(pilgrimIdParam);
  const relationshipsQuery = usePilgrimRelationships(pilgrimIdParam);
  const notesQuery = usePilgrimNotes(pilgrimIdParam);
  const documentsQuery = usePilgrimDocuments(pilgrimIdParam);
  const dependentInfoQuery = usePilgrimDependentInfo(pilgrimIdParam);

  const appStatusesQuery = useQuery({
    queryKey: [...queryKeys.pilgrims.detail(pilgrimIdParam ?? ''), 'app-statuses'] as const,
    queryFn: () => getPilgrimAppStatuses(pilgrimId as string),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });

  return {
    pilgrim,
    pilgrimUser: (pilgrimUserQuery.data as PilgrimUser | null) ?? null,
    bookings: toRecordArray<BookingRecord>(bookingsQuery.data),
    travels: toRecordArray<TravelRecord>(travelsQuery.data),
    relatedPilgrims: toRecordArray<RelatedPilgrimRecord>(relationshipsQuery.data),
    notes: toRecordArray<NoteRecord>(notesQuery.data),
    documents: toRecordArray<DocumentRecord>(documentsQuery.data),
    dependentInfo: (dependentInfoQuery.data as PilgrimDependentInfo | null) ?? null,
    appStatuses: appStatusesQuery.data ?? NO_APP_STATUSES,
    isPilgrimPending: pilgrimQuery.isPending,
    isDocumentsPending: documentsQuery.isPending,
  };
}

type MakeIndependentSaveInput = { email: string; mobile: string; countryCode: string };

/**
 * Owns the "Gebruikersaccount aanmaken" modal's open state, success banner and save
 * call so the page component's wiring for this one flow stays out of the
 * main function body.
 */
function useMakeIndependentFlow(pilgrimId: string | null) {
  const translate = useTranslations('pilgrims.detail');
  const makeIndependentMutation = useMakePilgrimIndependent();
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState<StatusMessage | null>(null);

  const onSave = async (input: MakeIndependentSaveInput) => {
    if (!pilgrimId) {
      return { success: false, message: translate('errors.generic') };
    }
    try {
      const result = await makeIndependentMutation.mutateAsync({ pilgrimId, ...input });
      if (result.success) {
        setMessage({ type: 'success', message: result.message });
      }
      return result;
    } catch {
      return { success: false, message: translate('errors.generic') };
    }
  };

  return {
    isOpen,
    message,
    onOpen: () => setIsOpen(true),
    onClose: () => setIsOpen(false),
    onSave,
  };
}

function PelgrimProfielContent({ params }: { params: Promise<{ id: string }> }) {
  const translate = useTranslations('pilgrims.detail');
  const isolate = useLeftToRight();
  const translateCommon = useTranslations('common');
  const translateMessages = useTranslations('pilgrims.messages');
  const translatePhotoMessages = useTranslations('pilgrims.passportPhoto.messages');
  const showMessage = (message: string) =>
    translatePassportPhotoMessage(
      translatePilgrimMessage(message, translateMessages),
      translatePhotoMessages,
    );
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Pilgrim>>({});
  const [hasSeededEditData, setHasSeededEditData] = useState(false);
  const [pilgrimId, setPilgrimId] = useState<string | null>(null);
  const [uploadedVisaDocumentId, setUploadedVisaDocumentId] = useState<string | null>(null);
  const [backgroundUploadStatus, setBackgroundUploadStatus] = useState<
    'idle' | 'uploading' | 'error'
  >('idle');
  const [editingRelationship, setEditingRelationship] = useState<string | null>(null);
  const [relationshipValue, setRelationshipValue] = useState<string>('');
  const [showNoteCreateModal, setShowNoteCreateModal] = useState(false);
  const [showNoteEditModal, setShowNoteEditModal] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteRecord | null>(null);
  const [openNoteMenu, setOpenNoteMenu] = useState<string | null>(null);
  const [showNoteDeleteModal, setShowNoteDeleteModal] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [passportUpdateMessage, setPassportUpdateMessage] = useState<{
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
  const [overwritingDocument, setOverwritingDocument] = useState<string | null>(null);
  const [deletingDocument, setDeletingDocument] = useState<string | null>(null);

  useEffect(() => {
    const unwrapParams = async () => {
      const { id } = await params;
      setPilgrimId(id);
    };
    unwrapParams();
  }, [params]);

  const queryClient = useQueryClient();

  const { data: currentUser, isPending: isCurrentUserPending } = useCurrentUser();
  const user = (currentUser as User | null) ?? null;

  const {
    pilgrim,
    pilgrimUser,
    bookings,
    travels,
    relatedPilgrims,
    notes,
    documents,
    dependentInfo,
    appStatuses,
    isPilgrimPending,
    isDocumentsPending,
  } = usePilgrimDetailData(pilgrimId);

  const access = pilgrimAccessOf(appStatuses);
  const showResendPassportLink = hasInsufficientPassportForFutureTrips(
    travels,
    pilgrim?.passport_expiry_date ?? null,
  );

  const updatePilgrimMutation = useUpdatePilgrim();
  const deletePilgrimMutation = useDeletePilgrim();
  const updateRelationshipMutation = useUpdatePilgrimRelationship();
  const createNoteMutation = useCreatePilgrimNote();
  const updateNoteMutation = useUpdatePilgrimNote();
  const deleteNoteMutation = useDeletePilgrimNote();
  const updateUserStatusMutation = useUpdatePilgrimUserStatus();
  const resendPassportUpdateLinkMutation = useResendPassportUpdateLink();
  const passwordReset = useStaffPasswordReset(
    pilgrimId ? { table: 'pilgrims', id: pilgrimId } : null,
  );
  const overwriteDocumentMutation = useOverwritePilgrimDocument();
  const deleteDocumentMutation = useDeletePilgrimDocument();
  const makeIndependentFlow = useMakeIndependentFlow(pilgrimId);

  const photoUploadMutation = useMutation({
    mutationFn: (vars: { pilgrimId: string; file: File }) =>
      uploadPilgrimPhoto({ ...vars, failedMessage: translate('errors.uploadFailed') }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root }),
  });
  const documentUploadMutation = useMutation({
    mutationFn: (uploadParams: Omit<UploadDocumentParams, 'failedMessage'>) =>
      uploadDocumentToApi({ ...uploadParams, failedMessage: translate('errors.uploadFailed') }),
    onSuccess: (_data, uploadParams) =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.pilgrims.documents(uploadParams.pilgrimId),
      }),
  });

  const loading = isCurrentUserPending || isPilgrimPending;
  const saving = updateUserStatusMutation.isPending;
  const uploadingPhoto = photoUploadMutation.isPending;
  const uploadingDocument = documentUploadMutation.isPending;
  const isResendingPassportLink = resendPassportUpdateLinkMutation.isPending;

  useDashboardGuard();
  const sessionGuard = useSessionGuard({
    values: { editingSection, editData },
    restore: (draft) => {
      setEditingSection(draft.editingSection);
      setEditData(draft.editData);
    },
    isDirty: editingSection !== null,
  });

  // Seed the edit buffer once from the first successful load (does not clobber
  // in-progress edits on later background refetches).
  useEffect(() => {
    if (pilgrim && !hasSeededEditData) {
      setEditData(pilgrim);
      setHasSeededEditData(true);
    }
  }, [pilgrim, hasSeededEditData]);

  const refetchPilgrim = useCallback(() => {
    if (pilgrimId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.detail(pilgrimId) });
    }
  }, [queryClient, pilgrimId]);

  useBackgroundUploadPolling({
    pilgrimId,
    pilgrimPhotoUrl: pilgrim?.profile_photo_url,
    refetchPilgrim,
    setBackgroundUploadStatus,
  });

  const handleEditSection = (section: string) => {
    setEditingSection(section);
    setEditData(pilgrim || {});
  };

  const handleSaveSection = async () => {
    if (!pilgrim) {
      return;
    }
    if (!(await sessionGuard.ensureSession())) {
      return;
    }

    try {
      const { fields: updateData, errors } = normalizePilgrimContactFields({ ...editData });
      delete updateData.email;
      delete updateData.auth_user_id;
      const contactError = firstContactError(errors);
      if (contactError) {
        setError(showMessage(contactError));
        return;
      }

      await updatePilgrimMutation.mutateAsync({
        pilgrimId: pilgrim.id,
        data: updateData,
        mainSpokenLanguage: changedMainSpokenLanguage(pilgrim, editData),
      });
      setEditingSection(null);
    } catch (err: unknown) {
      if (isUnauthorizedFailure(err)) {
        sessionGuard.handleSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : translate('errors.save'));
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    setEditData(pilgrim || {});
  };

  const handleEditRelationship = (relatedPilgrim: RelatedPilgrimRecord) => {
    setEditingRelationship(`${relatedPilgrim.id}-${relatedPilgrim.trip_id}`);
    setRelationshipValue(relatedPilgrim.relatie);
  };

  const handleSaveRelationship = async (relatedPilgrim: RelatedPilgrimRecord) => {
    if (!pilgrimId) {
      return;
    }

    try {
      await updateRelationshipMutation.mutateAsync({
        pilgrimId,
        relatedPilgrimId: relatedPilgrim.id,
        tripId: relatedPilgrim.trip_id,
        relationshipType: relationshipValue,
      });

      setEditingRelationship(null);
      setRelationshipValue('');
    } catch {
      setError(translate('errors.relationUpdate'));
    }
  };

  const handleCancelRelationshipEdit = () => {
    setEditingRelationship(null);
    setRelationshipValue('');
  };

  const handleCreateNote = async (noteData: CreateNoteData) => {
    if (!pilgrimId || !user) {
      return;
    }

    try {
      await createNoteMutation.mutateAsync({ pilgrimId, userId: user.id, noteData });
      setShowNoteCreateModal(false);
    } catch {
      setError(translate('errors.noteCreate'));
    }
  };

  const handleSaveNoteEdit = useCallback(
    async (noteId: string, data: unknown) => {
      if (!pilgrimId) {
        return;
      }
      await updateNoteMutation.mutateAsync({ pilgrimId, noteId, data });
      setShowNoteEditModal(false);
    },
    [pilgrimId, updateNoteMutation],
  );

  const handleDeleteNoteConfirm = useCallback(async () => {
    if (noteToDelete && pilgrimId) {
      try {
        await deleteNoteMutation.mutateAsync({ pilgrimId, noteId: noteToDelete });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : translate('errors.noteDelete'));
      }
    }
    setShowNoteDeleteModal(false);
    setNoteToDelete(null);
  }, [noteToDelete, pilgrimId, deleteNoteMutation, translate]);

  const handleDeleteClick = () => {
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!pilgrim) {
      return;
    }

    try {
      await deletePilgrimMutation.mutateAsync(pilgrim.id);
      router.push('/dashboard/organisator/pelgrims');
    } catch (err: unknown) {
      setShowDeleteModal(false);
      setError(err instanceof Error ? err.message : translate('errors.pilgrimDelete'));
    }
  };

  const handleStatusToggle = async () => {
    if (!pilgrimUser) {
      return;
    }

    try {
      setError(null);

      const currentStatus = pilgrimUser.status || 'active';
      const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
      if (!confirmSharedStatusChange(pilgrimUser.role, translate('appOrganizerStatusConfirm'))) {
        return;
      }

      const result = await updateUserStatusMutation.mutateAsync({
        userId: pilgrimUser.id,
        status: newStatus,
      });

      if (!result.success) {
        setError(result.message);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : translate('errors.statusUpdate'));
    }
  };

  const handleResendPassportUpdateLink = async () => {
    if (!pilgrimId) {
      return;
    }

    setPassportUpdateMessage(null);

    try {
      const result = await resendPassportUpdateLinkMutation.mutateAsync(pilgrimId);

      if (result.success) {
        setPassportUpdateMessage({ type: 'success', message: result.message });
      } else {
        setPassportUpdateMessage({ type: 'error', message: result.message });
      }
    } catch {
      setPassportUpdateMessage({ type: 'error', message: translate('errors.generic') });
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !pilgrim) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      setError(translate('errors.onlyImages'));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError(translate('errors.photoTooLarge'));
      return;
    }

    try {
      setError(null);

      const photoUrl = await photoUploadMutation.mutateAsync({ pilgrimId: pilgrim.id, file });
      setEditData((prev) => ({ ...prev, profile_photo_url: photoUrl }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : translate('errors.photoUpload'));
    }
  };

  const handleDocumentUpload = async ({
    documentName,
    documentType,
    file: pickedFile,
  }: DocumentUploadInput): Promise<string | null> => {
    if (!pilgrim) {
      return translate('documents.uploadFailed');
    }
    const picked = await tryPrepareUploadFile(pickedFile);
    if (!picked.file) {
      return showMessage(picked.error);
    }
    const { file, error: preparationError } = await prepareDocumentFileForType(
      picked.file,
      documentType,
    );
    if (!file) {
      return showMessage(preparationError);
    }

    try {
      // The mutation invalidates the documents query on success, so the UI
      // only shows documents that actually persisted (no optimistic append).
      const uploadedDocumentId = await documentUploadMutation.mutateAsync({
        pilgrimId: pilgrim.id,
        file,
        documentName,
        documentType,
      });
      setUploadedVisaDocumentId(getVisaDocumentIdToPrompt(documentType, uploadedDocumentId));
      setShowDocumentUpload(false);
      return null;
    } catch (err: unknown) {
      return err instanceof Error ? showMessage(err.message) : translate('documents.uploadFailed');
    }
  };

  const handleDocumentOverwrite = async (
    documentId: string,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const picked = await pickPreparedFile(event.target, (message) =>
      setError(showMessage(message)),
    );
    if (!picked || !pilgrim) {
      return;
    }

    const existingType = documents.find((doc) => doc.id === documentId)?.document_type;
    const { file, error: preparationError } = await prepareDocumentFileForType(
      picked,
      existingType,
    );
    if (!file) {
      setError(showMessage(preparationError));
      return;
    }

    try {
      setOverwritingDocument(documentId);
      setError(null);

      await overwriteDocumentMutation.mutateAsync({ pilgrimId: pilgrim.id, documentId, file });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : translate('errors.documentOverwrite'));
    } finally {
      setOverwritingDocument(null);
    }
  };

  const handleDeleteDocument = async (documentId: string) => {
    if (!confirm(translate('confirmDeleteDocument'))) {
      return;
    }

    if (!pilgrim) {
      return;
    }

    try {
      setDeletingDocument(documentId);
      setError(null);

      await deleteDocumentMutation.mutateAsync({ pilgrimId: pilgrim.id, documentId });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : translate('errors.documentDelete'));
    } finally {
      setDeletingDocument(null);
    }
  };

  const handleOpenAttachment = (note: NoteRecord) => {
    setEditingNote(note);
    setShowAttachmentModal(true);
  };

  const handleToggleNoteMenu = (noteId: string) => {
    setOpenNoteMenu(openNoteMenu === noteId ? null : noteId);
  };

  const handleEditNote = (note: NoteRecord) => {
    setEditingNote(note);
    setShowNoteEditModal(true);
    setOpenNoteMenu(null);
  };

  const handleDeleteNote = (noteId: string) => {
    setNoteToDelete(noteId);
    setShowNoteDeleteModal(true);
    setOpenNoteMenu(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="pelgrims" />
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex h-64 items-center justify-center">
            <div className="text-lg text-gray-600">{translateCommon('status.loading')}</div>
          </div>
        </div>
      </div>
    );
  }

  if (!pilgrim) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="pelgrims" />
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">{translate('notFound.title')}</h1>
            <p className="mt-2 text-gray-600">{translate('notFound.message')}</p>
            <button
              type="button"
              onClick={() => router.push('/dashboard/organisator/pelgrims')}
              className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
            >
              {translate('notFound.back')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pilgrimName = `${pilgrim.first_name} ${pilgrim.last_name}`;
  const mainBookerName = buildMainBookerName(dependentInfo);

  return (
    // Card #667: a pilgrim's personal, passport and visa data stay masked in a replay.
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="pelgrims" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle isPersonal title={`${pilgrim.first_name} ${pilgrim.last_name}`} />
        </div>

        <DependentPilgrimNotice dependentInfo={dependentInfo} />

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        <BackgroundUploadErrorBanner
          show={backgroundUploadStatus === 'error'}
          onRetry={() => {
            handleEditSection('persoonsgegevens');
            if (pilgrimId) {
              clearPilgrimPhotoUpload(pilgrimId);
              setBackgroundUploadStatus('idle');
            }
          }}
        />

        <div className="space-y-6">
          {/* Personal Information */}
          <PersoonsgegevensSection
            pilgrim={pilgrim}
            editingSection={editingSection}
            editData={editData}
            setEditData={setEditData}
            onEdit={handleEditSection}
            onSave={handleSaveSection}
            onCancel={handleCancelEdit}
            uploadingPhoto={uploadingPhoto}
            backgroundUploadStatus={backgroundUploadStatus}
            onPhotoUpload={handlePhotoUpload}
          />

          {/* Contact Information */}
          <ContactgegevensSection
            pilgrim={pilgrim}
            editingSection={editingSection}
            editData={editData}
            setEditData={setEditData}
            onEdit={handleEditSection}
            onSave={handleSaveSection}
            onCancel={handleCancelEdit}
          />

          {/* Emergency Contact */}
          <NoodcontactSection
            pilgrim={pilgrim}
            editingSection={editingSection}
            editData={editData}
            setEditData={setEditData}
            onEdit={handleEditSection}
            onSave={handleSaveSection}
            onCancel={handleCancelEdit}
          />

          {/* Travel Documents */}
          <ReisdocumentenSection
            pilgrim={pilgrim}
            editingSection={editingSection}
            editData={editData}
            setEditData={setEditData}
            onEdit={handleEditSection}
            onSave={handleSaveSection}
            onCancel={handleCancelEdit}
            showResendPassportLink={showResendPassportLink}
            isResendingPassportLink={isResendingPassportLink}
            passportUpdateMessage={passportUpdateMessage}
            onResendPassportLink={() => void handleResendPassportUpdateLink()}
          />

          {/* Visums */}
          <PilgrimVisasSection
            pilgrimId={pilgrim.id}
            uploadedVisaDocumentId={uploadedVisaDocumentId}
            onDismissUploadPrompt={() => setUploadedVisaDocumentId(null)}
          />

          {/* Documenten Section */}
          <div>
            <DocumentenSection
              documents={documents}
              documentsLoading={isDocumentsPending}
              showDocumentUpload={showDocumentUpload}
              uploadingDocument={uploadingDocument}
              overwritingDocument={overwritingDocument}
              deletingDocument={deletingDocument}
              onToggleUploadForm={() => setShowDocumentUpload(!showDocumentUpload)}
              onDocumentOverwrite={(id, e) => void handleDocumentOverwrite(id, e)}
              onDeleteDocument={(id) => void handleDeleteDocument(id)}
              onUploadDocument={handleDocumentUpload}
            />
          </div>

          {/* Medical and Special Needs */}
          <MedischSection
            pilgrim={pilgrim}
            editingSection={editingSection}
            editData={editData}
            setEditData={setEditData}
            onEdit={handleEditSection}
            onSave={handleSaveSection}
            onCancel={handleCancelEdit}
          />

          {/* Boekingen Section */}
          <BoekingenSection
            pilgrimId={pilgrim.id}
            bookings={bookings}
            onNavigate={(id) => router.push(`/dashboard/organisator/boekingen/${id}`)}
          />

          {/* Reizen Section */}
          <ReizenSection
            travels={travels}
            appStatuses={appStatuses}
            onNavigate={(id) => router.push(`/dashboard/organisator/reizen/${id}`)}
          />

          {/* Relatie tot andere pelgrims Section */}
          <RelatedPilgrimsSection
            relatedPilgrims={relatedPilgrims}
            editingRelationship={editingRelationship}
            relationshipValue={relationshipValue}
            onSetRelationshipValue={setRelationshipValue}
            onEditRelationship={handleEditRelationship}
            onSaveRelationship={(pilgrim) => void handleSaveRelationship(pilgrim)}
            onCancelRelationshipEdit={handleCancelRelationshipEdit}
            onNavigateToPilgrim={(id) => router.push(`/dashboard/organisator/pelgrims/${id}`)}
          />

          {/* Klantcontact Section */}
          <KlantcontactSection
            pilgrim={pilgrim}
            notes={notes}
            editingSection={editingSection}
            editData={editData}
            openNoteMenu={openNoteMenu}
            setEditData={setEditData}
            onEdit={handleEditSection}
            onSave={handleSaveSection}
            onCancel={handleCancelEdit}
            onNewNote={() => setShowNoteCreateModal(true)}
            onOpenAttachment={handleOpenAttachment}
            onToggleNoteMenu={handleToggleNoteMenu}
            onEditNote={handleEditNote}
            onDeleteNote={handleDeleteNote}
          />

          {/* Mail Log Section */}
          <MailLogSectionGuard pilgrim={pilgrim} user={user} />

          {/* Account Information */}
          <AccountSection pilgrim={pilgrim} pilgrimUser={pilgrimUser} />

          {/* Management Actions */}
          <BeheerSection
            pilgrim={pilgrim}
            pilgrimUser={pilgrimUser}
            saving={saving}
            access={access}
            dependentInfo={dependentInfo}
            makeIndependentMessage={makeIndependentFlow.message}
            onResetPassword={passwordReset.open}
            onStatusToggle={() => void handleStatusToggle()}
            onDeleteClick={handleDeleteClick}
            onMakeIndependent={makeIndependentFlow.onOpen}
          />
        </div>
      </PageContainer>

      <StaffPasswordResetModal
        reset={passwordReset}
        personLabel={translate('deleteModal.person')}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={() => void handleDeleteConfirm()}
        title={translate('management.delete')}
        message={translate('deleteModal.message', {
          name: isolate(pilgrimName),
          word: translate('deleteModal.word'),
        })}
        confirmButtonText={translate('deleteModal.confirm')}
        cancelButtonText={translate('deleteModal.cancel')}
        requireTextInput={true}
        confirmationText={translate('deleteModal.word')}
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
        onSave={handleSaveNoteEdit}
        note={editingNote}
      />
      <MakeIndependentModal
        isOpen={makeIndependentFlow.isOpen}
        onClose={makeIndependentFlow.onClose}
        pilgrimName={pilgrimName}
        mainBookerName={mainBookerName}
        onSave={makeIndependentFlow.onSave}
      />
      <StandardModal
        isOpen={showAttachmentModal}
        title={translate('attachments.title')}
        onClose={() => setShowAttachmentModal(false)}
        showCloseButton={true}
        maxWidth="xl"
      >
        <AttachmentModalContent note={editingNote} />
      </StandardModal>
      <ConfirmationModal
        isOpen={showNoteDeleteModal}
        onCancel={() => setShowNoteDeleteModal(false)}
        onConfirm={() => void handleDeleteNoteConfirm()}
        title={translate('noteDeleteModal.title')}
        message={translate('noteDeleteModal.message')}
        confirmButtonText={translate('deleteModal.confirm')}
        cancelButtonText={translate('deleteModal.cancel')}
      />
    </div>
  );
}

export default function PelgrimProfielPage({ params }: { params: Promise<{ id: string }> }) {
  const translate = useTranslations('pilgrims.detail');
  const { id } = use(params);
  if (!isUuid(id)) {
    return (
      <RecordNotFound
        currentPage="pelgrims"
        title={translate('notFound.title')}
        message={translate('notFound.message')}
        backLabel={translate('notFound.back')}
        backHref="/dashboard/organisator/pelgrims"
      />
    );
  }
  return <PelgrimProfielContent params={params} />;
}
