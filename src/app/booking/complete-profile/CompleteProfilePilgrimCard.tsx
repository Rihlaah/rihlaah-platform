'use client';

import { memo } from 'react';

import { ChevronDown, ChevronUp, Info } from 'lucide-react';

import { MEDICAL_CONDITIONS } from '@/lib/constants/medical-conditions';
import { NATIONALITIES } from '@/lib/constants/nationalities';
import { personTypeByName } from '@/lib/services/booking/pricing/person-type-lookup';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import SearchableSelect from '@/components/forms/SearchableSelect';

import type { PersonTypeConfig } from '@/lib/types/person-type';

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
  preferred_roomtype: string | null;
  emergency_contact_name: string | null;
  emergency_contact_mobile: string | null;
  emergency_contact_relationship: string | null;
  passport_document_url: string | null;
  nationality: string | null;
  passport_number: string | null;
  passport_expiry_date: string | null;
  medical_conditions: string | null;
  wheelchair: boolean | null;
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
  diet: string;
  medicalCondition: string[];
  wheelchair: boolean;
  useMainBookerData: boolean;
  useMainBookerAddress: boolean;
  assignedRoom: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  useMainBookerEmergencyContact: boolean;
}

export interface Settings {
  primaryColor: string;
  buttonColor: string;
  backgroundColor: string;
  headerBackgroundColor: string;
  logoUrl: string | null;
  secondaryColor: string;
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

function derivePilgrimType({ pilgrim, index, isMain, personTypes }: PilgrimTypeInput): string {
  const label = pilgrim.person_type_label?.trim();
  if (!label) {
    return derivePilgrimTypeFallback(pilgrim, index, isMain);
  }
  return personTypeByName(personTypes, label)?.label_singular ?? label;
}

function derivePilgrimTypeFallback(
  pilgrim: BookingPilgrim,
  index: number,
  isMain: boolean,
): string {
  if (index === 0 || isMain) {
    return 'Volwassene';
  }
  if (!pilgrim.birthdate) {
    return 'Volwassene';
  }
  const age = new Date().getFullYear() - new Date(pilgrim.birthdate).getFullYear();
  return age >= 18 ? 'Volwassene' : 'Kind';
}

function renderPassportUploadLabel(pilgrimFormData: PilgrimFormData) {
  if (pilgrimFormData.passportUploading && pilgrimFormData.passportFile) {
    return (
      <span className="block max-w-[180px] truncate" title={pilgrimFormData.passportFile.name}>
        Uploaden… {pilgrimFormData.passportFile.name}
      </span>
    );
  }
  if (pilgrimFormData.passportDocumentUrl) {
    return '✓ Document geüpload';
  }
  if (pilgrimFormData.passportFile) {
    return (
      <span className="block max-w-[180px] truncate" title={pilgrimFormData.passportFile.name}>
        ✓ {pilgrimFormData.passportFile.name}
      </span>
    );
  }
  return 'Bestand kiezen';
}

function formatIsoToDisplay(isoValue: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoValue)) {
    const [year, month, day] = isoValue.split('-');
    return `${day}-${month}-${year}`;
  }
  return isoValue;
}

function parseDisplayToIso(displayValue: string): string | null {
  if (/^\d{2}-\d{2}-\d{4}$/.test(displayValue)) {
    const [day, month, year] = displayValue.split('-');
    return `${year}-${month}-${day}`;
  }
  return null;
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
  const isMain = pilgrim.type === 'main';
  const pilgrimType = derivePilgrimType({ pilgrim, index, isMain, personTypes });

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
  return (
    <button
      type="button"
      onClick={() => onToggle(pilgrim.id)}
      className="flex w-full items-center justify-between px-6 py-6 transition-colors hover:bg-gray-50"
    >
      <div className="flex items-center gap-3">
        <span className="text-lg font-semibold text-gray-900">
          Pelgrim {index + 1} ({pilgrimType})
        </span>
        {isMain && (
          <span className="rounded bg-amber-100 px-2 py-1 text-sm font-medium text-amber-800">
            Hoofdboeker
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

function DocumentSections({ pilgrim, pilgrimData, settings, onUpdate }: DocumentSectionsProps) {
  return (
    <>
      <PassportSection
        pilgrim={pilgrim}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
      <MedicalSection
        pilgrim={pilgrim}
        pilgrimData={pilgrimData}
        settings={settings}
        onUpdate={onUpdate}
      />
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
  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">Persoonsgegevens</h3>
      <div className="space-y-4">
        <GenderField
          pilgrim={pilgrim}
          pilgrimData={pilgrimData}
          settings={settings}
          onUpdate={onUpdate}
        />
        <TextField
          label="Voornaam *"
          value={pilgrimData.firstName || ''}
          onChange={(val) => onUpdate(pilgrim.id, 'firstName', val)}
          settings={settings}
          required
        />
        <TextField
          label="Achternaam *"
          value={pilgrimData.lastName || ''}
          onChange={(val) => onUpdate(pilgrim.id, 'lastName', val)}
          settings={settings}
          required
        />
        <DateField
          label="Geboortedatum *"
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
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">Geslacht *</label>
      <div className="flex gap-12 lg:pt-3">
        <label className="flex items-center">
          <input
            type="radio"
            name={`gender-${pilgrim.id}`}
            value="male"
            checked={pilgrimData.gender === 'male'}
            onChange={(e) => onUpdate(pilgrim.id, 'gender', e.target.value)}
            className="mr-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
            required
          />
          Man
        </label>
        <label className="flex items-center">
          <input
            type="radio"
            name={`gender-${pilgrim.id}`}
            value="female"
            checked={pilgrimData.gender === 'female'}
            onChange={(e) => onUpdate(pilgrim.id, 'gender', e.target.value)}
            className="mr-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
            required
          />
          Vrouw
        </label>
      </div>
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  settings: Settings;
  required?: boolean;
  type?: 'text' | 'email' | 'tel';
}

function TextField({ label, value, onChange, settings, required, type = 'text' }: TextFieldProps) {
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
        style={{ borderColor: settings.buttonColor }}
        required={required}
      />
    </div>
  );
}

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  settings: Settings;
  required?: boolean;
}

function DateField({ label, value, onChange, settings, required }: DateFieldProps) {
  const displayValue = formatIsoToDisplay(value);

  function handleMobileChange(rawValue: string) {
    const isoValue = parseDisplayToIso(rawValue);
    onChange(isoValue ?? rawValue);
  }

  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">{label}</label>
      <div className="w-full">
        <input
          type="date"
          value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          className="hidden w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:block"
          style={{ borderColor: settings.buttonColor }}
          required={required}
        />
        <input
          type="text"
          placeholder="dd-mm-jjjj"
          maxLength={10}
          inputMode="numeric"
          value={displayValue}
          onChange={(e) => handleMobileChange(e.target.value)}
          className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:hidden"
          style={{ borderColor: settings.buttonColor }}
          required={required}
        />
      </div>
    </div>
  );
}

function NationalityField({ pilgrim, pilgrimData, settings, onUpdate }: FieldProps) {
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">Nationaliteit *</label>
      <SearchableSelect
        value={pilgrimData.nationality || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'nationality', val)}
        options={NATIONALITIES}
        placeholder="Zoek nationaliteit..."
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
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">Mobiel *</label>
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
  const showContactFields = !pilgrimData.useMainBookerData || isMain;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
        <h3 className="text-lg font-semibold text-gray-900">Contactgegevens</h3>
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
            label="E-mailadres *"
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
        <span className="text-base text-gray-700">Gebruik gegevens van hoofdboeker</span>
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
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onShowTooltip(showTooltip === pilgrimId ? null : pilgrimId)}
        onMouseEnter={() => onShowTooltip(pilgrimId)}
        onMouseLeave={() => onShowTooltip(null)}
        className="focus:outline-none"
        aria-label="Meer informatie"
      >
        <Info className="h-4 w-4 cursor-help text-gray-400 transition-colors hover:text-gray-600" />
      </button>
      {showTooltip === pilgrimId && (
        <div className="absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 md:w-80">
          <div className="rounded bg-black/90 p-3 text-base text-white shadow-lg">
            Iedere pelgrim krijgt een eigen app-login om tijdens de reis de juiste begeleiding te
            kunnen krijgen. In het geval van een kind of oudere zonder smartphone, vink dan deze
            optie aan, zodat de pelgrim aan het app-account van de hoofdboeker wordt gekoppeld.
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
  return (
    <>
      <TextField
        label="Adres *"
        value={pilgrimData.address || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'address', val)}
        settings={settings}
        required
      />
      <TextField
        label="Postcode *"
        value={pilgrimData.postalCode || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'postalCode', val)}
        settings={settings}
        required
      />
      <TextField
        label="Stad *"
        value={pilgrimData.city || ''}
        onChange={(val) => onUpdate(pilgrim.id, 'city', val)}
        settings={settings}
        required
      />
    </>
  );
}

function AddressSection({ pilgrim, index, pilgrimData, settings, onUpdate }: AddressSectionProps) {
  const showAddressFromMainBooker = pilgrimData.useMainBookerAddress && index > 0;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
        <h3 className="text-lg font-semibold text-gray-900">Adresgegevens</h3>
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
              Gebruik dezelfde adresgegevens als de hoofdboeker
            </span>
          </label>
        )}
      </div>
      <div className="space-y-4">
        {showAddressFromMainBooker ? (
          <div className="text-base text-gray-500 italic">
            Adres wordt overgenomen van hoofdboeker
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
  return (
    <>
      <TextField
        label="Naam *"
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
        label="Mobiel *"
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
  const showEmergencyFromMainBooker = pilgrimData.useMainBookerEmergencyContact && index > 0;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
        <h3 className="text-lg font-semibold text-gray-900">Noodcontact</h3>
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
            <span className="text-base text-gray-700">
              Gebruik dezelfde gegevens van hoofdboeker
            </span>
          </label>
        )}
      </div>
      <div className="space-y-4">
        {showEmergencyFromMainBooker ? (
          <div className="text-base text-gray-500">
            Noodcontact wordt overgenomen van hoofdboeker
          </div>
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
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">Relatie *</label>
      <select
        value={pilgrimData.emergencyContactRelation || ''}
        onChange={(e) => onUpdate(pilgrim.id, 'emergencyContactRelation', e.target.value)}
        className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
        style={{ borderColor: settings.buttonColor }}
        required
      >
        <option value="">Selecteer relatie</option>
        <option value="Familie">Familie</option>
        <option value="Vriend/Vriendin">Vriend/Vriendin</option>
        <option value="Anders">Anders</option>
      </select>
    </div>
  );
}

interface PassportSectionProps {
  pilgrim: BookingPilgrim;
  pilgrimData: PilgrimFormData;
  settings: Settings;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function PassportSection({ pilgrim, pilgrimData, settings, onUpdate }: PassportSectionProps) {
  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">Paspoort</h3>
      <div className="space-y-4">
        <TextField
          label="Paspoortnummer *"
          value={pilgrimData.passportNumber || ''}
          onChange={(val) => onUpdate(pilgrim.id, 'passportNumber', val)}
          settings={settings}
          required
        />
        <DateField
          label="Vervaldatum *"
          value={pilgrimData.passportExpiry || ''}
          onChange={(val) => onUpdate(pilgrim.id, 'passportExpiry', val)}
          settings={settings}
          required
        />
        <PassportUploadField
          pilgrim={pilgrim}
          pilgrimData={pilgrimData}
          settings={settings}
          onUpdate={onUpdate}
        />
      </div>
    </div>
  );
}

function PassportUploadField({ pilgrim, pilgrimData, settings, onUpdate }: PassportSectionProps) {
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">Kopie paspoort *</label>
      <div className="relative">
        <input
          type="file"
          accept="image/*,.pdf"
          onChange={(e) => onUpdate(pilgrim.id, 'passportFile', e.target.files?.[0] || null)}
          className="hidden"
          id={`passport-upload-${pilgrim.id}`}
        />
        <label
          htmlFor={`passport-upload-${pilgrim.id}`}
          className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 px-4 py-3 font-semibold transition-colors hover:opacity-90"
          style={{
            borderColor: settings.buttonColor,
            color: settings.buttonColor,
            backgroundColor: 'transparent',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = settings.buttonColor + '15';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          {renderPassportUploadLabel(pilgrimData)}
        </label>
      </div>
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
  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">Medische en bijzondere behoeften</h3>
      <div className="space-y-4">
        <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
          <label className="text-base font-medium text-gray-700 lg:pt-3">
            Medische aandoeningen *
          </label>
          <SearchableSelect
            value={pilgrimData.medicalCondition || []}
            onChange={(val) => onUpdate(pilgrim.id, 'medicalCondition', val)}
            options={MEDICAL_CONDITIONS}
            placeholder="Zoek aandoening..."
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
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">Rolstoelgebruik *</label>
      <div className="flex gap-12 lg:pt-3">
        <label className="flex items-center">
          <input
            type="radio"
            name={`wheelchair-${pilgrim.id}`}
            value="false"
            checked={!pilgrimData.wheelchair}
            onChange={() => onUpdate(pilgrim.id, 'wheelchair', false)}
            className="mr-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
          />
          Nee
        </label>
        <label className="flex items-center">
          <input
            type="radio"
            name={`wheelchair-${pilgrim.id}`}
            value="true"
            checked={pilgrimData.wheelchair}
            onChange={() => onUpdate(pilgrim.id, 'wheelchair', true)}
            className="mr-2 h-4 w-4"
            style={{ accentColor: settings.buttonColor }}
          />
          Ja
        </label>
      </div>
    </div>
  );
}
