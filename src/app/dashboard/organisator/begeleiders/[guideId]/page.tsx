'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import { guideService, userService } from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import DataField from '@/components/forms/DataField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import EditButton from '@/components/ui/EditButton';

import type { Guide, GuideDocument, GuideFormData, GuideTravel, User } from '@/lib/types';

// Guide may have auth_user_id that is not in the public Guide type
interface GuideWithAuthUserId extends Guide {
  auth_user_id?: string;
}

type TravelStatus = GuideTravel['travel_status'];

const TRAVEL_STATUS_LABELS: Record<TravelStatus, string> = {
  planned: 'Gepland',
  on_trip: 'Op reis',
  completed: 'Voltooid',
  cancelled: 'Geannuleerd',
  archived: 'Gearchiveerd',
};

const TRAVEL_STATUS_COLORS: Record<TravelStatus, string> = {
  on_trip: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  archived: 'bg-gray-100 text-gray-800',
  cancelled: 'bg-red-100 text-red-800',
  planned: 'bg-yellow-100 text-yellow-800',
};

function getTravelStatusColor(status: TravelStatus): string {
  return TRAVEL_STATUS_COLORS[status] ?? 'bg-yellow-100 text-yellow-800';
}

function getTravelStatusLabel(status: TravelStatus): string {
  return TRAVEL_STATUS_LABELS[status] ?? 'Onbekend';
}

function getStatusBadgeColor(status: string): string {
  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    inactive: 'bg-red-100 text-red-800',
    pending: 'bg-yellow-100 text-yellow-800',
  };
  return statusColors[status] ?? 'bg-gray-100 text-gray-800';
}

function capitalizeFirst(value: string): string {
  if (!value) {
    return '';
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatGuideGender(gender: string | undefined | null): string {
  if (gender === 'male') {
    return 'Man';
  }
  if (gender === 'female') {
    return 'Vrouw';
  }
  return '-';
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
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildPersonalFields(guideData: Guide, userStatus?: string) {
  return {
    first_name: guideData.first_name,
    last_name: guideData.last_name,
    email: guideData.email,
    mobile: guideData.mobile ?? '',
    status: userStatus ?? 'active',
    profile_photo_url: guideData.profile_photo_url ?? '',
    date_of_birth: guideData.date_of_birth ?? '',
    nationality: guideData.nationality ?? '',
    gender: guideData.gender ?? '',
    preferred_language: guideData.preferred_language ?? 'Nederlands',
  };
}

function buildAddressFields(guideData: Guide) {
  return {
    address: guideData.address ?? '',
    postal_code: guideData.postal_code ?? '',
    city: guideData.city ?? '',
  };
}

function buildEmergencyFields(guideData: Guide) {
  return {
    emergency_contact_relationship: guideData.emergency_contact_relationship ?? '',
    emergency_contact_name: guideData.emergency_contact_name ?? '',
    emergency_contact_mobile: guideData.emergency_contact_mobile ?? '',
  };
}

function buildDocumentFields(guideData: Guide) {
  return {
    passport_number: guideData.passport_number ?? '',
    passport_expiry_date: guideData.passport_expiry_date ?? '',
    visa_status: guideData.visa_status ?? '',
    visa_expiry_date: guideData.visa_expiry_date ?? '',
    medical_conditions: guideData.medical_conditions ?? '',
    wheelchair: guideData.wheelchair ?? false,
  };
}

function buildFormDataFromGuide(guideData: Guide, userStatus?: string): GuideFormData {
  return {
    ...buildPersonalFields(guideData, userStatus),
    ...buildAddressFields(guideData),
    ...buildEmergencyFields(guideData),
    ...buildDocumentFields(guideData),
  };
}

// ─── Sub-components ──────────────────────────────────────────────────────────

interface SectionActionsProps {
  sectionName: string;
  editingSection: string | null;
  saving: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
}

function SectionActions({
  sectionName,
  editingSection,
  saving,
  onEdit,
  onSave,
  onCancel,
}: SectionActionsProps) {
  const isEditing = editingSection === sectionName;
  return (
    <div className="mb-4 flex items-center justify-between">
      <div className="flex items-center space-x-3">
        <SectionTitle title={getSectionTitle(sectionName)} />
        {!isEditing && <EditButton onClick={onEdit} />}
      </div>
      {isEditing && (
        <div className="flex space-x-2">
          <button
            onClick={onCancel}
            className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
          >
            Annuleer
          </button>
          <button
            onClick={onSave}
            disabled={saving}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
          >
            {saving ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>
      )}
    </div>
  );
}

function getSectionTitle(sectionName: string): string {
  const titles: Record<string, string> = {
    persoonsgegevens: 'Persoonsgegevens',
    contactgegevens: 'Contactgegevens',
    noodcontact: 'Noodcontact',
    documentinformatie: 'Reis- en documentinformatie',
    medische: 'Medische en bijzondere behoeften',
  };
  return titles[sectionName] ?? sectionName;
}

interface EditableFieldProps {
  label: string;
  isEditing: boolean;
  value: string;
  displayValue: string;
  onChange: (value: string) => void;
  type?: string;
}

function EditableTextField({
  label,
  isEditing,
  value,
  displayValue,
  onChange,
  type = 'text',
}: EditableFieldProps) {
  if (!isEditing) {
    return <DataField label={label} value={displayValue} />;
  }
  return (
    <>
      <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      />
    </>
  );
}

interface ProfilePhotoProps {
  guide: Guide;
  isEditing: boolean;
  uploadingPhoto: boolean;
  onUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

function ProfilePhoto({ guide, isEditing, uploadingPhoto, onUpload }: ProfilePhotoProps) {
  return (
    <div className="flex-shrink-0">
      <div className="mb-3 flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gray-200">
        {guide.profile_photo_url ? (
          <Image
            src={guide.profile_photo_url}
            alt={`${guide.first_name} ${guide.last_name}`}
            width={128}
            height={128}
            className="h-full w-full object-cover"
          />
        ) : (
          <svg className="h-16 w-16 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
              clipRule="evenodd"
            />
          </svg>
        )}
      </div>
      {isEditing && (
        <div className="text-center">
          <input
            type="file"
            accept="image/*"
            onChange={onUpload}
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

interface PersoonsgegevensProps {
  guide: Guide;
  formData: GuideFormData;
  editingSection: string | null;
  saving: boolean;
  uploadingPhoto: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onInputChange: (field: keyof GuideFormData, value: string) => void;
  onPhotoUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

function PersoonsgegevensSection({
  guide,
  formData,
  editingSection,
  saving,
  uploadingPhoto,
  onEdit,
  onSave,
  onCancel,
  onInputChange,
  onPhotoUpload,
}: PersoonsgegevensProps) {
  const isEditing = editingSection === 'persoonsgegevens';
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <SectionActions
          sectionName="persoonsgegevens"
          editingSection={editingSection}
          saving={saving}
          onEdit={onEdit}
          onSave={onSave}
          onCancel={onCancel}
        />
        <div className="flex gap-8">
          <div className="max-w-4xl flex-1">
            <PersoonsgegevensFields
              guide={guide}
              formData={formData}
              isEditing={isEditing}
              onInputChange={onInputChange}
            />
          </div>
          <ProfilePhoto
            guide={guide}
            isEditing={isEditing}
            uploadingPhoto={uploadingPhoto}
            onUpload={onPhotoUpload}
          />
        </div>
      </div>
    </div>
  );
}

interface PersoonsgegevensFieldsProps {
  guide: Guide;
  formData: GuideFormData;
  isEditing: boolean;
  onInputChange: (field: keyof GuideFormData, value: string) => void;
}

function PersoonsgegevensFields({
  guide,
  formData,
  isEditing,
  onInputChange,
}: PersoonsgegevensFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <EditableTextField
          label="Voornaam"
          isEditing={isEditing}
          value={formData.first_name}
          displayValue={guide.first_name}
          onChange={(value) => onInputChange('first_name', value)}
        />
      </div>
      <div>
        <EditableTextField
          label="Achternaam"
          isEditing={isEditing}
          value={formData.last_name}
          displayValue={guide.last_name}
          onChange={(value) => onInputChange('last_name', value)}
        />
      </div>
      <div>
        <GenderField
          label="Geslacht"
          isEditing={isEditing}
          value={formData.gender ?? ''}
          displayValue={formatGuideGender(guide.gender)}
          onChange={(value) => onInputChange('gender', value)}
        />
      </div>
      <div>
        <EditableTextField
          label="Geboortedatum"
          isEditing={isEditing}
          value={formData.date_of_birth ?? ''}
          displayValue={formatDate(guide.date_of_birth || '')}
          onChange={(value) => onInputChange('date_of_birth', value)}
          type="date"
        />
      </div>
      <div>
        <EditableTextField
          label="Nationaliteit"
          isEditing={isEditing}
          value={formData.nationality ?? ''}
          displayValue={guide.nationality || '-'}
          onChange={(value) => onInputChange('nationality', value)}
        />
      </div>
      <div>
        <PreferredLanguageField
          label="Voorkeurstaal"
          isEditing={isEditing}
          value={formData.preferred_language ?? ''}
          displayValue={guide.preferred_language || 'Nederlands'}
          onChange={(value) => onInputChange('preferred_language', value)}
        />
      </div>
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  isEditing: boolean;
  value: string;
  displayValue: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}

function SelectField({
  label,
  isEditing,
  value,
  displayValue,
  onChange,
  children,
}: SelectFieldProps) {
  if (!isEditing) {
    return <DataField label={label} value={displayValue} />;
  }
  return (
    <>
      <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        {children}
      </select>
    </>
  );
}

interface SimpleFieldProps {
  label: string;
  isEditing: boolean;
  value: string;
  displayValue: string;
  onChange: (value: string) => void;
}

function GenderField({ isEditing, value, displayValue, onChange }: SimpleFieldProps) {
  return (
    <SelectField
      label="Geslacht"
      isEditing={isEditing}
      value={value}
      displayValue={displayValue}
      onChange={onChange}
    >
      <option value="">Selecteer geslacht</option>
      <option value="male">Man</option>
      <option value="female">Vrouw</option>
    </SelectField>
  );
}

function PreferredLanguageField({ isEditing, value, displayValue, onChange }: SimpleFieldProps) {
  return (
    <SelectField
      label="Voorkeurstaal"
      isEditing={isEditing}
      value={value}
      displayValue={displayValue}
      onChange={onChange}
    >
      <option value="">Selecteer voorkeurstaal</option>
      <option value="Nederlands">Nederlands</option>
      <option value="Arabisch (darija)">Arabisch (darija)</option>
      <option value="Arabisch(فصحى)">Arabisch(&#x0641;&#x0635;&#x062D;&#x0649;)</option>
      <option value="Engels">Engels</option>
    </SelectField>
  );
}

interface ContactgegevensProps {
  guide: Guide;
  formData: GuideFormData;
  editingSection: string | null;
  saving: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onInputChange: (field: keyof GuideFormData, value: string) => void;
}

function ContactgegevensSection({
  guide,
  formData,
  editingSection,
  saving,
  onEdit,
  onSave,
  onCancel,
  onInputChange,
}: ContactgegevensProps) {
  const isEditing = editingSection === 'contactgegevens';
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <SectionActions
          sectionName="contactgegevens"
          editingSection={editingSection}
          saving={saving}
          onEdit={onEdit}
          onSave={onSave}
          onCancel={onCancel}
        />
        <div className="max-w-4xl">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <EditableTextField
                label="E-mailadres"
                isEditing={isEditing}
                value={formData.email}
                displayValue={guide.email}
                onChange={(value) => onInputChange('email', value)}
                type="email"
              />
            </div>
            <div>
              <EditableTextField
                label="Mobiel"
                isEditing={isEditing}
                value={formData.mobile}
                displayValue={guide.mobile || '-'}
                onChange={(value) => onInputChange('mobile', value)}
                type="tel"
              />
            </div>
            <div>
              <EditableTextField
                label="Adres"
                isEditing={isEditing}
                value={formData.address ?? ''}
                displayValue={guide.address || '-'}
                onChange={(value) => onInputChange('address', value)}
              />
            </div>
            <div>
              <EditableTextField
                label="Postcode"
                isEditing={isEditing}
                value={formData.postal_code ?? ''}
                displayValue={guide.postal_code || '-'}
                onChange={(value) => onInputChange('postal_code', value)}
              />
            </div>
            <div>
              <EditableTextField
                label="Stad"
                isEditing={isEditing}
                value={formData.city ?? ''}
                displayValue={guide.city || '-'}
                onChange={(value) => onInputChange('city', value)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface NoodcontactProps {
  guide: Guide;
  formData: GuideFormData;
  editingSection: string | null;
  saving: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onInputChange: (field: keyof GuideFormData, value: string) => void;
}

function NoodcontactSection({
  guide,
  formData,
  editingSection,
  saving,
  onEdit,
  onSave,
  onCancel,
  onInputChange,
}: NoodcontactProps) {
  const isEditing = editingSection === 'noodcontact';
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <SectionActions
          sectionName="noodcontact"
          editingSection={editingSection}
          saving={saving}
          onEdit={onEdit}
          onSave={onSave}
          onCancel={onCancel}
        />
        <div className="max-w-4xl">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Relatie</label>
              {isEditing ? (
                <select
                  value={formData.emergency_contact_relationship ?? ''}
                  onChange={(event) =>
                    onInputChange('emergency_contact_relationship', event.target.value)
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
              ) : (
                <p className="text-gray-900">{guide.emergency_contact_relationship || '-'}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
              {isEditing ? (
                <input
                  type="tel"
                  value={formData.emergency_contact_mobile ?? ''}
                  onChange={(event) =>
                    onInputChange('emergency_contact_mobile', event.target.value)
                  }
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
              ) : (
                <p className="text-gray-900">{guide.emergency_contact_mobile || '-'}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Volledige naam</label>
              {isEditing ? (
                <input
                  type="text"
                  value={formData.emergency_contact_name ?? ''}
                  onChange={(event) => onInputChange('emergency_contact_name', event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
              ) : (
                <p className="text-gray-900">{guide.emergency_contact_name || '-'}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface DocumentinformatieProps {
  guide: Guide;
  formData: GuideFormData;
  editingSection: string | null;
  saving: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onInputChange: (field: keyof GuideFormData, value: string) => void;
}

interface DocumentinformatieFieldsProps {
  guide: Guide;
  formData: GuideFormData;
  isEditing: boolean;
  onInputChange: (field: keyof GuideFormData, value: string) => void;
}

function PaspoortFields({
  guide,
  formData,
  isEditing,
  onInputChange,
}: DocumentinformatieFieldsProps) {
  return (
    <>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">Paspoortnummer</label>
        {isEditing ? (
          <input
            type="text"
            value={formData.passport_number ?? ''}
            onChange={(event) => onInputChange('passport_number', event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          />
        ) : (
          <p className="text-gray-900">{guide.passport_number || '-'}</p>
        )}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">Vervaldatum paspoort</label>
        {isEditing ? (
          <input
            type="date"
            value={formData.passport_expiry_date ?? ''}
            onChange={(event) => onInputChange('passport_expiry_date', event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          />
        ) : (
          <p className="text-gray-900">{formatDate(guide.passport_expiry_date || '')}</p>
        )}
      </div>
    </>
  );
}

function VisumFields({ guide, formData, isEditing, onInputChange }: DocumentinformatieFieldsProps) {
  return (
    <>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">Visum status</label>
        {isEditing ? (
          <select
            value={formData.visa_status ?? ''}
            onChange={(event) => onInputChange('visa_status', event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          >
            <option value="">Selecteer status</option>
            <option value="Valid">Geldig</option>
            <option value="Expired">Verlopen</option>
            <option value="Requested">Aangevraagd</option>
            <option value="To request">Nog aanvragen</option>
          </select>
        ) : (
          <p className="text-gray-900">{guide.visa_status || '-'}</p>
        )}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">Vervaldatum visum</label>
        {isEditing ? (
          <input
            type="date"
            value={formData.visa_expiry_date ?? ''}
            onChange={(event) => onInputChange('visa_expiry_date', event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          />
        ) : (
          <p className="text-gray-900">{formatDate(guide.visa_expiry_date || '')}</p>
        )}
      </div>
    </>
  );
}

function DocumentinformatieSection({
  guide,
  formData,
  editingSection,
  saving,
  onEdit,
  onSave,
  onCancel,
  onInputChange,
}: DocumentinformatieProps) {
  const isEditing = editingSection === 'documentinformatie';
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <SectionActions
          sectionName="documentinformatie"
          editingSection={editingSection}
          saving={saving}
          onEdit={onEdit}
          onSave={onSave}
          onCancel={onCancel}
        />
        <div className="max-w-4xl">
          <div className="grid grid-cols-2 gap-4">
            <PaspoortFields
              guide={guide}
              formData={formData}
              isEditing={isEditing}
              onInputChange={onInputChange}
            />
            <VisumFields
              guide={guide}
              formData={formData}
              isEditing={isEditing}
              onInputChange={onInputChange}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

interface MedischeProps {
  guide: Guide;
  formData: GuideFormData;
  editingSection: string | null;
  saving: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onInputChange: (field: keyof GuideFormData, value: string) => void;
}

function MedischeSection({
  guide,
  formData,
  editingSection,
  saving,
  onEdit,
  onSave,
  onCancel,
  onInputChange,
}: MedischeProps) {
  const isEditing = editingSection === 'medische';
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <SectionActions
          sectionName="medische"
          editingSection={editingSection}
          saving={saving}
          onEdit={onEdit}
          onSave={onSave}
          onCancel={onCancel}
        />
        <div className="max-w-4xl">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Medische aandoeningen
            </label>
            {isEditing ? (
              <textarea
                value={formData.medical_conditions ?? ''}
                onChange={(event) => onInputChange('medical_conditions', event.target.value)}
                rows={2}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                placeholder="Vermeld relevante medische informatie..."
              />
            ) : (
              <p className="text-gray-900">{guide.medical_conditions || 'Geen'}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ReizenSectionProps {
  travels: GuideTravel[];
  onNavigate: (travelId: string) => void;
}

function ReizenSection({ travels, onNavigate }: ReizenSectionProps) {
  return (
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
                  <TravelRow key={travel.id} travel={travel} onNavigate={onNavigate} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface TravelRowProps {
  travel: GuideTravel;
  onNavigate: (travelId: string) => void;
}

function TravelRow({ travel, onNavigate }: TravelRowProps) {
  return (
    <tr className="hover:bg-gray-50">
      <td className="px-6 py-4 text-base whitespace-nowrap text-gray-900">
        {formatDate(travel.travel_date)}
      </td>
      <td className="px-6 py-4 text-base whitespace-nowrap text-gray-900">{travel.travel_name}</td>
      <td className="px-6 py-4 text-base whitespace-nowrap text-gray-900">
        <span
          className={`inline-flex rounded-full px-2 text-sm leading-5 font-semibold ${getTravelStatusColor(travel.travel_status)}`}
        >
          {getTravelStatusLabel(travel.travel_status)}
        </span>
      </td>
      <td className="px-6 py-4 text-right text-base font-medium whitespace-nowrap">
        <button
          onClick={() => onNavigate(travel.id)}
          className="text-yellow-400 hover:text-yellow-600"
        >
          <Image
            src="/icons/Arrow_icon.png"
            alt="Navigate"
            width={40}
            height={40}
            className="h-[40px] w-[40px]"
          />
        </button>
      </td>
    </tr>
  );
}

interface DocumentenSectionProps {
  documents: GuideDocument[];
  showDocumentUpload: boolean;
  uploadingDocument: boolean;
  overwritingDocument: string | null;
  deletingDocument: string | null;
  onToggleUpload: () => void;
  onDocumentUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onDocumentOverwrite: (documentId: string, event: React.ChangeEvent<HTMLInputElement>) => void;
  onDocumentDelete: (documentId: string) => void;
}

function DocumentenSection({
  documents,
  showDocumentUpload,
  uploadingDocument,
  overwritingDocument,
  deletingDocument,
  onToggleUpload,
  onDocumentUpload,
  onDocumentOverwrite,
  onDocumentDelete,
}: DocumentenSectionProps) {
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Documenten</h2>
          <button
            onClick={onToggleUpload}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
          >
            Upload
          </button>
        </div>
        {showDocumentUpload && (
          <DocumentUploadForm
            uploadingDocument={uploadingDocument}
            onDocumentUpload={onDocumentUpload}
          />
        )}
        <DocumentTable
          documents={documents}
          overwritingDocument={overwritingDocument}
          deletingDocument={deletingDocument}
          onDocumentOverwrite={onDocumentOverwrite}
          onDocumentDelete={onDocumentDelete}
        />
      </div>
    </div>
  );
}

interface DocumentUploadFormProps {
  uploadingDocument: boolean;
  onDocumentUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

function DocumentUploadForm({ uploadingDocument, onDocumentUpload }: DocumentUploadFormProps) {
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
            accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
            onChange={onDocumentUpload}
            disabled={uploadingDocument}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 file:mr-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          />
        </div>
      </div>
      {uploadingDocument && (
        <div className="mt-3 text-sm text-gray-600">Document wordt ge&uuml;pload...</div>
      )}
    </div>
  );
}

interface DocumentTableProps {
  documents: GuideDocument[];
  overwritingDocument: string | null;
  deletingDocument: string | null;
  onDocumentOverwrite: (documentId: string, event: React.ChangeEvent<HTMLInputElement>) => void;
  onDocumentDelete: (documentId: string) => void;
}

function DocumentTable({
  documents,
  overwritingDocument,
  deletingDocument,
  onDocumentOverwrite,
  onDocumentDelete,
}: DocumentTableProps) {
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
              <td
                colSpan={3}
                className="px-6 py-4 text-center text-sm whitespace-nowrap text-gray-500"
              >
                Geen documenten gevonden.
              </td>
            </tr>
          ) : (
            documents.map((doc) => (
              <DocumentRow
                key={doc.id}
                document={doc}
                overwritingDocument={overwritingDocument}
                deletingDocument={deletingDocument}
                onDocumentOverwrite={onDocumentOverwrite}
                onDocumentDelete={onDocumentDelete}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

interface DocumentRowProps {
  document: GuideDocument;
  overwritingDocument: string | null;
  deletingDocument: string | null;
  onDocumentOverwrite: (documentId: string, event: React.ChangeEvent<HTMLInputElement>) => void;
  onDocumentDelete: (documentId: string) => void;
}

function DocumentRow({
  document,
  overwritingDocument,
  deletingDocument,
  onDocumentOverwrite,
  onDocumentDelete,
}: DocumentRowProps) {
  const isOverwriting = overwritingDocument === document.id;
  const isDeleting = deletingDocument === document.id;
  return (
    <tr className="hover:bg-gray-50">
      <td className="px-6 py-4 text-sm whitespace-nowrap text-gray-900">
        {document.document_name}
      </td>
      <td className="px-6 py-4 text-sm whitespace-nowrap text-gray-900">
        {formatDateTime(document.upload_date)}
      </td>
      <td className="px-6 py-4 text-sm font-medium whitespace-nowrap">
        <div className="flex items-center justify-end space-x-4" style={{ marginRight: '50px' }}>
          <button
            onClick={() => window.open(document.document_url, '_blank')}
            className="text-yellow-400 transition-colors hover:text-yellow-500"
            title="Document bekijken"
          >
            <ViewDocumentIcon />
          </button>
          <div className="relative flex items-center">
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
              onChange={(event) => onDocumentOverwrite(document.id, event)}
              disabled={isOverwriting}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              id={`overwrite-${document.id}`}
            />
            <button
              className={`text-yellow-400 transition-colors hover:text-yellow-500 ${isOverwriting ? 'cursor-not-allowed opacity-50' : ''}`}
              title="Document overschrijven"
              disabled={isOverwriting}
            >
              <OverwriteDocumentIcon />
            </button>
          </div>
          <button
            onClick={() => onDocumentDelete(document.id)}
            disabled={isDeleting}
            className={`text-red-500 transition-colors hover:text-red-600 ${isDeleting ? 'cursor-not-allowed opacity-50' : ''}`}
            title="Document verwijderen"
          >
            <DeleteDocumentIcon />
          </button>
        </div>
      </td>
    </tr>
  );
}

function ViewDocumentIcon() {
  return (
    <svg className="h-[40px] w-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
  );
}

function OverwriteDocumentIcon() {
  return (
    <svg className="h-[40px] w-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
  );
}

function DeleteDocumentIcon() {
  return (
    <svg className="h-[40px] w-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
      />
    </svg>
  );
}

function getVerificatieStatusColor(status: string | undefined): string {
  if (status === 'complete') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'pending') {
    return 'bg-yellow-100 text-yellow-800';
  }
  return 'bg-red-100 text-red-800';
}

function getAccountStatusLabel(status: string | undefined): string {
  return capitalizeFirst(status || 'pending');
}

interface ToegangSectionProps {
  guide: Guide;
  guideUser: User | null;
}

function ToegangSection({ guide, guideUser }: ToegangSectionProps) {
  const accountStatus = guideUser?.status || 'pending';
  const verificatieStatus = guide.document_verification_status;
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <SectionTitle title="Toegang &amp; appgebruik" className="mb-4" />
        <div className="max-w-4xl">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Accountstatus</label>
              <span
                className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${getStatusBadgeColor(accountStatus)}`}
              >
                {getAccountStatusLabel(accountStatus)}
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
              <p className="text-gray-900">{guide.app_version || '1.0.1'}</p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Verificatiestatus documenten
              </label>
              <span
                className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${getVerificatieStatusColor(verificatieStatus)}`}
              >
                {verificatieStatus ? capitalizeFirst(verificatieStatus) : 'Pending'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface BeheerSectionProps {
  guide: Guide;
  guideUser: User | null;
  saving: boolean;
  onResetPassword: () => void;
  onToggleStatus: () => void;
  onDeleteConfirm: (guideId: string) => void;
}

function BeheerSection({
  guide,
  guideUser,
  saving,
  onResetPassword,
  onToggleStatus,
  onDeleteConfirm,
}: BeheerSectionProps) {
  const toggleLabel = buildToggleLabel(saving, guideUser?.status);
  return (
    <div className="mb-6 rounded-lg bg-white shadow">
      <div className="p-6">
        <SectionTitle title="Beheer" className="mb-4" />
        <div className="flex flex-wrap gap-3">
          <button
            onClick={onResetPassword}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
          >
            Wachtwoord resetten
          </button>
          <button className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500">
            Opnieuw uitnodigen
          </button>
          <button
            onClick={onToggleStatus}
            disabled={saving}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {toggleLabel}
          </button>
          <button className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500">
            AVG anonimiseren
          </button>
          <button
            onClick={() => onDeleteConfirm(guide.id)}
            className="rounded bg-red-600 px-4 py-2 text-sm text-white transition-colors hover:bg-red-700"
          >
            Begeleider verwijderen
          </button>
        </div>
      </div>
    </div>
  );
}

function buildToggleLabel(saving: boolean, status: string | undefined): string {
  if (saving) {
    return 'Bezig...';
  }
  return status === 'active' ? 'Account deactiveren' : 'Account activeren';
}

// ─── Page Component ───────────────────────────────────────────────────────────

export default function GuideProfilePage() {
  const router = useRouter();
  const params = useParams();
  const guideId = params.guideId as string;

  const [guide, setGuide] = useState<Guide | null>(null);
  const [guideUser, setGuideUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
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
    first_name: '',
    last_name: '',
    email: '',
    mobile: '',
    status: 'active',
    profile_photo_url: '',
    date_of_birth: '',
    nationality: '',
    gender: '',
    preferred_language: 'Nederlands',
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
  });

  const loadGuideUserData = useCallback(async (guideData: GuideWithAuthUserId) => {
    if (!guideData.auth_user_id || !guideData.organization_id) {
      return;
    }
    try {
      const { data: fetchedGuideUser, error: supabaseError } = await supabase
        .from('users')
        .select('*')
        .eq('auth_user_id', guideData.auth_user_id)
        .eq('organization_id', guideData.organization_id)
        .maybeSingle();

      if (supabaseError) {
        console.error('Error loading guide user data:', supabaseError);
      } else {
        setGuideUser(fetchedGuideUser as User | null);
      }
    } catch (err: unknown) {
      console.error('Error loading guide user data:', err);
    }
  }, []);

  const loadExistingGuide = useCallback(
    async (organizationId: string) => {
      const guideData = await guideService.getById(guideId);

      if (guideData.organization_id !== organizationId) {
        setPageError('Je hebt geen toegang tot deze begeleider');
        return;
      }

      setGuide(guideData);
      setFormData(buildFormDataFromGuide(guideData, guideUser?.status));

      await loadGuideUserData(guideData as GuideWithAuthUserId);

      const [travelsData, documentsData] = await Promise.all([
        guideService.getTravelsByGuideId(guideId),
        guideService.getDocumentsByGuideId(guideId),
      ]);
      setTravels(travelsData);
      setDocuments(documentsData);
    },
    [guideId, guideUser?.status, loadGuideUserData],
  );

  const loadNewGuide = useCallback(async (organizationId: string) => {
    setGuide({
      id: '',
      first_name: '',
      last_name: '',
      email: '',
      mobile: '',
      profile_photo_url: undefined,
      organization_id: organizationId,
      auth_user_id: undefined,
      group_id: undefined,
      status: 'active',
      date_of_birth: '',
      nationality: '',
      gender: undefined,
      preferred_language: 'Nederlands',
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
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as Guide);
    setTravels([]);
    setDocuments([]);
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);

      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser) {
        router.push('/login');
        return;
      }

      const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
      if (!userData || !userData.organization_id) {
        setPageError('Geen organisatie gevonden voor deze gebruiker');
        return;
      }

      if (guideId === 'nieuw') {
        await loadNewGuide(userData.organization_id);
      } else {
        await loadExistingGuide(userData.organization_id);
      }
    } catch (err: unknown) {
      console.error('Error loading guide data:', err);
      setPageError('Er is een fout opgetreden bij het laden van de begeleider gegevens');
    } finally {
      setLoading(false);
    }
  }, [guideId, router, loadNewGuide, loadExistingGuide]);

  useEffect(() => {
    if (guideId) {
      loadData();
    }
  }, [guideId, loadData]);

  const handleInputChange = (field: keyof GuideFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const updateFormDataFromGuide = useCallback(
    (guideData: Guide) => {
      setFormData(buildFormDataFromGuide(guideData, guideUser?.status));
    },
    [guideUser?.status],
  );

  const handleEditSection = (section: string) => {
    if (guide) {
      updateFormDataFromGuide(guide);
    }
    setEditingSection(section);
  };

  const handleSaveSection = async (_section: string) => {
    if (!guide) {
      return;
    }

    try {
      setSaving(true);
      setPageError(null);

      const dataToSave: Partial<GuideFormData> = {
        ...formData,
        profile_photo_url: guide.profile_photo_url || formData.profile_photo_url || undefined,
        gender: (formData.gender as 'male' | 'female' | 'other' | undefined) || undefined,
      };

      const updatedGuide = await guideService.update(guide.id, dataToSave);
      setGuide(updatedGuide);
      setEditingSection(null);
      updateFormDataFromGuide(updatedGuide);
    } catch (err: unknown) {
      console.error('Error saving guide:', err);
      setPageError('Er is een fout opgetreden bij het opslaan van de begeleider');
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
      setPageError(null);

      const response = await fetch(`/api/guides/${guide.id}`, { method: 'DELETE' });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || 'Er is een fout opgetreden bij het verwijderen van de begeleider',
        );
      }

      router.push('/dashboard/organisator/begeleiders');
    } catch (err: unknown) {
      console.error('Error deleting guide:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het verwijderen van de begeleider';
      setPageError(message);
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
        `Weet je zeker dat je een wachtwoord-herstelmail wilt sturen naar ${guide.first_name} ${guide.last_name}?`,
      )
    ) {
      return;
    }

    try {
      const { error: supabaseError } = await supabase.functions.invoke('forgot-password', {
        body: { email: guide.email, platform: 'web' },
      });

      if (supabaseError) {
        throw supabaseError;
      }

      alert(`Er is een herstelmail verzonden naar ${guide.email}.`);
    } catch (err: unknown) {
      console.error('Error sending reset email:', err);
      alert('Er is iets misgegaan bij het versturen van de mail.');
    }
  };

  const handleToggleStatus = async () => {
    if (!guide || !guideUser) {
      return;
    }

    try {
      setSaving(true);
      setPageError(null);

      const newStatus = guideUser.status === 'active' ? 'inactive' : 'active';
      const updatedUser = await userService.updateStatus(guideUser.id, newStatus);
      setGuideUser(updatedUser as User);
    } catch (err: unknown) {
      console.error('Error updating guide status:', err);
      setPageError('Er is een fout opgetreden bij het wijzigen van de accountstatus');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !guide) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      setPageError('Alleen afbeeldingen zijn toegestaan');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPageError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      setUploadingPhoto(true);
      setPageError(null);

      const uploadData = new FormData();
      uploadData.append('file', file);
      uploadData.append('guideId', guide.id);

      const response = await fetch('/api/upload/profile-photo', {
        method: 'POST',
        body: uploadData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { url: photoUrl } = await response.json();
      const updatedGuide = await guideService.updateProfilePhoto(guide.id, photoUrl);
      setGuide(updatedGuide);
      setFormData((prev) => ({ ...prev, profile_photo_url: photoUrl }));
    } catch (err: unknown) {
      console.error('Error uploading photo:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van de foto',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const validateDocumentFile = (file: File): string | null => {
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
  };

  interface DocumentUploadParams {
    file: File;
    guideId: string;
    documentName: string;
    documentType: string;
  }

  const buildDocumentUploadPayload = (params: DocumentUploadParams): FormData => {
    const uploadData = new FormData();
    uploadData.append('file', params.file);
    uploadData.append('guideId', params.guideId);
    uploadData.append('documentName', params.documentName);
    if (params.documentType) {
      uploadData.append('documentType', params.documentType);
    }
    return uploadData;
  };

  const resetDocumentForm = () => {
    (document.getElementById('documentName') as HTMLInputElement).value = '';
    (document.getElementById('documentType') as HTMLSelectElement).value = '';
    (document.getElementById('documentFile') as HTMLInputElement).value = '';
  };

  const submitDocumentUpload = async (params: DocumentUploadParams) => {
    const uploadData = buildDocumentUploadPayload(params);
    const response = await fetch('/api/upload/guide-document', {
      method: 'POST',
      body: uploadData,
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Upload mislukt');
    }
    return response.json();
  };

  const handleDocumentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !guide) {
      return;
    }

    const documentName = (document.getElementById('documentName') as HTMLInputElement)?.value;
    const documentType = (document.getElementById('documentType') as HTMLSelectElement)?.value;

    if (!documentName) {
      setPageError('Document naam is vereist');
      return;
    }

    const validationError = validateDocumentFile(file);
    if (validationError) {
      setPageError(validationError);
      return;
    }

    try {
      setUploadingDocument(true);
      setPageError(null);
      const responseData = await submitDocumentUpload({
        file,
        guideId: guide.id,
        documentName,
        documentType,
      });
      const { document: newDocument } = responseData;
      setDocuments((prev) => [newDocument, ...prev]);
      setShowDocumentUpload(false);
      resetDocumentForm();
    } catch (err: unknown) {
      console.error('Error uploading document:', err);
      setPageError(
        err instanceof Error
          ? err.message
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

    const validationError = validateDocumentFile(file);
    if (validationError) {
      setPageError(validationError);
      return;
    }

    try {
      setOverwritingDocument(documentId);
      setPageError(null);

      const uploadData = new FormData();
      uploadData.append('file', file);
      uploadData.append('documentId', documentId);

      const response = await fetch('/api/upload/guide-document-overwrite', {
        method: 'POST',
        body: uploadData,
      });

      if (!response.ok) {
        const errorMessage = await parseOverwriteErrorMessage(response);
        throw new Error(errorMessage);
      }

      const responseData = await response.json();

      if (!responseData.document) {
        throw new Error('Geen document data ontvangen van server');
      }

      const { document: updatedDocument } = responseData;
      setDocuments((prev) => prev.map((doc) => (doc.id === documentId ? updatedDocument : doc)));
    } catch (err: unknown) {
      console.error('Error overwriting document:', err);
      setPageError(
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
      setPageError(null);

      const response = await fetch(`/api/guides/documents/${documentId}`, { method: 'DELETE' });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Fout bij het verwijderen van het document');
      }

      setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
    } catch (err: unknown) {
      console.error('Error deleting document:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het verwijderen van het document',
      );
    } finally {
      setDeletingDocument(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    if (guide) {
      updateFormDataFromGuide(guide);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="begeleiders" />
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

  if (pageError || !guide) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="begeleiders" />
        <PageContainer>
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="text-center">
              <h1 className="mb-4 text-2xl font-bold text-gray-900">Fout</h1>
              <p className="mb-6 text-gray-600">{pageError || 'Begeleider niet gevonden'}</p>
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
      <OrganizerHeader currentPage="begeleiders" />

      <PageContainer>
        <PageTitle title={`${guide.first_name} ${guide.last_name}`} />

        {pageError && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-600">{pageError}</p>
          </div>
        )}

        <PersoonsgegevensSection
          guide={guide}
          formData={formData}
          editingSection={editingSection}
          saving={saving}
          uploadingPhoto={uploadingPhoto}
          onEdit={() => handleEditSection('persoonsgegevens')}
          onSave={() => handleSaveSection('persoonsgegevens')}
          onCancel={handleCancelEdit}
          onInputChange={handleInputChange}
          onPhotoUpload={handlePhotoUpload}
        />

        <ContactgegevensSection
          guide={guide}
          formData={formData}
          editingSection={editingSection}
          saving={saving}
          onEdit={() => handleEditSection('contactgegevens')}
          onSave={() => handleSaveSection('contactgegevens')}
          onCancel={handleCancelEdit}
          onInputChange={handleInputChange}
        />

        <NoodcontactSection
          guide={guide}
          formData={formData}
          editingSection={editingSection}
          saving={saving}
          onEdit={() => handleEditSection('noodcontact')}
          onSave={() => handleSaveSection('noodcontact')}
          onCancel={handleCancelEdit}
          onInputChange={handleInputChange}
        />

        <DocumentinformatieSection
          guide={guide}
          formData={formData}
          editingSection={editingSection}
          saving={saving}
          onEdit={() => handleEditSection('documentinformatie')}
          onSave={() => handleSaveSection('documentinformatie')}
          onCancel={handleCancelEdit}
          onInputChange={handleInputChange}
        />

        <MedischeSection
          guide={guide}
          formData={formData}
          editingSection={editingSection}
          saving={saving}
          onEdit={() => handleEditSection('medische')}
          onSave={() => handleSaveSection('medische')}
          onCancel={handleCancelEdit}
          onInputChange={handleInputChange}
        />

        <ReizenSection
          travels={travels}
          onNavigate={(travelId) => router.push(`/dashboard/organisator/reizen/${travelId}`)}
        />

        <DocumentenSection
          documents={documents}
          showDocumentUpload={showDocumentUpload}
          uploadingDocument={uploadingDocument}
          overwritingDocument={overwritingDocument}
          deletingDocument={deletingDocument}
          onToggleUpload={() => setShowDocumentUpload(!showDocumentUpload)}
          onDocumentUpload={handleDocumentUpload}
          onDocumentOverwrite={handleDocumentOverwrite}
          onDocumentDelete={handleDeleteDocument}
        />

        <ToegangSection guide={guide} guideUser={guideUser} />

        <BeheerSection
          guide={guide}
          guideUser={guideUser}
          saving={saving}
          onResetPassword={handleResetPassword}
          onToggleStatus={handleToggleStatus}
          onDeleteConfirm={(guideIdToDelete) => setDeleteConfirmation(guideIdToDelete)}
        />

        <div className="flex justify-start">
          <button
            onClick={() => router.push('/dashboard/organisator/begeleiders')}
            className="px-4 py-2 text-gray-600 transition-colors hover:text-gray-800"
          >
            &larr; Terug naar Begeleiders
          </button>
        </div>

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

async function parseOverwriteErrorMessage(response: Response): Promise<string> {
  const defaultMessage = `HTTP ${response.status}: ${response.statusText}`;
  try {
    const errorData = await response.json();
    return errorData.error || 'Upload mislukt';
  } catch (parseErr: unknown) {
    console.error('Error parsing response:', parseErr);
    return defaultMessage;
  }
}
