'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import {
  computeWindowStatus,
  reinvitePilgrim,
  resetPilgrimPassword,
  updatePilgrimUserStatus,
} from '@/lib/actions/pilgrims';
import { DEFAULT_COUNTRY_CODE, findCountryByCode } from '@/lib/constants/country-codes';
import { pilgrimService, userService } from '@/lib/database';
import {
  clearPilgrimPhotoUpload,
  getPilgrimPhotoUploadStatus,
} from '@/lib/services/upload/pilgrim-upload-tracker';
import { supabase } from '@/lib/supabase/client';
import DataField from '@/components/forms/DataField';
import DocumentStatusSelect from '@/components/forms/DocumentStatusSelect';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import NoteCreateModal from '@/components/modals/NoteCreateModal';
import NoteEditModal from '@/components/modals/NoteEditModal';
import StandardModal from '@/components/modals/StandardModal';
import MailLogSection from '@/components/pilgrim/MailLogSection';
import EditButton from '@/components/ui/EditButton';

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

interface LazyDocumentsLoadParams {
  pilgrimId: string | null;
  documentsLoaded: boolean;
  documentsSectionRef: React.RefObject<HTMLDivElement | null>;
  loadDocuments: (id: string) => Promise<void>;
}

function useLazyDocumentsLoad(params: LazyDocumentsLoadParams) {
  const { pilgrimId, documentsLoaded, loadDocuments } = params;
  // Trigger the load on mount once pilgrimId is known. The fetch itself is
  // async so it does not block first paint — the original IntersectionObserver
  // gate proved fragile in practice (the callback didn't always fire after a
  // page refresh, leaving the documents table empty even when rows existed).
  useEffect(() => {
    if (!pilgrimId || documentsLoaded) {
      return;
    }
    void loadDocuments(pilgrimId);
  }, [pilgrimId, documentsLoaded, loadDocuments]);
}

interface BackgroundUploadPollingParams {
  pilgrimId: string | null;
  pilgrimPhotoUrl: string | null | undefined;
  loadPilgrim: () => Promise<void>;
  setBackgroundUploadStatus: (status: 'idle' | 'uploading' | 'error') => void;
}

function useBackgroundUploadPolling(params: BackgroundUploadPollingParams) {
  const { pilgrimId, pilgrimPhotoUrl, loadPilgrim, setBackgroundUploadStatus } = params;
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
      void loadPilgrim();
    }, 2000);
    const timeoutId = window.setTimeout(() => {
      window.clearInterval(intervalId);
    }, 60_000);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [pilgrimId, pilgrimPhotoUrl, loadPilgrim, setBackgroundUploadStatus]);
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

async function uploadDocumentToApi(params: UploadDocumentParams): Promise<void> {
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
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error || 'Upload mislukt');
  }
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
  const country = findCountryByCode(countryCode || DEFAULT_COUNTRY_CODE);
  if (!country) {
    return mobile;
  }
  return `${country.dialCode} ${mobile}`;
}

function EditableMobileField({
  isEditing,
  mobile,
  countryCode,
  editMobile,
  editCountryCode,
  onChange,
}: {
  isEditing: boolean;
  mobile: string;
  countryCode: string;
  editMobile: string;
  editCountryCode: string;
  onChange: (next: { mobile: string; countryCode: string }) => void;
}) {
  if (!isEditing) {
    return <DataField label="Mobiel" value={formatMobileWithDialCode(countryCode, mobile)} />;
  }
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
      <MobileWithCountryField
        countryCode={editCountryCode || countryCode || DEFAULT_COUNTRY_CODE}
        phone={editMobile}
        onCountryChange={(code) => onChange({ mobile: editMobile, countryCode: code })}
        onPhoneChange={(value) =>
          onChange({
            mobile: value,
            countryCode: editCountryCode || countryCode || DEFAULT_COUNTRY_CODE,
          })
        }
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
  const gebDatum = pilgrim.date_of_birth
    ? new Date(pilgrim.date_of_birth).toLocaleDateString('nl-NL')
    : '-';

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
          mobile={pilgrim.mobile || ''}
          countryCode={pilgrim.country_code || ''}
          editMobile={editData.mobile || ''}
          editCountryCode={editData.country_code || ''}
          onChange={({ mobile, countryCode }) =>
            setEditData({ ...editData, mobile, country_code: countryCode })
          }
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
          value={pilgrim.emergency_contact_mobile || '-'}
          editValue={editData.emergency_contact_mobile || ''}
          inputType="tel"
          onChange={(val) => setEditData({ ...editData, emergency_contact_mobile: val })}
        />
      </div>
    </div>
  );
}

const VISUM_STATUS_OPTIONS: SelectOption[] = [
  { value: '', label: 'Selecteer status' },
  { value: 'Valid', label: 'Geldig' },
  { value: 'Expired', label: 'Verlopen' },
  { value: 'Requested', label: 'Aangevraagd' },
  { value: 'To request', label: 'Aan te vragen' },
];

function formatVisaStatus(status: string | undefined): string {
  if (status === 'Valid') {
    return 'Geldig';
  }
  if (status === 'Expired') {
    return 'Verlopen';
  }
  if (status === 'Requested') {
    return 'Aangevraagd';
  }
  if (status === 'To request') {
    return 'Aan te vragen';
  }
  return '-';
}

interface ReisDocFieldsProps {
  pilgrim: Pilgrim;
  isEditing: boolean;
  editData: Partial<Pilgrim>;
  setEditData: (data: Partial<Pilgrim>) => void;
}

function ReisDocFields({ pilgrim, isEditing, editData, setEditData }: ReisDocFieldsProps) {
  const paspoortVervaldatum = pilgrim.passport_expiry_date
    ? new Date(pilgrim.passport_expiry_date).toLocaleDateString('nl-NL')
    : '-';
  const visumVervaldatum = pilgrim.visa_expiry_date
    ? new Date(pilgrim.visa_expiry_date).toLocaleDateString('nl-NL')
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
      <EditableSelectField
        isEditing={isEditing}
        label="Visum status"
        value={formatVisaStatus(pilgrim.visa_status)}
        editValue={editData.visa_status || ''}
        options={VISUM_STATUS_OPTIONS}
        onChange={(val) =>
          setEditData({
            ...editData,
            visa_status: val as 'Valid' | 'Expired' | 'Requested' | 'To request',
          })
        }
      />
      <EditableTextField
        isEditing={isEditing}
        label="Vervaldatum visum"
        value={visumVervaldatum}
        editValue={editData.visa_expiry_date || ''}
        inputType="date"
        onChange={(val) => setEditData({ ...editData, visa_expiry_date: val })}
      />
    </div>
  );
}

function ReisdocumentenSection({
  pilgrim,
  editingSection,
  editData,
  setEditData,
  onEdit,
  onSave,
  onCancel,
}: SectionEditProps & { pilgrim: Pilgrim }) {
  const isEditing = editingSection === 'documenten';

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title="Reis- en documentinformatie" />
          {!isEditing && <EditButton onClick={() => onEdit('documenten')} />}
        </div>
        {isEditing && <SectionSaveControls onSave={onSave} onCancel={onCancel} />}
      </div>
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
      return <span className="text-base font-medium text-gray-700">{status}</span>;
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
      return <span className="text-base text-gray-900">{status}</span>;
  }
}

function formatDate(dateString: string): string {
  if (!dateString) {
    return '-';
  }
  return new Date(dateString).toLocaleDateString('nl-NL');
}

function formatDateTime(dateString: string): string {
  if (!dateString) {
    return '-';
  }
  return new Date(dateString).toLocaleString('nl-NL', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  const normalized = status.toLowerCase();
  if (normalized === 'active') {
    return 'Actief';
  }
  if (normalized === 'inactive') {
    return 'Inactief';
  }
  if (normalized === 'pending') {
    return 'Pending';
  }
  return status;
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
              Uploaddatum
            </th>
            <th scope="col" className="relative px-6 py-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white">
          {documents.length === 0 ? (
            <tr>
              <td colSpan={3} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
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
        {formatDateTime(doc.upload_date)}
      </td>
      <td className="px-6 py-4 font-medium whitespace-nowrap">
        <div className="flex items-center justify-end space-x-4" style={{ marginRight: '50px' }}>
          <button
            type="button"
            onClick={() => window.open(doc.document_url, '_blank')}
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
  const registration_date = pilgrim.created_at
    ? new Date(pilgrim.created_at).toLocaleDateString('nl-NL')
    : '-';
  const lastInteraction =
    notes.length > 0
      ? `${new Date(notes[0].created_at).toLocaleDateString('nl-NL')}, ${new Date(notes[0].created_at).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}`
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

  if (file.size > 10 * 1024 * 1024) {
    return 'Bestand is te groot. Maximum 10MB toegestaan';
  }

  return null;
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
  onResetPassword: () => void;
  onReinvite: () => void;
  onStatusToggle: () => void;
  onDeleteClick: () => void;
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
  onResetPassword,
  onReinvite,
  onStatusToggle,
  onDeleteClick,
}: BeheerSectionProps) {
  const resetDisabled = isResettingPassword || !pilgrim?.email || !pilgrim?.auth_user_id;

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle title="Beheer" className="mb-4" />
      <ActionMessageBanner message={resetPasswordMessage} />
      <ActionMessageBanner message={reinviteMessage} />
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
        <button
          type="button"
          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
        >
          AVG anonimiseren
        </button>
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

export default function PelgrimProfielPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [pilgrim, setPilgrim] = useState<Pilgrim | null>(null);
  const [pilgrimUser, setPilgrimUser] = useState<PilgrimUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Pilgrim>>({});
  const [pilgrimId, setPilgrimId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [backgroundUploadStatus, setBackgroundUploadStatus] = useState<
    'idle' | 'uploading' | 'error'
  >('idle');
  const [travels, setTravels] = useState<TravelRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [documentsLoaded, setDocumentsLoaded] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const documentsSectionRef = useRef<HTMLDivElement | null>(null);
  const [relatedPilgrims, setRelatedPilgrims] = useState<RelatedPilgrimRecord[]>([]);
  const [editingRelationship, setEditingRelationship] = useState<string | null>(null);
  const [relationshipValue, setRelationshipValue] = useState<string>('');
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [showNoteCreateModal, setShowNoteCreateModal] = useState(false);
  const [showNoteEditModal, setShowNoteEditModal] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteRecord | null>(null);
  const [openNoteMenu, setOpenNoteMenu] = useState<string | null>(null);
  const [showNoteDeleteModal, setShowNoteDeleteModal] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetPasswordMessage, setResetPasswordMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isReinviting, setIsReinviting] = useState(false);
  const [reinviteMessage, setReinviteMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isWindowOpen, setIsWindowOpen] = useState<boolean>(false);
  const [reinviteAvailableFrom, setReinviteAvailableFrom] = useState<string | null>(null);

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

        setUser(userData as User);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  const loadPilgrimUserData = useCallback(async (pilgrimData: Pilgrim) => {
    if (!pilgrimData.auth_user_id || !pilgrimData.organization_id) {
      return;
    }

    try {
      const { data: pilgrimUserData, error: supabaseError } = await supabase
        .from('users')
        .select('*')
        .eq('auth_user_id', pilgrimData.auth_user_id)
        .eq('organization_id', pilgrimData.organization_id)
        .maybeSingle();

      if (supabaseError) {
        console.error('Error loading pilgrim user data:', supabaseError);
      } else {
        setPilgrimUser(pilgrimUserData as PilgrimUser | null);
      }
    } catch (err: unknown) {
      console.error('Error loading pilgrim user data:', err);
    }
  }, []);

  const loadPilgrimRelatedData = useCallback(async (resolvedPilgrimId: string) => {
    // Perf: the four related-data fetches are independent (they only share
    // the pilgrim id). Documents are deferred to a separate lazy load
    // (see the IntersectionObserver effect lower in this component) so a
    // pilgrim with many documents does not block first paint.
    const results = await Promise.allSettled([
      pilgrimService.getBookingsByPilgrimId(resolvedPilgrimId),
      pilgrimService.getTripsByPilgrimId(resolvedPilgrimId),
      pilgrimService.getRelatedPilgrims(resolvedPilgrimId),
      pilgrimService.getNotesByPilgrimId(resolvedPilgrimId),
    ]);

    const [bookingsResult, tripsResult, relatedPilgrimsResult, notesResult] = results;

    if (bookingsResult.status === 'fulfilled') {
      setBookings(bookingsResult.value as BookingRecord[]);
    } else {
      console.error('Error loading bookings:', bookingsResult.reason);
    }

    if (tripsResult.status === 'fulfilled') {
      setTravels(tripsResult.value as unknown as TravelRecord[]);
    } else {
      console.error('Error loading trips:', tripsResult.reason);
    }

    if (relatedPilgrimsResult.status === 'fulfilled') {
      setRelatedPilgrims(relatedPilgrimsResult.value as RelatedPilgrimRecord[]);
    } else {
      console.error('Error loading related pilgrims:', relatedPilgrimsResult.reason);
    }

    if (notesResult.status === 'fulfilled') {
      setNotes(notesResult.value as NoteRecord[]);
    } else {
      console.error('Error loading notes:', notesResult.reason);
    }
  }, []);

  const loadDocuments = useCallback(async (resolvedPilgrimId: string) => {
    setDocumentsLoading(true);
    try {
      const data = await pilgrimService.getDocumentsByPilgrimId(resolvedPilgrimId);
      setDocuments(data as unknown as DocumentRecord[]);
      setDocumentsLoaded(true);
    } catch (err: unknown) {
      console.error('Error loading documents:', err);
    } finally {
      setDocumentsLoading(false);
    }
  }, []);

  const loadPilgrim = useCallback(async () => {
    if (!pilgrimId) {
      return;
    }

    try {
      const pilgrimData = await pilgrimService.getById(pilgrimId);
      setPilgrim(pilgrimData);
      setEditData(pilgrimData);

      await loadPilgrimUserData(pilgrimData);
      await loadPilgrimRelatedData(pilgrimId);
    } catch (err: unknown) {
      console.error('Error loading pilgrim:', err);
      setError('Er is een fout opgetreden bij het laden van de pelgrim');
    } finally {
      setLoading(false);
    }
  }, [pilgrimId, loadPilgrimUserData, loadPilgrimRelatedData]);

  useEffect(() => {
    if (user && pilgrimId) {
      void loadPilgrim();
    }
  }, [user, pilgrimId, loadPilgrim]);

  useEffect(() => {
    if (!pilgrimId) {
      setIsWindowOpen(false);
      setReinviteAvailableFrom(null);
      return;
    }
    computeWindowStatus(pilgrimId)
      .then(({ isWindowOpen: open, availableFrom }) => {
        setIsWindowOpen(open);
        setReinviteAvailableFrom(open ? null : availableFrom);
      })
      .catch(() => null);
  }, [pilgrimId, pilgrimUser?.status]);

  useLazyDocumentsLoad({
    pilgrimId,
    documentsLoaded,
    documentsSectionRef,
    loadDocuments,
  });

  useBackgroundUploadPolling({
    pilgrimId,
    pilgrimPhotoUrl: pilgrim?.profile_photo_url,
    loadPilgrim,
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

    try {
      const updateData = { ...editData };
      delete updateData.email;

      await pilgrimService.update(pilgrim.id, updateData);
      await loadPilgrim();
      setEditingSection(null);
    } catch (err: unknown) {
      console.error('Error updating pilgrim:', err);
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
      await pilgrimService.updatePilgrimRelationship(
        pilgrimId,
        relatedPilgrim.id,
        relatedPilgrim.trip_id,
        relationshipValue,
      );

      setRelatedPilgrims((prev) =>
        prev.map((pilgrimEntry) =>
          pilgrimEntry.id === relatedPilgrim.id && pilgrimEntry.trip_id === relatedPilgrim.trip_id
            ? { ...pilgrimEntry, relatie: relationshipValue }
            : pilgrimEntry,
        ),
      );

      setEditingRelationship(null);
      setRelationshipValue('');
    } catch (err: unknown) {
      console.error('Error updating relationship:', err);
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
      await pilgrimService.createNote(pilgrimId, user.id, noteData);

      const notesData = await pilgrimService.getNotesByPilgrimId(pilgrimId);
      setNotes(notesData as NoteRecord[]);

      setShowNoteCreateModal(false);
    } catch (err: unknown) {
      console.error('Error creating note:', err);
      setError('Er is een fout opgetreden bij het aanmaken van de notitie');
    }
  };

  const handleSaveNoteEdit = useCallback(
    async (noteId: string, data: unknown) => {
      const response = await fetch(`/api/pilgrims/notes/${noteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const errorData = (await response.json()) as { error?: string };
        throw new Error(errorData.error || 'Fout bij het bijwerken van de notitie');
      }

      if (pilgrimId) {
        const notesData = await pilgrimService.getNotesByPilgrimId(pilgrimId);
        setNotes(notesData as NoteRecord[]);
      }
      setShowNoteEditModal(false);
    },
    [pilgrimId],
  );

  const handleDeleteNoteConfirm = useCallback(async () => {
    if (noteToDelete) {
      try {
        const response = await fetch(`/api/pilgrims/notes/${noteToDelete}`, {
          method: 'DELETE',
        });

        if (!response.ok) {
          const errorData = (await response.json()) as { error?: string };
          throw new Error(errorData.error || 'Fout bij het verwijderen van de notitie');
        }

        if (pilgrimId) {
          const notesData = await pilgrimService.getNotesByPilgrimId(pilgrimId);
          setNotes(notesData as NoteRecord[]);
        }
      } catch (err: unknown) {
        console.error('Error deleting note:', err);
        setError(
          err instanceof Error
            ? err.message
            : 'Er is een fout opgetreden bij het verwijderen van de notitie',
        );
      }
    }
    setShowNoteDeleteModal(false);
    setNoteToDelete(null);
  }, [noteToDelete, pilgrimId]);

  const handleDeleteClick = () => {
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!pilgrim) {
      return;
    }

    try {
      const response = await fetch(`/api/pilgrims/${pilgrim.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = (await response.json()) as {
          details?: string;
          error?: string;
          stack?: string;
        };
        throw new Error(
          errorData.details ||
            errorData.error ||
            'Er is een fout opgetreden bij het verwijderen van de pelgrim',
        );
      }

      router.push('/dashboard/organisator/pelgrims');
    } catch (err: unknown) {
      console.error('Error deleting pilgrim:', err);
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
      setSaving(true);
      setError(null);

      const currentStatus = pilgrimUser.status || 'active';
      const newStatus = currentStatus === 'active' ? 'inactive' : 'active';

      const result = await updatePilgrimUserStatus(pilgrimUser.id, newStatus);

      if (!result.success) {
        setError(result.message);
        return;
      }

      setPilgrimUser({ ...pilgrimUser, status: newStatus });
    } catch (err: unknown) {
      console.error('Error updating pilgrim status:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het bijwerken van de status',
      );
    } finally {
      setSaving(false);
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

    setIsResettingPassword(true);
    setResetPasswordMessage(null);

    try {
      const result = await resetPilgrimPassword(pilgrimId);

      if (result.success) {
        setResetPasswordMessage({ type: 'success', message: result.message });
      } else {
        setResetPasswordMessage({ type: 'error', message: result.message });
      }
    } catch (err: unknown) {
      console.error('Error resetting password:', err);
      setResetPasswordMessage({ type: 'error', message: 'Er is een fout opgetreden.' });
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleReinvite = async () => {
    if (!pilgrimId) {
      return;
    }

    setIsReinviting(true);
    setReinviteMessage(null);

    try {
      const result = await reinvitePilgrim(pilgrimId);

      if (result.success) {
        setReinviteMessage({ type: 'success', message: result.message });
      } else {
        setReinviteMessage({ type: 'error', message: result.message });
      }
    } catch (err: unknown) {
      console.error('Error reinviting pilgrim:', err);
      setReinviteMessage({ type: 'error', message: 'Er is een fout opgetreden.' });
    } finally {
      setIsReinviting(false);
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
      setUploadingPhoto(true);
      setError(null);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('pilgrimId', pilgrim.id);

      const response = await fetch('/api/upload/pilgrim-photo', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = (await response.json()) as { error?: string };
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { url: photoUrl } = (await response.json()) as { url: string };

      setPilgrim((prev) => (prev ? { ...prev, profile_photo_url: photoUrl } : null));
      setEditData((prev) => ({ ...prev, profile_photo_url: photoUrl }));

      await loadPilgrim();
    } catch (err: unknown) {
      console.error('Error uploading photo:', err);
      setError(
        err instanceof Error
          ? err.message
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

    const validationError = validateDocumentFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setUploadingDocument(true);
      setError(null);

      await uploadDocumentToApi({
        pilgrimId: pilgrim.id,
        file,
        documentName,
        documentType,
      });

      // Re-fetch from the server so the UI only shows documents that
      // actually persisted. A pure optimistic append hides read failures
      // until the user refreshes the page.
      await loadDocuments(pilgrim.id);
      resetDocumentForm();
      setShowDocumentUpload(false);
    } catch (err: unknown) {
      console.error('Error uploading document:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van het document',
      );
    } finally {
      setUploadingDocument(false);
    }
  };

  const handleTriggerDocumentUpload = () => {
    const fileInput = document.getElementById('documentFile') as HTMLInputElement;
    if (fileInput?.files?.[0]) {
      const event = { target: fileInput } as React.ChangeEvent<HTMLInputElement>;
      void handleDocumentUpload(event);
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

    const validationError = validateDocumentFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setOverwritingDocument(documentId);
      setError(null);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentId', documentId);

      const response = await fetch('/api/upload/pilgrim-document-overwrite', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = (await response.json()) as { error?: string };
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { document: updatedDocument } = (await response.json()) as {
        document: DocumentRecord;
      };

      setDocuments((prev) => prev.map((doc) => (doc.id === documentId ? updatedDocument : doc)));
    } catch (err: unknown) {
      console.error('Error overwriting document:', err);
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

    try {
      setDeletingDocument(documentId);
      setError(null);

      const response = await fetch(`/api/pilgrims/documents/${documentId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = (await response.json()) as { error?: string };
        throw new Error(errorData.error || 'Fout bij het verwijderen van het document');
      }

      setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
    } catch (err: unknown) {
      console.error('Error deleting document:', err);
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

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="pelgrims" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle title={`${pilgrim.first_name} ${pilgrim.last_name}`} />
        </div>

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
          />

          {/* Documenten Section */}
          <div ref={documentsSectionRef}>
            <DocumentenSection
              documents={documents}
              documentsLoading={documentsLoading && !documentsLoaded}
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
            onResetPassword={() => void handleResetPassword()}
            onReinvite={() => void handleReinvite()}
            onStatusToggle={() => void handleStatusToggle()}
            onDeleteClick={handleDeleteClick}
          />
        </div>
      </PageContainer>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={() => void handleDeleteConfirm()}
        title="Pelgrim verwijderen"
        message={`Weet je zeker dat je ${pilgrim.first_name} ${pilgrim.last_name} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ &apos;verwijder&apos; om te bevestigen.`}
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
