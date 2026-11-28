'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { computeWindowStatus } from '@/lib/actions/pilgrims';
import { isUnauthorizedFailure } from '@/lib/auth/session-guard';
import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import { centeredPassportPhoto } from '@/lib/passport-photo/centered-passport-photo';
import {
  documentTypeLabel,
  normalizeDocumentType,
  PILGRIM_DOCUMENT_TYPE_OPTIONS,
} from '@/lib/passport-photo/document-types';
import { isPassportPhotoType } from '@/lib/passport-photo/passport-photo-rules';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import {
  clearPilgrimPhotoUpload,
  getPilgrimPhotoUploadStatus,
} from '@/lib/services/upload/pilgrim-upload-tracker';
import { supabase } from '@/lib/supabase/client';
import { readUploadErrorMessage } from '@/lib/utils/backend-error-message';
import { formatDateTimeNumeric } from '@/lib/utils/date-time';
import { formatDateNumericDutch } from '@/lib/utils/date-utils';
import { findFutureTripsWithInsufficientPassport } from '@/lib/utils/passport-validity';
import { entityStatusLabel, paymentStatusLabel } from '@/lib/utils/payment-labels';
import { formatPhoneForDisplay } from '@/lib/utils/phone';
import { firstContactError, normalizePilgrimContactFields } from '@/lib/utils/pilgrim-contact';
import {
  DOCUMENT_UPLOAD_HINT,
  pickPreparedFile,
  validateUploadSize,
} from '@/lib/utils/prepare-upload-file';
import { isUuid } from '@/lib/utils/uuid';
import { VISA_DOCUMENT_TYPE } from '@/lib/visa/visa-labels';
import RecordNotFound from '@/components/dashboard/RecordNotFound';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';
import DataField from '@/components/forms/DataField';
import DocumentStatusSelect from '@/components/forms/DocumentStatusSelect';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import MakeIndependentModal from '@/components/modals/MakeIndependentModal';
import NoteCreateModal from '@/components/modals/NoteCreateModal';
import NoteEditModal from '@/components/modals/NoteEditModal';
import StandardModal from '@/components/modals/StandardModal';
import MailLogSection from '@/components/pilgrim/MailLogSection';
import EditButton from '@/components/ui/EditButton';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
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
  useReinvitePilgrim,
  useResendPassportUpdateLink,
  useResetPilgrimPassword,
  useUpdatePilgrim,
  useUpdatePilgrimNote,
  useUpdatePilgrimRelationship,
  useUpdatePilgrimUserStatus,
} from '@/hooks/queries/usePilgrims';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useSessionGuard } from '@/hooks/useSessionGuard';

import PilgrimVisasSection from './PilgrimVisasSection';

import type { PilgrimDependentInfo } from '@/lib/repositories/pilgrim-repository';
import type { Pilgrim, User } from '@/lib/types';

interface PilgrimUser {
  id: string;
  auth_user_id: string;
  status: 'active' | 'inactive' | 'pending';
  last_login?: string;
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
  if (!dependentInfo) {
    return null;
  }

  const mainBookerName = dependentInfo.mainBooker
    ? `${dependentInfo.mainBooker.first_name} ${dependentInfo.mainBooker.last_name}`
    : 'de hoofdboeker';

  return (
    <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
      <p className="text-blue-800">Deze pelgrim reist als afhankelijke van {mainBookerName}.</p>
    </div>
  );
}

function BackgroundUploadErrorBanner({ show, onRetry }: { show: boolean; onRetry: () => void }) {
  if (!show) {
    return null;
  }
  return (
    <div className="mb-6 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">
        De profielfoto kon niet worden geüpload. Bewerk de persoonsgegevens om opnieuw te proberen.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="ml-4 rounded-md bg-red-600 px-3 py-1 text-sm font-medium text-white hover:bg-red-700"
      >
        Opnieuw proberen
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

function getTravelStatusLabel(status: string): string {
  const labels: Record<TravelStatus, string> = {
    on_trip: 'Op reis',
    planned: 'Gepland',
    archived: 'Gearchiveerd',
  };
  return labels[status as TravelStatus] ?? status;
}

interface UploadDocumentParams {
  pilgrimId: string;
  file: File;
  documentName: string;
  documentType: string;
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
    throw new Error(await readUploadErrorMessage(response, 'Upload mislukt'));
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

async function uploadPilgrimPhoto(vars: { pilgrimId: string; file: File }): Promise<string> {
  const formData = new FormData();
  formData.append('file', vars.file);
  formData.append('pilgrimId', vars.pilgrimId);

  const response = await fetch('/api/upload/pilgrim-photo', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await readUploadErrorMessage(response, 'Upload mislukt'));
  }

  const { url } = (await response.json()) as { url: string };
  return url;
}

function resetDocumentForm(): void {
  (document.getElementById('documentName') as HTMLInputElement).value = '';
  (document.getElementById('documentType') as HTMLSelectElement).value = '';
  (document.getElementById('documentFile') as HTMLInputElement).value = '';
}

function getPasswordResetButtonTitle(pilgrim: Pilgrim): string {
  if (!pilgrim.email) {
    return 'Pelgrim heeft geen e-mailadres';
  }
  if (!pilgrim.auth_user_id) {
    return 'Pelgrim heeft geen gekoppeld account';
  }
  return '';
}

function getActivateDeactivateLabel(pilgrimUser: PilgrimUser | null, saving: boolean): string {
  if (saving) {
    return 'Bezig...';
  }
  return pilgrimUser?.status === 'active' ? 'Account deactiveren' : 'Account activeren';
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
  const storedMobile = pilgrim.mobile ?? '';
  const storedCountryCode = pilgrim.country_code ?? DEFAULT_COUNTRY_CODE;

  if (!isEditing) {
    return (
      <DataField label="Mobiel" value={formatMobileWithDialCode(storedCountryCode, storedMobile)} />
    );
  }

  const editingMobile = editData.mobile ?? storedMobile;
  const editingCountryCode = editData.country_code ?? storedCountryCode;

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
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
    return <DataField label={label} value={value} />;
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
    return <DataField label={label} value={value} />;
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
  return (
    <div className="flex space-x-2">
      <button
        type="button"
        onClick={onCancel}
        className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
      >
        Annuleer
      </button>
      <button
        type="button"
        onClick={onSave}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
      >
        Opslaan
      </button>
    </div>
  );
}

const GENDER_OPTIONS: SelectOption[] = [
  { value: '', label: 'Selecteer geslacht' },
  { value: 'male', label: 'Man' },
  { value: 'female', label: 'Vrouw' },
];

const PREFERRED_LANGUAGE_OPTIONS: SelectOption[] = [
  { value: '', label: 'Selecteer voorkeurstaal' },
  { value: 'Nederlands', label: 'Nederlands' },
  { value: 'Arabisch (darija)', label: 'Arabisch (darija)' },
  { value: 'Arabisch(فصحى)', label: 'Arabisch(فصحى)' },
  { value: 'Engels', label: 'Engels' },
];

function formatGender(gender: string | undefined): string {
  if (gender === 'male') {
    return 'Man';
  }
  if (gender === 'female') {
    return 'Vrouw';
  }
  return '-';
}

function ProfilePhotoPlaceholder({ status }: { status: 'idle' | 'uploading' | 'error' }) {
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
        <span className="mt-1 px-2 text-center text-[10px] leading-tight">Upload mislukt</span>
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
          Foto wordt geüpload…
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
  return (
    <div className="flex-shrink-0">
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
            {uploadingPhoto ? 'Uploaden...' : 'Upload'}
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
  const gebDatum = pilgrim.date_of_birth ? formatDateNumericDutch(pilgrim.date_of_birth) : '-';

  return (
    <div className="grid grid-cols-2 gap-4">
      <EditableTextField
        isEditing={isEditing}
        label="Voornaam"
        value={pilgrim.first_name}
        editValue={editData.first_name || ''}
        onChange={(val) => setEditData({ ...editData, first_name: val })}
      />
      <EditableTextField
        isEditing={isEditing}
        label="Achternaam"
        value={pilgrim.last_name}
        editValue={editData.last_name || ''}
        onChange={(val) => setEditData({ ...editData, last_name: val })}
      />
      <EditableSelectField
        isEditing={isEditing}
        label="Geslacht"
        value={formatGender(pilgrim.gender)}
        editValue={editData.gender || ''}
        options={GENDER_OPTIONS}
        onChange={(val) => setEditData({ ...editData, gender: val as 'male' | 'female' })}
      />
      <EditableTextField
        isEditing={isEditing}
        label="Geboortedatum"
        value={gebDatum}
        editValue={editData.date_of_birth || ''}
        inputType="date"
        onChange={(val) => setEditData({ ...editData, date_of_birth: val })}
      />
      <EditableTextField
        isEditing={isEditing}
        label="Nationaliteit"
        value={pilgrim.nationality || '-'}
        editValue={editData.nationality || ''}
        onChange={(val) => setEditData({ ...editData, nationality: val })}
      />
      <EditableSelectField
        isEditing={isEditing}
        label="Voorkeurstaal"
        value={pilgrim.preferred_language || 'Nederlands'}
        editValue={editData.preferred_language || ''}
        options={PREFERRED_LANGUAGE_OPTIONS}
        onChange={(val) => setEditData({ ...editData, preferred_language: val })}
      />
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

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title="Persoonsgegevens" />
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
  if (!isEditing) {
    return <DataField label="E-mailadres" value={email} />;
  }
  return (
    <>
      <label className="mb-1 block text-sm font-medium text-gray-700">E-mailadres</label>
      <input
        type="email"
        value={email || ''}
        disabled
        className="w-full cursor-not-allowed rounded-lg border border-gray-300 bg-gray-100 px-3 py-2 text-gray-500"
        title="E-mailadres kan niet gewijzigd worden"
      />
    </>
  );
}

function ContactFields({ pilgrim, isEditing, editData, setEditData }: ContactFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
      <div className="space-y-4">
        <EmailField email={pilgrim.email} isEditing={isEditing} />
        <EditableTextField
          isEditing={isEditing}
          label="Adres"
          value={pilgrim.address || '-'}
          editValue={editData.address || ''}
          onChange={(val) => setEditData({ ...editData, address: val })}
        />
        <EditableTextField
          isEditing={isEditing}
          label="Stad"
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
          label="Postcode"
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

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title="Contactgegevens" />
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

const NOODCONTACT_RELATIE_OPTIONS: SelectOption[] = [
  { value: '', label: 'Selecteer relatie' },
  { value: 'Familie', label: 'Familie' },
  { value: 'Vriend/Vriendin', label: 'Vriend/Vriendin' },
  { value: 'Anders', label: 'Anders' },
];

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

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title="Noodcontact" />
          {!isEditing && <EditButton onClick={() => onEdit('noodcontact')} />}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <EditableSelectField
          isEditing={isEditing}
          label="Relatie"
          value={pilgrim.emergency_contact_relationship || '-'}
          editValue={editData.emergency_contact_relationship || ''}
          options={NOODCONTACT_RELATIE_OPTIONS}
          onChange={(val) => setEditData({ ...editData, emergency_contact_relationship: val })}
        />
        <EditableTextField
          isEditing={isEditing}
          label="Volledige naam"
          value={pilgrim.emergency_contact_name || '-'}
          editValue={editData.emergency_contact_name || ''}
          onChange={(val) => setEditData({ ...editData, emergency_contact_name: val })}
        />
        <EditableTextField
          isEditing={isEditing}
          label="Mobiel"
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
  const paspoortVervaldatum = pilgrim.passport_expiry_date
    ? formatDateNumericDutch(pilgrim.passport_expiry_date)
    : '-';

  return (
    <div className="grid grid-cols-2 gap-4">
      <EditableTextField
        isEditing={isEditing}
        label="Paspoortnummer"
        value={pilgrim.passport_number || '-'}
        editValue={editData.passport_number || ''}
        onChange={(val) => setEditData({ ...editData, passport_number: val })}
      />
      <EditableTextField
        isEditing={isEditing}
        label="Vervaldatum paspoort"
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
  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={onResend}
        disabled={isSending}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSending ? 'Bezig...' : 'Opnieuw versturen'}
      </button>
      <TooltipText>Stuurt de pelgrim een nieuwe link om het paspoort bij te werken</TooltipText>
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

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title="Reis- en documentinformatie" />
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

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title="Medische en bijzondere behoeften" />
          {!isEditing && <EditButton onClick={() => onEdit('medisch')} />}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
      {isEditing ? (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Medische aandoeningen
            </label>
            <textarea
              value={editData.medical_conditions || ''}
              onChange={(e) => setEditData({ ...editData, medical_conditions: e.target.value })}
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
              <span className="ml-2 text-sm font-medium text-gray-700">Rolstoelgebruik</span>
            </label>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <DataField
            label="Medische aandoeningen"
            value={formatMedicalConditions(pilgrim.medical_conditions)}
          />
          <DataField label="Rolstoelgebruik" value={pilgrim.wheelchair ? 'Ja' : 'Nee'} />
        </div>
      )}
    </div>
  );
}

function getPaymentStatusText(status: string) {
  switch (status) {
    case 'paid':
      return <span className="text-base font-medium text-gray-900">Betaald</span>;
    case 'deposit_paid':
      return <span className="text-base font-medium text-orange-600">Aanbetaald</span>;
    case 'unpaid':
    case 'awaiting_payment':
      return <span className="text-base font-medium text-red-600">Niet betaald</span>;
    default:
      return (
        <span className="text-base font-medium text-gray-700">{paymentStatusLabel(status)}</span>
      );
  }
}

function getBookingStatusText(status: string) {
  switch (status) {
    case 'confirmed':
      return <span className="text-base text-gray-900">Bevestigd</span>;
    case 'cancelled':
      return <span className="text-base text-gray-900">Geannuleerd</span>;
    case 'pending':
      return <span className="text-base font-medium text-orange-600">In behandeling</span>;
    default:
      return <span className="text-base text-gray-900">{paymentStatusLabel(status)}</span>;
  }
}

function formatDate(dateString: string): string {
  if (!dateString) {
    return '-';
  }
  return formatDateNumericDutch(dateString);
}

function formatDateTime(dateString: string): string {
  if (!dateString) {
    return '-';
  }
  return formatDateTimeNumeric(dateString) || '-';
}

function getStatusColor(status: string): string {
  return status?.toLowerCase() === 'active'
    ? 'text-green-600 bg-green-100'
    : 'text-red-600 bg-red-100';
}

function getStatusDisplayText(status: string | undefined): string {
  if (!status) {
    return '-';
  }
  return entityStatusLabel(status);
}

function parseMedicalConditionsJson(trimmed: string): string {
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.length > 0 ? (parsed as string[]).join(', ') : 'Geen';
    }
  } catch {
    // Not valid JSON, fall through
  }
  return trimmed || 'Geen';
}

function formatMedicalConditions(value: string | string[] | null | undefined): string {
  if (!value) {
    return 'Geen';
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : 'Geen';
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      return parseMedicalConditionsJson(trimmed);
    }
    return trimmed || 'Geen';
  }
  return 'Geen';
}

function BoekingenSection({
  bookings,
  onNavigate,
}: {
  bookings: BookingRecord[];
  onNavigate: (id: string) => void;
}) {
  return (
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
                <td colSpan={6} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                  Geen boekingen gevonden.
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
                    {formatDate(booking.created_at)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {booking.booking_number}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <span className="underline">{booking.trip?.trip_name || 'Onbekend'}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {getBookingStatusText(booking.booking_status)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {getPaymentStatusText(booking.payment_status)}
                  </td>
                  <td className="px-6 py-4 text-right font-medium whitespace-nowrap">
                    <button type="button" className="text-yellow-400 hover:text-yellow-600">
                      <Image src="/icons/Arrow_icon.png" alt="Navigate" width={40} height={40} />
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

function ReizenSection({
  travels,
  onNavigate,
}: {
  travels: TravelRecord[];
  onNavigate: (id: string) => void;
}) {
  return (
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
                <td colSpan={4} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                  Geen reizen gevonden.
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
                    {formatDate(travel.start_date)} - {formatDate(travel.end_date)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">{travel.trip_name}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    <span
                      className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${getTravelStatusClass(travel.status)}`}
                    >
                      {getTravelStatusLabel(travel.status)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-medium whitespace-nowrap">
                    <button type="button" className="text-yellow-400 hover:text-yellow-600">
                      <Image src="/icons/Arrow_icon.png" alt="Navigate" width={40} height={40} />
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
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">Relatie tot andere pelgrims</h2>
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
                <td colSpan={5} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                  Er zijn geen relaties tot andere pelgrims.
                </td>
              </tr>
            ) : (
              relatedPilgrims.map((relatedPilgrim, index) => (
                <tr
                  key={`${relatedPilgrim.id}-${relatedPilgrim.trip_id}`}
                  className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
                >
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {relatedPilgrim.first_name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {relatedPilgrim.last_name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                    {editingRelationship === `${relatedPilgrim.id}-${relatedPilgrim.trip_id}` ? (
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={relationshipValue}
                          onChange={(e) => onSetRelationshipValue(e.target.value)}
                          className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                          placeholder="Relatie type"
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
                        <span>{relatedPilgrim.relatie}</span>
                        <button
                          type="button"
                          onClick={() => onEditRelationship(relatedPilgrim)}
                          className="text-yellow-400 hover:text-yellow-600"
                        >
                          <Image src="/icons/Edit_icon.png" alt="Bewerken" width={16} height={16} />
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
                        alt="Bekijk profiel"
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
  onTriggerUpload: () => void;
}

function DocumentUploadForm({
  uploadingDocument,
  onCancel,
  onTriggerUpload,
}: {
  uploadingDocument: boolean;
  onCancel: () => void;
  onTriggerUpload: () => void;
}) {
  return (
    <div className="mb-6 rounded-lg border bg-gray-50 p-4">
      <h3 className="text-md mb-4 font-medium text-gray-900">Nieuw document uploaden</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Document naam</label>
          <input
            type="text"
            id="documentName"
            placeholder="bijv. Paspoort, Visum, Certificaat"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Document type</label>
          <select
            id="documentType"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          >
            <option value="">Selecteer type</option>
            {PILGRIM_DOCUMENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Bestand</label>
          <input
            type="file"
            id="documentFile"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.heic,.heif"
            className="w-full text-sm text-gray-500 file:mr-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500"
          />
          <p className="mt-1 text-xs text-gray-500">{DOCUMENT_UPLOAD_HINT}</p>
        </div>
      </div>
      <div className="mt-4 flex justify-end space-x-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
        >
          Annuleren
        </button>
        <button
          type="button"
          onClick={onTriggerUpload}
          disabled={uploadingDocument}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
        >
          {uploadingDocument ? 'Uploaden...' : 'Uploaden'}
        </button>
      </div>
    </div>
  );
}

function DocumentsLoadingSkeleton() {
  return (
    <div className="mt-4 space-y-2" aria-label="Documenten worden geladen">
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
  onTriggerUpload,
}: DocumentenSectionProps) {
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-800">Documenten</h2>
        <button
          type="button"
          onClick={onToggleUploadForm}
          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
        >
          Upload
        </button>
      </div>
      {showDocumentUpload && (
        <DocumentUploadForm
          uploadingDocument={uploadingDocument}
          onCancel={onToggleUploadForm}
          onTriggerUpload={onTriggerUpload}
        />
      )}
      {uploadingDocument && (
        <div className="mt-3 text-sm text-gray-600">Document wordt geüpload...</div>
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
  return (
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
              Type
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
              <td colSpan={4} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                Geen documenten gevonden.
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
  return (
    <tr className="hover:bg-gray-50">
      <td className="px-6 py-4 whitespace-nowrap text-gray-900">{doc.document_name}</td>
      <td className="px-6 py-4 whitespace-nowrap text-gray-900">
        {documentTypeLabel(doc.document_type)}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-gray-900">
        {formatDateTime(doc.upload_date)}
      </td>
      <td className="px-6 py-4 font-medium whitespace-nowrap">
        <div className="flex items-center justify-end space-x-4" style={{ marginRight: '50px' }}>
          <SecureDocumentViewButton
            source="pilgrim_documents"
            documentId={doc.id}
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
          </SecureDocumentViewButton>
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
              title="Document overschrijven"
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
  return (
    <div className="flex-1">
      <p className="mb-2 text-gray-900">{note.note_text}</p>
      <div className="flex items-center space-x-4 text-sm text-gray-600">
        <span>Door: {note.user_name}</span>
        <span>•</span>
        <span>
          {formatDateNumericDutch(note.created_at)},{' '}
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
              type="button"
              onClick={() => onOpenAttachment(note)}
              className="text-yellow-500 underline hover:text-yellow-600"
            >
              {`Bevat ${note.attachment_urls.length} bijlage${note.attachment_urls.length > 1 ? 'n' : ''}`}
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
  return (
    <div className="relative" data-note-menu>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleMenu(note.id);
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
            type="button"
            onClick={() => onEditNote(note)}
            className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
          >
            Bewerken
          </button>
          <button
            type="button"
            onClick={() => onToggleMenu(note.id)}
            className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
          >
            Actie aanmaken
          </button>
          <button
            type="button"
            onClick={() => onDeleteNote(note.id)}
            className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
          >
            Verwijderen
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
  const registration_date = pilgrim.created_at ? formatDateNumericDutch(pilgrim.created_at) : '-';
  const lastInteraction =
    notes.length > 0
      ? `${formatDateNumericDutch(notes[0].created_at)}, ${new Date(notes[0].created_at).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}`
      : 'Geen';

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-800">Klantcontact</h2>
        <button
          type="button"
          onClick={onNewNote}
          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
        >
          Nieuw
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
  lastInteraction: string;
  editingSection: string | null;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
  onEdit: (section: string) => void;
}) {
  return (
    <div className="mb-6 grid grid-cols-3 gap-6">
      <DataField label="Registratiedatum" value={registration_date} />
      <DataField label="Laatste interactie" value={lastInteraction} />
      <div>
        <label className="mb-1 block text-lg font-bold text-gray-900">
          Voorkeursmethode contact
        </label>

        {editingSection === 'klantcontact' ? (
          <select
            value={editData.preferred_contact_method ?? ''}
            onChange={(e) => setEditData({ ...editData, preferred_contact_method: e.target.value })}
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
            <DataField label="" value={pilgrim.preferred_contact_method ?? 'Geen'} />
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
  return (
    <div>
      <SectionTitle title="Notities / Contactmomenten" className="mb-4" />
      {notes.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-gray-500">
            Er zijn geen notities / contactmomenten geregistreerd voor deze pelgrim. Maak een nieuwe
            notitie / contactmoment aan.
          </p>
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
  return (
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
              currentStatus={pilgrim.document_verification_status}
            />
          </div>
        </div>
        <DataField label="Appversie" value={pilgrim.app_version} />
      </div>
    </div>
  );
}

interface BeheerSectionProps {
  pilgrim: Pilgrim;
  pilgrimUser: PilgrimUser | null;
  saving: boolean;
  isResettingPassword: boolean;
  resetPasswordMessage: { type: 'success' | 'error'; message: string } | null;
  isReinviting: boolean;
  reinviteMessage: { type: 'success' | 'error'; message: string } | null;
  reinviteAvailableFrom: string | null;
  isWindowOpen: boolean;
  dependentInfo: PilgrimDependentInfo | null;
  makeIndependentMessage: { type: 'success' | 'error'; message: string } | null;
  onResetPassword: () => void;
  onReinvite: () => void;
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
  return <div className={`mb-4 rounded-lg p-3 ${colorClasses}`}>{message.message}</div>;
}

function getReinviteTooltipText(args: {
  hasAuthAccount: boolean;
  availableFrom: string | null;
}): string {
  if (!args.hasAuthAccount) {
    return 'Pelgrim heeft geen gekoppeld account';
  }
  if (args.availableFrom) {
    return `Beschikbaar vanaf ${args.availableFrom}`;
  }
  return 'Pelgrim heeft geen aankomende reis binnen een activatievenster';
}

function getActivationWindowTooltipText(availableFrom: string | null): string {
  if (availableFrom) {
    return `Beschikbaar vanaf ${availableFrom}`;
  }
  return 'Pelgrim heeft geen aankomende reis binnen een activatievenster';
}

function TooltipText({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 hidden w-52 -translate-x-1/2 rounded bg-gray-800 px-2 py-1 text-center text-xs text-white group-hover:block">
      {children}
    </span>
  );
}

interface ReinviteButtonProps {
  pilgrim: Pilgrim;
  isReinviting: boolean;
  isWindowOpen: boolean;
  reinviteAvailableFrom: string | null;
  onReinvite: () => void;
}

function ReinviteButton({
  pilgrim,
  isReinviting,
  isWindowOpen,
  reinviteAvailableFrom,
  onReinvite,
}: ReinviteButtonProps) {
  const hasAuthAccount = Boolean(pilgrim?.auth_user_id);
  const hasEmail = Boolean(pilgrim?.email);
  const disabled = isReinviting || !hasEmail || !hasAuthAccount || !isWindowOpen;
  const showTooltip = !hasAuthAccount || !isWindowOpen;

  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={onReinvite}
        disabled={disabled}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isReinviting ? 'Bezig...' : 'Opnieuw uitnodigen'}
      </button>
      {showTooltip && (
        <TooltipText>
          {getReinviteTooltipText({ hasAuthAccount, availableFrom: reinviteAvailableFrom })}
        </TooltipText>
      )}
    </span>
  );
}

interface StatusToggleButtonProps {
  pilgrimUser: PilgrimUser | null;
  saving: boolean;
  isWindowOpen: boolean;
  reinviteAvailableFrom: string | null;
  onStatusToggle: () => void;
}

function StatusToggleButton({
  pilgrimUser,
  saving,
  isWindowOpen,
  reinviteAvailableFrom,
  onStatusToggle,
}: StatusToggleButtonProps) {
  const isInactive = Boolean(pilgrimUser && pilgrimUser.status !== 'active');
  const disabled = saving || !pilgrimUser || (isInactive && !isWindowOpen);
  const showTooltip = isInactive && !isWindowOpen;

  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={onStatusToggle}
        disabled={disabled}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {getActivateDeactivateLabel(pilgrimUser, saving)}
      </button>
      {showTooltip && (
        <TooltipText>{getActivationWindowTooltipText(reinviteAvailableFrom)}</TooltipText>
      )}
    </span>
  );
}

function BeheerSection({
  pilgrim,
  pilgrimUser,
  saving,
  isResettingPassword,
  resetPasswordMessage,
  isReinviting,
  reinviteMessage,
  reinviteAvailableFrom,
  isWindowOpen,
  dependentInfo,
  makeIndependentMessage,
  onResetPassword,
  onReinvite,
  onStatusToggle,
  onDeleteClick,
  onMakeIndependent,
}: BeheerSectionProps) {
  const resetDisabled = isResettingPassword || !pilgrim?.email || !pilgrim?.auth_user_id;

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle title="Beheer" className="mb-4" />
      <ActionMessageBanner message={resetPasswordMessage} />
      <ActionMessageBanner message={reinviteMessage} />
      <ActionMessageBanner message={makeIndependentMessage} />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onResetPassword}
          disabled={resetDisabled}
          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          title={getPasswordResetButtonTitle(pilgrim)}
        >
          {isResettingPassword ? 'Bezig...' : 'Wachtwoord resetten'}
        </button>
        <ReinviteButton
          pilgrim={pilgrim}
          isReinviting={isReinviting}
          isWindowOpen={isWindowOpen}
          reinviteAvailableFrom={reinviteAvailableFrom}
          onReinvite={onReinvite}
        />
        <StatusToggleButton
          pilgrimUser={pilgrimUser}
          saving={saving}
          isWindowOpen={isWindowOpen}
          reinviteAvailableFrom={reinviteAvailableFrom}
          onStatusToggle={onStatusToggle}
        />
        {dependentInfo && (
          <button
            type="button"
            onClick={onMakeIndependent}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
            title="Geef deze pelgrim een eigen account, e-mailadres en mobiel nummer"
          >
            Gebruikersaccount aanmaken
          </button>
        )}
        <button
          type="button"
          onClick={onDeleteClick}
          className="rounded bg-red-600 px-4 py-2 text-sm text-white transition-colors hover:bg-red-700"
        >
          Pelgrim verwijderen
        </button>
      </div>
    </div>
  );
}

function AttachmentItem({ url, index }: { url: string; index: number }) {
  const isImage = /(\.png|\.jpg|\.jpeg|\.gif)$/i.test(url);
  return (
    <div className="flex items-center justify-between rounded-lg border px-4 py-3">
      <div className="flex items-center gap-3">
        {isImage ? (
          <Image
            src={url}
            alt={`Bijlage ${index + 1}`}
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
  );
}

function AttachmentModalContent({ note }: { note: NoteRecord | null }) {
  if (!note || !Array.isArray(note.attachment_urls) || note.attachment_urls.length === 0) {
    return <p className="text-gray-500">Geen bijlagen gevonden.</p>;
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

interface ReinviteWindowState {
  isWindowOpen: boolean;
  availableFrom: string | null;
}

function deriveReinviteWindow(data: ReinviteWindowState | undefined): ReinviteWindowState {
  if (!data || data.isWindowOpen) {
    return { isWindowOpen: Boolean(data?.isWindowOpen), availableFrom: null };
  }
  return { isWindowOpen: false, availableFrom: data.availableFrom };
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

  const reinviteWindowQuery = useQuery({
    queryKey: [...queryKeys.pilgrims.detail(pilgrimIdParam ?? ''), 'reinvite-window'] as const,
    queryFn: () => computeWindowStatus(pilgrimId as string),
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
    reinviteWindow: deriveReinviteWindow(reinviteWindowQuery.data),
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
  const makeIndependentMutation = useMakePilgrimIndependent();
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState<StatusMessage | null>(null);

  const onSave = async (input: MakeIndependentSaveInput) => {
    if (!pilgrimId) {
      return { success: false, message: 'Er is een fout opgetreden.' };
    }
    try {
      const result = await makeIndependentMutation.mutateAsync({ pilgrimId, ...input });
      if (result.success) {
        setMessage({ type: 'success', message: result.message });
      }
      return result;
    } catch {
      return { success: false, message: 'Er is een fout opgetreden.' };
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
  const [resetPasswordMessage, setResetPasswordMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [reinviteMessage, setReinviteMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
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
    reinviteWindow,
    isPilgrimPending,
    isDocumentsPending,
  } = usePilgrimDetailData(pilgrimId);

  const isWindowOpen = reinviteWindow.isWindowOpen;
  const reinviteAvailableFrom = reinviteWindow.availableFrom;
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
  const reinviteMutation = useReinvitePilgrim();
  const resendPassportUpdateLinkMutation = useResendPassportUpdateLink();
  const resetPasswordMutation = useResetPilgrimPassword();
  const overwriteDocumentMutation = useOverwritePilgrimDocument();
  const deleteDocumentMutation = useDeletePilgrimDocument();
  const makeIndependentFlow = useMakeIndependentFlow(pilgrimId);

  const photoUploadMutation = useMutation({
    mutationFn: (vars: { pilgrimId: string; file: File }) => uploadPilgrimPhoto(vars),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root }),
  });
  const documentUploadMutation = useMutation({
    mutationFn: (uploadParams: UploadDocumentParams) => uploadDocumentToApi(uploadParams),
    onSuccess: (_data, uploadParams) =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.pilgrims.documents(uploadParams.pilgrimId),
      }),
  });

  const loading = isCurrentUserPending || isPilgrimPending;
  const saving = updateUserStatusMutation.isPending;
  const uploadingPhoto = photoUploadMutation.isPending;
  const uploadingDocument = documentUploadMutation.isPending;
  const isResettingPassword = resetPasswordMutation.isPending;
  const isReinviting = reinviteMutation.isPending;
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
      const contactError = firstContactError(errors);
      if (contactError) {
        setError(contactError);
        return;
      }

      await updatePilgrimMutation.mutateAsync({ pilgrimId: pilgrim.id, data: updateData });
      setEditingSection(null);
    } catch (err: unknown) {
      if (isUnauthorizedFailure(err)) {
        sessionGuard.handleSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Er is een fout opgetreden bij het opslaan');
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
      setError('Er is een fout opgetreden bij het bijwerken van de relatie');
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
      setError('Er is een fout opgetreden bij het aanmaken van de notitie');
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
        setError(
          err instanceof Error
            ? err.message
            : 'Er is een fout opgetreden bij het verwijderen van de notitie',
        );
      }
    }
    setShowNoteDeleteModal(false);
    setNoteToDelete(null);
  }, [noteToDelete, pilgrimId, deleteNoteMutation]);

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
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het verwijderen van de pelgrim',
      );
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

      const result = await updateUserStatusMutation.mutateAsync({
        userId: pilgrimUser.id,
        status: newStatus,
      });

      if (!result.success) {
        setError(result.message);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het bijwerken van de status',
      );
    }
  };

  const handleResetPassword = async () => {
    if (!pilgrimId) {
      return;
    }

    if (
      !window.confirm(
        'Weet je zeker dat je een wachtwoord reset e-mail wilt versturen naar deze pelgrim?',
      )
    ) {
      return;
    }

    setResetPasswordMessage(null);

    try {
      const result = await resetPasswordMutation.mutateAsync(pilgrimId);

      if (result.success) {
        setResetPasswordMessage({ type: 'success', message: result.message });
      } else {
        setResetPasswordMessage({ type: 'error', message: result.message });
      }
    } catch {
      setResetPasswordMessage({ type: 'error', message: 'Er is een fout opgetreden.' });
    }
  };

  const handleReinvite = async () => {
    if (!pilgrimId) {
      return;
    }

    setReinviteMessage(null);

    try {
      const result = await reinviteMutation.mutateAsync(pilgrimId);

      if (result.success) {
        setReinviteMessage({ type: 'success', message: result.message });
      } else {
        setReinviteMessage({ type: 'error', message: result.message });
      }
    } catch {
      setReinviteMessage({ type: 'error', message: 'Er is een fout opgetreden.' });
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
      setPassportUpdateMessage({ type: 'error', message: 'Er is een fout opgetreden.' });
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !pilgrim) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      setError('Alleen afbeeldingen zijn toegestaan');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      setError(null);

      const photoUrl = await photoUploadMutation.mutateAsync({ pilgrimId: pilgrim.id, file });
      setEditData((prev) => ({ ...prev, profile_photo_url: photoUrl }));
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van de foto',
      );
    }
  };

  const handleDocumentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = await pickPreparedFile(event.target, setError);
    if (!picked || !pilgrim) {
      return;
    }

    const documentName = (document.getElementById('documentName') as HTMLInputElement)?.value;
    const documentType = (document.getElementById('documentType') as HTMLSelectElement)?.value;

    if (!documentName) {
      setError('Document naam is vereist');
      return;
    }

    const { file, error: preparationError } = await prepareDocumentFileForType(
      picked,
      documentType,
    );
    if (!file) {
      setError(preparationError);
      return;
    }

    try {
      setError(null);

      // The mutation invalidates the documents query on success, so the UI
      // only shows documents that actually persisted (no optimistic append).
      const uploadedDocumentId = await documentUploadMutation.mutateAsync({
        pilgrimId: pilgrim.id,
        file,
        documentName,
        documentType,
      });
      setUploadedVisaDocumentId(getVisaDocumentIdToPrompt(documentType, uploadedDocumentId));

      resetDocumentForm();
      setShowDocumentUpload(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van het document',
      );
    }
  };

  const handleTriggerDocumentUpload = () => {
    const fileInput = document.getElementById('documentFile') as HTMLInputElement;
    if (!fileInput?.files?.[0]) {
      setError('Kies eerst een bestand');
      return;
    }
    const event = { target: fileInput } as React.ChangeEvent<HTMLInputElement>;
    void handleDocumentUpload(event);
  };

  const handleDocumentOverwrite = async (
    documentId: string,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const picked = await pickPreparedFile(event.target, setError);
    if (!picked || !pilgrim) {
      return;
    }

    const existingType = documents.find((doc) => doc.id === documentId)?.document_type;
    const { file, error: preparationError } = await prepareDocumentFileForType(
      picked,
      existingType,
    );
    if (!file) {
      setError(preparationError);
      return;
    }

    try {
      setOverwritingDocument(documentId);
      setError(null);

      await overwriteDocumentMutation.mutateAsync({ pilgrimId: pilgrim.id, documentId, file });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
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

    if (!pilgrim) {
      return;
    }

    try {
      setDeletingDocument(documentId);
      setError(null);

      await deleteDocumentMutation.mutateAsync({ pilgrimId: pilgrim.id, documentId });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het verwijderen van het document',
      );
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
            <div className="text-lg text-gray-600">Laden...</div>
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
            <h1 className="text-2xl font-bold text-gray-900">Pelgrim niet gevonden</h1>
            <p className="mt-2 text-gray-600">De gevraagde pelgrim kon niet worden gevonden.</p>
            <button
              type="button"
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

  const pilgrimName = `${pilgrim.first_name} ${pilgrim.last_name}`;
  const mainBookerName = buildMainBookerName(dependentInfo);

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="pelgrims" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle title={`${pilgrim.first_name} ${pilgrim.last_name}`} />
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
              onTriggerUpload={handleTriggerDocumentUpload}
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
            bookings={bookings}
            onNavigate={(id) => router.push(`/dashboard/organisator/boekingen/${id}`)}
          />

          {/* Reizen Section */}
          <ReizenSection
            travels={travels}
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
            isResettingPassword={isResettingPassword}
            resetPasswordMessage={resetPasswordMessage}
            isReinviting={isReinviting}
            reinviteMessage={reinviteMessage}
            reinviteAvailableFrom={reinviteAvailableFrom}
            isWindowOpen={isWindowOpen}
            dependentInfo={dependentInfo}
            makeIndependentMessage={makeIndependentFlow.message}
            onResetPassword={() => void handleResetPassword()}
            onReinvite={() => void handleReinvite()}
            onStatusToggle={() => void handleStatusToggle()}
            onDeleteClick={handleDeleteClick}
            onMakeIndependent={makeIndependentFlow.onOpen}
          />
        </div>
      </PageContainer>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={() => void handleDeleteConfirm()}
        title="Pelgrim verwijderen"
        message={`Weet je zeker dat je ${pilgrim.first_name} ${pilgrim.last_name} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen.`}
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
        title="Bijlage"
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
        title="Notitie verwijderen"
        message="Weet je zeker dat je deze notitie wilt verwijderen?"
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
      />
    </div>
  );
}

export default function PelgrimProfielPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  if (!isUuid(id)) {
    return (
      <RecordNotFound
        currentPage="pelgrims"
        title="Pelgrim niet gevonden"
        message="De gevraagde pelgrim kon niet worden gevonden."
        backLabel="Terug naar pelgrims"
        backHref="/dashboard/organisator/pelgrims"
      />
    );
  }
  return <PelgrimProfielContent params={params} />;
}
