'use client';

import { memo } from 'react';
import { useTranslations } from 'next-intl';

import { ChevronDown, ChevronUp, Info } from 'lucide-react';

import { MEDICAL_CONDITIONS } from '@/lib/constants/medical-conditions';
import { NATIONALITIES } from '@/lib/constants/nationalities';
import {
  EMERGENCY_RELATION_OPTIONS,
  GENDER_OPTIONS,
  MEDICAL_CONDITION_OPTIONS,
  NATIONALITY_OPTIONS,
} from '@/lib/i18n/option-labels';
import { personTypeByName } from '@/lib/services/booking/pricing/person-type-lookup';
import { isAskedForLanguages } from '@/lib/spoken-languages';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import SearchableSelect from '@/components/forms/SearchableSelect';
import { useOptionLabel } from '@/hooks/useOptionLabel';
import { usePersonTypeTexts } from '@/hooks/usePersonTypeTexts';

import PassportPhotoSection from './PassportPhotoSection';
import PassportSection from './PassportSection';
import { DateField, TextField } from './ProfileFormFields';
import SpokenLanguagesSection from './SpokenLanguagesSection';

import type { Settings } from './ProfileFormFields';
import type { PersonTypeSource, PersonTypeTexts } from '@/lib/booking-settings/person-type-display';
import type { Translate } from '@/lib/i18n/translate';
import type { PersonTypeConfig } from '@/lib/types/person-type';

export type { Settings };

export interface BookingPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
  birthdate: string | null;
  gender: string | null;
  phone: string | null;
  country_code: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
  person_type_label: string | null;
  /** Card #752: the category frozen at booking; a baby is not asked for languages. */
  person_type_category?: string | null;
  preferred_roomtype: string | null;
  /** Card #865: the booked room of this type the person sleeps in. */
  preferred_room_number?: number | null;
  emergency_contact_name: string | null;
  emergency_contact_mobile: string | null;
  emergency_contact_relationship: string | null;
  passport_document_url: string | null;
  /** Card #605: draft passport photo; optional so older callers keep compiling. */
  passport_photo_url?: string | null;
  nationality: string | null;
  passport_number: string | null;
  passport_expiry_date: string | null;
  medical_conditions: string | null;
  wheelchair: boolean | null;
  /** Card #735: the draft choice; NULL = not asked yet. */
  spoken_languages?: string[] | null;
}

export interface PilgrimFormData {
  gender: 'male' | 'female' | '';
  firstName: string;
  lastName: string;
  birthdate: string;
  nationality: string;
  email: string;
  phone: string;
  countryCode: string;
  address: string;
  postalCode: string;
  city: string;
  passportNumber: string;
  passportExpiry: string;
  passportFile: File | null;
  passportDocumentUrl: string | null;
  passportUploading: boolean;
  passportPhotoFile: File | null;
  passportPhotoUrl: string | null;
  passportPhotoUploading: boolean;
  passportPhotoMissing: boolean;
  diet: string;
  medicalCondition: string[];
  wheelchair: boolean;
  useMainBookerData: boolean;
  useMainBookerAddress: boolean;
  assignedRoom: string;
  /** Card #865: the booked room of that type; no number = not chosen. */
  assignedRoomNumber?: number | null;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  useMainBookerEmergencyContact: boolean;
  /** Card #735: chosen language codes, first = main. */
  spokenLanguages?: string[];
  spokenLanguagesError?: string | null;
}

interface PilgrimCardProps {
  pilgrim: BookingPilgrim;
  index: number;
  isExpanded: boolean;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  showTooltip: string | null;
  personTypes: PersonTypeConfig[];
  onToggle: (pilgrimId: string) => void;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
  onShowTooltip: (pilgrimId: string | null) => void;
}

interface PilgrimTypeInput {
  pilgrim: BookingPilgrim;
  index: number;
  isMain: boolean;
  personTypes: PersonTypeConfig[];
}

// Card #703: the default person types are shown translated; text an organisation typed stays as typed.
interface PilgrimTypeTranslators {
  personTexts: (person: PersonTypeSource) => PersonTypeTexts;
  translateType: Translate;
}

function derivePilgrimType(input: PilgrimTypeInput, translators: PilgrimTypeTranslators): string {
  const label = input.pilgrim.person_type_label?.trim();
  if (!label) {
    return derivePilgrimTypeFallback(input, translators.translateType);
  }
  const personType = personTypeByName(input.personTypes, label);
  if (!personType) {
    return label;
  }
  return translators.personTexts({
    name: label,
    label_singular: personType.label_singular,
    category: personType.category,
  }).singular;
}

function derivePilgrimTypeFallback(
  { pilgrim, index, isMain }: PilgrimTypeInput,
  translateType: Translate,
): string {
  const adult = translateType('adult.singular');
  if (index === 0 || isMain || !pilgrim.birthdate) {
    return adult;
  }
  const age = new Date().getFullYear() - new Date(pilgrim.birthdate).getFullYear();
  return age >= 18 ? adult : translateType('child.singular');
}

function CompleteProfilePilgrimCardComponent({
  pilgrim,
  index,
  isExpanded,
  pilgrimData,
  settings,
  showTooltip,
  personTypes,
  onToggle,
  onUpdate,
  onShowTooltip,
}: PilgrimCardProps) {
  const personTexts = usePersonTypeTexts();
  const translateType = useTranslations('public.booking.personTypes');
  const isMain = pilgrim.type === 'main';
  const pilgrimType = derivePilgrimType(
    { pilgrim, index, isMain, personTypes },
    { personTexts, translateType },
  );

  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-lg">
      <PilgrimCardHeader
        pilgrim={pilgrim}
        index={index}
        isMain={isMain}
        isExpanded={isExpanded}
        pilgrimType={pilgrimType}
        onToggle={onToggle}
      />
      {isExpanded && (
        <PilgrimCardBody
          pilgrim={pilgrim}
          index={index}
          isMain={isMain}
          pilgrimData={pilgrimData}
          settings={settings}
          showTooltip={showTooltip}
          onUpdate={onUpdate}
          onShowTooltip={onShowTooltip}
        />
      )}
    </div>
  );
}

const CompleteProfilePilgrimCard = memo(CompleteProfilePilgrimCardComponent);
export default CompleteProfilePilgrimCard;

interface PilgrimCardHeaderProps {
  pilgrim: BookingPilgrim;
  index: number;
  isMain: boolean;
  isExpanded: boolean;
  pilgrimType: string;
  onToggle: (pilgrimId: string) => void;
}

function PilgrimCardHeader({
  pilgrim,
  index,
  isMain,
  isExpanded,
  pilgrimType,
  onToggle,
}: PilgrimCardHeaderProps) {
  const translate = useTranslations('public.completeProfile.card');
  const translateBooking = useTranslations('bookings.amend.personsStep');
  return (
    <button
      type="button"
      onClick={() => onToggle(pilgrim.id)}
      className="flex w-full items-center justify-between px-6 py-6 transition-colors hover:bg-gray-50"
    >
      <div className="flex items-center gap-3">
        <span className="text-lg font-semibold text-gray-900">
          {translate('title', { number: index + 1, type: pilgrimType })}
        </span>
        {isMain && (
          <span className="rounded bg-amber-100 px-2 py-1 text-sm font-medium text-amber-800">
            {translateBooking('mainBooker')}
          </span>
        )}
      </div>
      {isExpanded ? (
        <ChevronUp className="h-5 w-5 text-gray-500" />
      ) : (
        <ChevronDown className="h-5 w-5 text-gray-500" />
      )}
    </button>
  );
}

interface PilgrimCardBodyProps {
  pilgrim: BookingPilgrim;
  index: number;
  isMain: boolean;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  showTooltip: string | null;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
  onShowTooltip: (pilgrimId: string | null) => void;
}

interface DocumentSectionsProps {
  pilgrim: BookingPilgrim;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function describePilgrimForPhoto(pilgrimData: PilgrimFormData, fallback: string): string {
  return `${pilgrimData.firstName || ''} ${pilgrimData.lastName || ''}`.trim() || fallback;
}

function DocumentSections({ pilgrim, pilgrimData, settings, onUpdate }: DocumentSectionsProps) {
  const translate = useTranslations('public.completeProfile.card');
  return (
    <>
      <PassportSection
        pilgrimId={pilgrim.id}
        values={pilgrimData}
        settings={settings}
        onChange={(field, value) => onUpdate(pilgrim.id, field, value)}
      />
      <PassportPhotoSection
        pilgrimId={pilgrim.id}
        pilgrimName={describePilgrimForPhoto(pilgrimData, translate('thisPilgrim'))}
        values={pilgrimData}
        settings={settings}
        onChange={(field, value) => onUpdate(pilgrim.id, field, value)}
      />
      <MedicalSection
        pilgrim={pilgrim}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
      {isAskedForLanguages(pilgrim) && (
        <SpokenLanguagesSection
          pilgrimId={pilgrim.id}
          pilgrimData={pilgrimData}
          borderColor={settings.buttonColor}
          onUpdate={onUpdate}
        />
      )}
    </>
  );
}

function PilgrimSections({
  pilgrim,
  index,
  isMain,
  pilgrimData,
  settings,
  showTooltip,
  onUpdate,
  onShowTooltip,
}: PilgrimCardBodyProps) {
  return (
    <div className="space-y-6">
      <PersonalSection
        pilgrim={pilgrim}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
      <ContactSection
        pilgrim={pilgrim}
        isMain={isMain}
        pilgrimData={pilgrimData}
        settings={settings}
        showTooltip={showTooltip}
        onUpdate={onUpdate}
        onShowTooltip={onShowTooltip}
      />
      <AddressSection
        pilgrim={pilgrim}
        index={index}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
      <EmergencySection
        pilgrim={pilgrim}
        index={index}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
      <DocumentSections
        pilgrim={pilgrim}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
    </div>
  );
}

function PilgrimCardBody({
  pilgrim,
  index,
  isMain,
  pilgrimData,
  settings,
  showTooltip,
  onUpdate,
  onShowTooltip,
}: PilgrimCardBodyProps) {
  return (
    <div className="border-t border-gray-200 px-6 py-6">
      <PilgrimSections
        pilgrim={pilgrim}
        index={index}
        isMain={isMain}
        pilgrimData={pilgrimData}
        settings={settings}
        showTooltip={showTooltip}
        onUpdate={onUpdate}
        onShowTooltip={onShowTooltip}
      />
    </div>
  );
}

interface PersonalSectionProps {
  pilgrim: BookingPilgrim;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function PersonalSection({ pilgrim, pilgrimData, settings, onUpdate }: PersonalSectionProps) {
  const translateSection = useTranslations('pilgrims.new.sections');
  const translateField = useTranslations('pilgrims.new.fields');
  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">{translateSection('personal')}</h3>
      <div className="space-y-4">
        <GenderField
          pilgrim={pilgrim}
          pilgrimData={pilgrimData}
          settings={settings}
          onUpdate={onUpdate}
        />
        <TextField
          label={translateField('firstName')}
          value={pilgrimData.firstName || ''}
          onChange={(val) => onUpdate(pilgrim.id, 'firstName', val)}
          settings={settings}
          required
        />
        <TextField
          label={translateField('lastName')}
          value={pilgrimData.lastName || ''}
          onChange={(val) => onUpdate(pilgrim.id, 'lastName', val)}
          settings={settings}
          required
        />
        <DateField
          label={translateField('dateOfBirth')}
          value={pilgrimData.birthdate || ''}
          onChange={(val) => onUpdate(pilgrim.id, 'birthdate', val)}
          settings={settings}
          required
        />
        <NationalityField
          pilgrim={pilgrim}
          pilgrimData={pilgrimData}
          settings={settings}
          onUpdate={onUpdate}
        />
      </div>
    </div>
  );
}

interface FieldProps {
  pilgrim: BookingPilgrim;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function GenderField({ pilgrim, pilgrimData, settings, onUpdate }: FieldProps) {
  const translateField = useTranslations('pilgrims.new.fields');
  const optionLabel = useOptionLabel();
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">
        {translateField('gender')}
      </label>
      <div className="flex gap-12 lg:pt-3">
        <label className="flex items-center">
          <input
            type="radio"
            name={`gender-${pilgrim.id}`}
            value="male"
            checked={pilgrimData.gender === 'male'}
            onChange={(e) => onUpdate(pilgrim.id, 'gender', e.target.value)}
            className="me-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
            required
          />
          {optionLabel(GENDER_OPTIONS, 'male')}
        </label>
        <label className="flex items-center">
          <input
            type="radio"
            name={`gender-${pilgrim.id}`}
            value="female"
            checked={pilgrimData.gender === 'female'}
            onChange={(e) => onUpdate(pilgrim.id, 'gender', e.target.value)}
            className="me-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
            required
          />
          {optionLabel(GENDER_OPTIONS, 'female')}
        </label>
      </div>
    </div>
  );
}

function NationalityField({ pilgrim, pilgrimData, settings, onUpdate }: FieldProps) {
  const translate = useTranslations('public.completeProfile.fields');
  const translateField = useTranslations('pilgrims.new.fields');
  const optionLabel = useOptionLabel();
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">
        {translateField('nationality')}
      </label>
      <SearchableSelect
        value={pilgrimData.nationality || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'nationality', val)}
        options={NATIONALITIES}
        getOptionLabel={(nationality) => optionLabel(NATIONALITY_OPTIONS, nationality)}
        placeholder={translate('searchNationality')}
        className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
        style={{ borderColor: settings.buttonColor }}
        required
      />
    </div>
  );
}

interface ContactSectionProps {
  pilgrim: BookingPilgrim;
  isMain: boolean;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  showTooltip: string | null;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
  onShowTooltip: (pilgrimId: string | null) => void;
}

interface MobileFieldProps {
  pilgrim: BookingPilgrim;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function MobileField({ pilgrim, pilgrimData, settings, onUpdate }: MobileFieldProps) {
  const translateField = useTranslations('pilgrims.new.fields');
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">
        {translateField('mobile')}
      </label>
      <MobileWithCountryField
        countryCode={pilgrimData.countryCode}
        phone={pilgrimData.phone || ''}
        onCountryChange={(val) => onUpdate(pilgrim.id, 'countryCode', val)}
        onPhoneChange={(val) => onUpdate(pilgrim.id, 'phone', val)}
        borderColor={settings.buttonColor}
        required
      />
    </div>
  );
}

function ContactSection({
  pilgrim,
  isMain,
  pilgrimData,
  settings,
  showTooltip,
  onUpdate,
  onShowTooltip,
}: ContactSectionProps) {
  const translateSection = useTranslations('pilgrims.new.sections');
  const translateField = useTranslations('pilgrims.new.fields');
  const showContactFields = !pilgrimData.useMainBookerData || isMain;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
        <h3 className="text-lg font-semibold text-gray-900">{translateSection('contact')}</h3>
        {!isMain && (
          <MainBookerDataCheckbox
            pilgrim={pilgrim}
            pilgrimData={pilgrimData}
            settings={settings}
            showTooltip={showTooltip}
            onUpdate={onUpdate}
            onShowTooltip={onShowTooltip}
          />
        )}
      </div>
      {showContactFields && (
        <div className="space-y-4">
          <TextField
            label={translateField('email')}
            value={pilgrimData.email || ''}
            onChange={(val) => onUpdate(pilgrim.id, 'email', val)}
            settings={settings}
            type="email"
            required
          />
          <MobileField
            pilgrim={pilgrim}
            pilgrimData={pilgrimData}
            settings={settings}
            onUpdate={onUpdate}
          />
        </div>
      )}
    </div>
  );
}

interface MainBookerDataCheckboxProps {
  pilgrim: BookingPilgrim;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  showTooltip: string | null;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
  onShowTooltip: (pilgrimId: string | null) => void;
}

function MainBookerDataCheckbox({
  pilgrim,
  pilgrimData,
  settings,
  showTooltip,
  onUpdate,
  onShowTooltip,
}: MainBookerDataCheckboxProps) {
  const translate = useTranslations('public.completeProfile.card');
  return (
    <div className="relative flex items-center gap-2">
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={pilgrimData.useMainBookerData || false}
          onChange={(e) => onUpdate(pilgrim.id, 'useMainBookerData', e.target.checked)}
          className="h-4 w-4"
          style={{ accentColor: settings.buttonColor }}
        />
        <span className="text-base text-gray-700">{translate('useMainBookerData')}</span>
      </label>
      <TooltipButton
        pilgrimId={pilgrim.id}
        showTooltip={showTooltip}
        onShowTooltip={onShowTooltip}
      />
    </div>
  );
}

interface TooltipButtonProps {
  pilgrimId: string;
  showTooltip: string | null;
  onShowTooltip: (pilgrimId: string | null) => void;
}

function TooltipButton({ pilgrimId, showTooltip, onShowTooltip }: TooltipButtonProps) {
  const translate = useTranslations('public.completeProfile.card');
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onShowTooltip(showTooltip === pilgrimId ? null : pilgrimId)}
        onMouseEnter={() => onShowTooltip(pilgrimId)}
        onMouseLeave={() => onShowTooltip(null)}
        className="focus:outline-none"
        aria-label={translate('moreInfo')}
      >
        <Info className="h-4 w-4 cursor-help text-gray-400 transition-colors hover:text-gray-600" />
      </button>
      {showTooltip === pilgrimId && (
        <div className="absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 md:w-80">
          <div className="rounded bg-black/90 p-3 text-base text-white shadow-lg">
            {translate('appLoginTooltip')}
          </div>
          <div className="absolute top-full left-1/2 h-0 w-0 -translate-x-1/2 border-t-4 border-r-4 border-l-4 border-transparent border-t-black/90"></div>
        </div>
      )}
    </div>
  );
}

interface AddressSectionProps {
  pilgrim: BookingPilgrim;
  index: number;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function AddressFields({ pilgrim, pilgrimData, settings, onUpdate }: AddressSectionProps) {
  const translateField = useTranslations('pilgrims.new.fields');
  return (
    <>
      <TextField
        label={translateField('address')}
        value={pilgrimData.address || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'address', val)}
        settings={settings}
        required
      />
      <TextField
        label={translateField('postalCode')}
        value={pilgrimData.postalCode || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'postalCode', val)}
        settings={settings}
        direction="ltr"
        required
      />
      <TextField
        label={translateField('city')}
        value={pilgrimData.city || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'city', val)}
        settings={settings}
        required
      />
    </>
  );
}

function AddressSection({ pilgrim, index, pilgrimData, settings, onUpdate }: AddressSectionProps) {
  const translate = useTranslations('public.completeProfile');
  const showAddressFromMainBooker = pilgrimData.useMainBookerAddress && index > 0;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
        <h3 className="text-lg font-semibold text-gray-900">{translate('sections.address')}</h3>
        {index > 0 && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={pilgrimData.useMainBookerAddress || false}
              onChange={(e) => onUpdate(pilgrim.id, 'useMainBookerAddress', e.target.checked)}
              className="h-4 w-4"
              style={{ accentColor: settings.buttonColor }}
            />
            <span className="text-base text-gray-700">
              {translate('card.useMainBookerAddress')}
            </span>
          </label>
        )}
      </div>
      <div className="space-y-4">
        {showAddressFromMainBooker ? (
          <div className="text-base text-gray-500 italic">
            {translate('card.addressFromMainBooker')}
          </div>
        ) : (
          <AddressFields
            pilgrim={pilgrim}
            index={index}
            pilgrimData={pilgrimData}
            settings={settings}
            onUpdate={onUpdate}
          />
        )}
      </div>
    </div>
  );
}

interface EmergencySectionProps {
  pilgrim: BookingPilgrim;
  index: number;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function EmergencyFields({ pilgrim, pilgrimData, settings, onUpdate }: EmergencySectionProps) {
  const translate = useTranslations('public.completeProfile.fields');
  const translateField = useTranslations('pilgrims.new.fields');
  return (
    <>
      <TextField
        label={translate('emergencyName')}
        value={pilgrimData.emergencyContactName || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'emergencyContactName', val)}
        settings={settings}
        required
      />
      <EmergencyRelationField
        pilgrim={pilgrim}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
      <TextField
        label={translateField('mobile')}
        value={pilgrimData.emergencyContactPhone || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'emergencyContactPhone', val)}
        settings={settings}
        type="tel"
        required
      />
    </>
  );
}

function EmergencySection({
  pilgrim,
  index,
  pilgrimData,
  settings,
  onUpdate,
}: EmergencySectionProps) {
  const translate = useTranslations('public.completeProfile.card');
  const translateSection = useTranslations('pilgrims.new.sections');
  const showEmergencyFromMainBooker = pilgrimData.useMainBookerEmergencyContact && index > 0;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
        <h3 className="text-lg font-semibold text-gray-900">{translateSection('emergency')}</h3>
        {index > 0 && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={pilgrimData.useMainBookerEmergencyContact || false}
              onChange={(e) =>
                onUpdate(pilgrim.id, 'useMainBookerEmergencyContact', e.target.checked)
              }
              className="h-4 w-4"
              style={{ accentColor: settings.buttonColor }}
            />
            <span className="text-base text-gray-700">{translate('useMainBookerEmergency')}</span>
          </label>
        )}
      </div>
      <div className="space-y-4">
        {showEmergencyFromMainBooker ? (
          <div className="text-base text-gray-500">{translate('emergencyFromMainBooker')}</div>
        ) : (
          <EmergencyFields
            pilgrim={pilgrim}
            index={index}
            pilgrimData={pilgrimData}
            settings={settings}
            onUpdate={onUpdate}
          />
        )}
      </div>
    </div>
  );
}

function EmergencyRelationField({ pilgrim, pilgrimData, settings, onUpdate }: FieldProps) {
  const translateField = useTranslations('pilgrims.new.fields');
  const translatePlaceholder = useTranslations('pilgrims.new.placeholders');
  const optionLabel = useOptionLabel();
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">
        {translateField('relationship')}
      </label>
      <select
        value={pilgrimData.emergencyContactRelation || ''}
        onChange={(e) => onUpdate(pilgrim.id, 'emergencyContactRelation', e.target.value)}
        className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
        style={{ borderColor: settings.buttonColor }}
        required
      >
        <option value="">{translatePlaceholder('relationship')}</option>
        {Object.keys(EMERGENCY_RELATION_OPTIONS.slugs).map((relation) => (
          <option key={relation} value={relation}>
            {optionLabel(EMERGENCY_RELATION_OPTIONS, relation)}
          </option>
        ))}
      </select>
    </div>
  );
}

interface MedicalSectionProps {
  pilgrim: BookingPilgrim;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function MedicalSection({ pilgrim, pilgrimData, settings, onUpdate }: MedicalSectionProps) {
  const translate = useTranslations('public.completeProfile.fields');
  const translateSection = useTranslations('pilgrims.new.sections');
  const optionLabel = useOptionLabel();
  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">{translateSection('medical')}</h3>
      <div className="space-y-4">
        <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
          <label className="text-base font-medium text-gray-700 lg:pt-3">
            {translate('medicalConditions')}
          </label>
          <SearchableSelect
            value={pilgrimData.medicalCondition || []}
            onChange={(val) => onUpdate(pilgrim.id, 'medicalCondition', val)}
            options={MEDICAL_CONDITIONS}
            getOptionLabel={(condition) => optionLabel(MEDICAL_CONDITION_OPTIONS, condition)}
            placeholder={translate('searchCondition')}
            className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
            style={{ borderColor: settings.buttonColor }}
            openUpwards={true}
            isMulti={true}
          />
        </div>
        <WheelchairField
          pilgrim={pilgrim}
          pilgrimData={pilgrimData}
          settings={settings}
          onUpdate={onUpdate}
        />
      </div>
    </div>
  );
}

function WheelchairField({ pilgrim, pilgrimData, settings, onUpdate }: FieldProps) {
  const translate = useTranslations('public.completeProfile.fields');
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">
        {translate('wheelchair')}
      </label>
      <div className="flex gap-12 lg:pt-3">
        <label className="flex items-center">
          <input
            type="radio"
            name={`wheelchair-${pilgrim.id}`}
            value="false"
            checked={!pilgrimData.wheelchair}
            onChange={() => onUpdate(pilgrim.id, 'wheelchair', false)}
            className="me-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
          />
          {translate('no')}
        </label>
        <label className="flex items-center">
          <input
            type="radio"
            name={`wheelchair-${pilgrim.id}`}
            value="true"
            checked={pilgrimData.wheelchair}
            onChange={() => onUpdate(pilgrim.id, 'wheelchair', true)}
            className="me-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
          />
          {translate('yes')}
        </label>
      </div>
    </div>
  );
}
