'use client';

import { type MutableRefObject } from 'react';

import { TriangleAlert } from 'lucide-react';

import { COUNTRIES } from '@/lib/constants/countries';
import SearchableSelect from '@/components/forms/SearchableSelect';
import { type EventType } from '@/hooks/useBookingAnalytics';

interface BookingFormSectionProps {
  aanhef: 'heer' | 'mevrouw' | '';
  setAanhef: (value: 'heer' | 'mevrouw' | '') => void;
  voornaam: string;
  setVoornaam: (value: string) => void;
  achternaam: string;
  setAchternaam: (value: string) => void;
  adres: string;
  setAdres: (value: string) => void;
  postcode: string;
  setPostcode: (value: string) => void;
  plaats: string;
  setPlaats: (value: string) => void;
  land: string;
  setLand: (value: string) => void;
  geboortedatum: string;
  setGeboortedatum: (value: string) => void;
  telefoon: string;
  setTelefoon: (value: string) => void;
  emailadres: string;
  setEmailadres: (value: string) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  headerBackgroundColor?: string | null;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
  hasTrackedFormInteraction: MutableRefObject<boolean>;
}

function clearFieldError(
  field: string,
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>,
) {
  setValidationErrors((prev) => ({ ...prev, [field]: '' }));
}

function trackFirstFormInteraction(
  fieldName: string,
  hasTracked: MutableRefObject<boolean>,
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>,
) {
  if (!hasTracked.current) {
    hasTracked.current = true;
    trackEvent('interaction_details_form', { field: fieldName }).catch(() => {});
  }
}

interface AanhefRadioOptionProps {
  value: 'heer' | 'mevrouw';
  label: string;
  selectedValue: 'heer' | 'mevrouw' | '';
  onSelect: (value: 'heer' | 'mevrouw') => void;
}

function AanhefRadioOption({ value, label, selectedValue, onSelect }: AanhefRadioOptionProps) {
  const isSelected = selectedValue === value;

  return (
    <label className="flex cursor-pointer items-center">
      <input
        type="radio"
        name="aanhef"
        value={value}
        checked={isSelected}
        onChange={() => onSelect(value)}
        className="sr-only"
      />
      <div
        className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
          isSelected ? 'border-[#C5A065]' : 'border-gray-300'
        }`}
      >
        {isSelected && <div className="h-3 w-3 rounded-full bg-[#C5A065]"></div>}
      </div>
      <span className="text-gray-700">{label}</span>
    </label>
  );
}

type AanhefFieldProps = Pick<
  BookingFormSectionProps,
  | 'aanhef'
  | 'setAanhef'
  | 'validationErrors'
  | 'setValidationErrors'
  | 'hasTrackedFormInteraction'
  | 'trackEvent'
>;

function AanhefField({
  aanhef,
  setAanhef,
  validationErrors,
  setValidationErrors,
  hasTrackedFormInteraction,
  trackEvent,
}: AanhefFieldProps) {
  function handleAanhefChange(value: 'heer' | 'mevrouw') {
    setAanhef(value);
    clearFieldError('aanhef', setValidationErrors);
    trackFirstFormInteraction('aanhef', hasTrackedFormInteraction, trackEvent);
  }

  return (
    <div className="grid grid-cols-[30%_70%] items-start gap-4">
      <label className="pt-3 font-bold text-gray-700">Aanhef</label>
      <div className="flex flex-col">
        <div className="flex gap-6">
          <AanhefRadioOption
            value="heer"
            label="De heer"
            selectedValue={aanhef}
            onSelect={handleAanhefChange}
          />
          <AanhefRadioOption
            value="mevrouw"
            label="Mevrouw"
            selectedValue={aanhef}
            onSelect={handleAanhefChange}
          />
        </div>
        {validationErrors.aanhef && (
          <p className="mt-1 text-sm text-red-600">{validationErrors.aanhef}</p>
        )}
      </div>
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  placeholder: string;
  type?: string;
  error?: string;
  headerBackgroundColor?: string | null;
}

function FormTextField({
  label,
  value,
  onChange,
  onFocus,
  placeholder,
  type = 'text',
  error,
  headerBackgroundColor,
}: TextFieldProps) {
  return (
    <div className="grid grid-cols-[30%_70%] items-start gap-4">
      <label className="pt-3 font-bold text-gray-700">{label}</label>
      <div className="flex flex-col">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          placeholder={placeholder}
          className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
            error ? 'ring-2 ring-red-500' : ''
          }`}
          style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
        />
        {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}

function LandField({
  land,
  setLand,
  validationErrors,
  setValidationErrors,
  headerBackgroundColor,
}: Pick<
  BookingFormSectionProps,
  'land' | 'setLand' | 'validationErrors' | 'setValidationErrors' | 'headerBackgroundColor'
>) {
  return (
    <div className="grid grid-cols-[30%_70%] items-start gap-4">
      <label className="pt-3 font-bold text-gray-700">Land</label>
      <div className="flex flex-col">
        <SearchableSelect
          value={land}
          onChange={(value) => {
            setLand(typeof value === 'string' ? value : '');
            setValidationErrors((prev) => ({ ...prev, land: '', postcode: '' }));
          }}
          options={COUNTRIES}
          placeholder="Selecteer uw land"
          className={`w-full rounded-lg px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
            validationErrors.land ? 'ring-2 ring-red-500' : ''
          }`}
          style={{ backgroundColor: headerBackgroundColor || '#F3F1EC', border: 'none' }}
          required
        />
        {validationErrors.land && (
          <p className="mt-1 text-sm text-red-600">{validationErrors.land}</p>
        )}
      </div>
    </div>
  );
}

function PassportWarningBanner() {
  return (
    <div className="mb-8 flex items-start gap-4 rounded-xl bg-[#F9F4E8] p-6">
      <TriangleAlert className="h-8 w-8 shrink-0 text-[#B89B5F]" />
      <div>
        <p className="font-bold text-gray-900">Let op!</p>
        <p className="text-gray-700">
          De gegevens moeten overeenkomen met de gegevens op uw paspoort!
        </p>
      </div>
    </div>
  );
}

interface FormFieldHelpersProps {
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  hasTrackedFormInteraction: MutableRefObject<boolean>;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

function makeFieldTracker(
  { hasTrackedFormInteraction, trackEvent }: FormFieldHelpersProps,
  fieldName: string,
) {
  return () => trackFirstFormInteraction(fieldName, hasTrackedFormInteraction, trackEvent);
}

function makeFieldChangeHandler(
  { setValidationErrors, hasTrackedFormInteraction, trackEvent }: FormFieldHelpersProps,
  setter: (v: string) => void,
  fieldName: string,
) {
  return (value: string) => {
    setter(value);
    clearFieldError(fieldName, setValidationErrors);
    trackFirstFormInteraction(fieldName, hasTrackedFormInteraction, trackEvent);
  };
}

function makeSimpleChangeHandler(
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>,
  setter: (v: string) => void,
  fieldName: string,
) {
  return (value: string) => {
    setter(value);
    clearFieldError(fieldName, setValidationErrors);
  };
}

interface PersonalDetailsFieldsProps {
  voornaam: string;
  setVoornaam: (value: string) => void;
  achternaam: string;
  setAchternaam: (value: string) => void;
  validationErrors: Record<string, string>;
  headerBackgroundColor?: string | null;
  helpers: FormFieldHelpersProps;
}

function PersonalDetailsFields({
  voornaam,
  setVoornaam,
  achternaam,
  setAchternaam,
  validationErrors,
  headerBackgroundColor,
  helpers,
}: PersonalDetailsFieldsProps) {
  return (
    <>
      <FormTextField
        label="Voornaam"
        value={voornaam}
        onChange={makeFieldChangeHandler(helpers, setVoornaam, 'voornaam')}
        onFocus={makeFieldTracker(helpers, 'voornaam')}
        placeholder="Voer uw voornaam in"
        error={validationErrors.voornaam}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label="Achternaam"
        value={achternaam}
        onChange={makeFieldChangeHandler(helpers, setAchternaam, 'achternaam')}
        onFocus={makeFieldTracker(helpers, 'achternaam')}
        placeholder="Voer uw achternaam in"
        error={validationErrors.achternaam}
        headerBackgroundColor={headerBackgroundColor}
      />
    </>
  );
}

interface StreetAddressFieldProps {
  adres: string;
  setAdres: (value: string) => void;
  validationErrors: Record<string, string>;
  headerBackgroundColor?: string | null;
  helpers: FormFieldHelpersProps;
}

function StreetAddressField({
  adres,
  setAdres,
  validationErrors,
  headerBackgroundColor,
  helpers,
}: StreetAddressFieldProps) {
  return (
    <FormTextField
      label="Adres"
      value={adres}
      onChange={makeFieldChangeHandler(helpers, setAdres, 'adres')}
      onFocus={makeFieldTracker(helpers, 'adres')}
      placeholder="Voer uw adres in"
      error={validationErrors.adres}
      headerBackgroundColor={headerBackgroundColor}
    />
  );
}

interface PostalLocationFieldsProps {
  postcode: string;
  setPostcode: (value: string) => void;
  plaats: string;
  setPlaats: (value: string) => void;
  land: string;
  setLand: (value: string) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  headerBackgroundColor?: string | null;
}

function PostalLocationFields({
  postcode,
  setPostcode,
  plaats,
  setPlaats,
  land,
  setLand,
  validationErrors,
  setValidationErrors,
  headerBackgroundColor,
}: PostalLocationFieldsProps) {
  return (
    <>
      <FormTextField
        label="Postcode"
        value={postcode}
        onChange={makeSimpleChangeHandler(setValidationErrors, setPostcode, 'postcode')}
        placeholder="Voer uw postcode in"
        error={validationErrors.postcode}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label="Plaats"
        value={plaats}
        onChange={makeSimpleChangeHandler(setValidationErrors, setPlaats, 'plaats')}
        placeholder="Voer uw plaats in"
        error={validationErrors.plaats}
        headerBackgroundColor={headerBackgroundColor}
      />
      <LandField
        land={land}
        setLand={setLand}
        validationErrors={validationErrors}
        setValidationErrors={setValidationErrors}
        headerBackgroundColor={headerBackgroundColor}
      />
    </>
  );
}

interface ContactFieldsProps {
  geboortedatum: string;
  setGeboortedatum: (value: string) => void;
  telefoon: string;
  setTelefoon: (value: string) => void;
  emailadres: string;
  setEmailadres: (value: string) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  headerBackgroundColor?: string | null;
}

function ContactFields({
  geboortedatum,
  setGeboortedatum,
  telefoon,
  setTelefoon,
  emailadres,
  setEmailadres,
  validationErrors,
  setValidationErrors,
  headerBackgroundColor,
}: ContactFieldsProps) {
  return (
    <>
      <FormTextField
        label="Geboortedatum"
        value={geboortedatum}
        onChange={makeSimpleChangeHandler(setValidationErrors, setGeboortedatum, 'geboortedatum')}
        placeholder=""
        type="date"
        error={validationErrors.geboortedatum}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label="Telefoon"
        value={telefoon}
        onChange={makeSimpleChangeHandler(setValidationErrors, setTelefoon, 'telefoon')}
        placeholder="Voer uw telefoonnummer in"
        type="tel"
        error={validationErrors.telefoon}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label="E-mailadres"
        value={emailadres}
        onChange={makeSimpleChangeHandler(setValidationErrors, setEmailadres, 'emailadres')}
        placeholder="Voer uw e-mailadres in"
        type="email"
        error={validationErrors.emailadres}
        headerBackgroundColor={headerBackgroundColor}
      />
    </>
  );
}

function IdentityFields(props: BookingFormSectionProps) {
  const helpers: FormFieldHelpersProps = {
    setValidationErrors: props.setValidationErrors,
    hasTrackedFormInteraction: props.hasTrackedFormInteraction,
    trackEvent: props.trackEvent,
  };

  return (
    <>
      <AanhefField
        aanhef={props.aanhef}
        setAanhef={props.setAanhef}
        validationErrors={props.validationErrors}
        setValidationErrors={props.setValidationErrors}
        hasTrackedFormInteraction={props.hasTrackedFormInteraction}
        trackEvent={props.trackEvent}
      />
      <PersonalDetailsFields
        voornaam={props.voornaam}
        setVoornaam={props.setVoornaam}
        achternaam={props.achternaam}
        setAchternaam={props.setAchternaam}
        validationErrors={props.validationErrors}
        headerBackgroundColor={props.headerBackgroundColor}
        helpers={helpers}
      />
      <StreetAddressField
        adres={props.adres}
        setAdres={props.setAdres}
        validationErrors={props.validationErrors}
        headerBackgroundColor={props.headerBackgroundColor}
        helpers={helpers}
      />
    </>
  );
}

function LocationAndContactFields(props: BookingFormSectionProps) {
  return (
    <>
      <PostalLocationFields
        postcode={props.postcode}
        setPostcode={props.setPostcode}
        plaats={props.plaats}
        setPlaats={props.setPlaats}
        land={props.land}
        setLand={props.setLand}
        validationErrors={props.validationErrors}
        setValidationErrors={props.setValidationErrors}
        headerBackgroundColor={props.headerBackgroundColor}
      />
      <ContactFields
        geboortedatum={props.geboortedatum}
        setGeboortedatum={props.setGeboortedatum}
        telefoon={props.telefoon}
        setTelefoon={props.setTelefoon}
        emailadres={props.emailadres}
        setEmailadres={props.setEmailadres}
        validationErrors={props.validationErrors}
        setValidationErrors={props.setValidationErrors}
        headerBackgroundColor={props.headerBackgroundColor}
      />
    </>
  );
}

export default function BookingFormSection(props: BookingFormSectionProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
      <h2 className="mb-6 text-2xl font-bold text-gray-900">Gegevens hoofdboeker</h2>
      <PassportWarningBanner />
      <div className="space-y-6">
        <IdentityFields {...props} />
        <LocationAndContactFields {...props} />
      </div>
    </div>
  );
}
