'use client';

import { type MutableRefObject } from 'react';

import { TriangleAlert } from 'lucide-react';

import { COUNTRIES } from '@/lib/constants/countries';
import SearchableSelect from '@/components/forms/SearchableSelect';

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
  trackEvent: (event: string, data?: Record<string, unknown>) => Promise<void>;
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
  trackEvent: (event: string, data?: Record<string, unknown>) => Promise<void>,
) {
  if (!hasTracked.current) {
    hasTracked.current = true;
    trackEvent('interaction_details_form', { field: fieldName }).catch(() => {});
  }
}

function AanhefField({
  aanhef,
  setAanhef,
  validationErrors,
  setValidationErrors,
  hasTrackedFormInteraction,
  trackEvent,
}: Pick<
  BookingFormSectionProps,
  | 'aanhef'
  | 'setAanhef'
  | 'validationErrors'
  | 'setValidationErrors'
  | 'hasTrackedFormInteraction'
  | 'trackEvent'
>) {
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
          <label className="flex cursor-pointer items-center">
            <input
              type="radio"
              name="aanhef"
              value="heer"
              checked={aanhef === 'heer'}
              onChange={() => handleAanhefChange('heer')}
              className="sr-only"
            />
            <div
              className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                aanhef === 'heer' ? 'border-[#C5A065]' : 'border-gray-300'
              }`}
            >
              {aanhef === 'heer' && <div className="h-3 w-3 rounded-full bg-[#C5A065]"></div>}
            </div>
            <span className="text-gray-700">De heer</span>
          </label>
          <label className="flex cursor-pointer items-center">
            <input
              type="radio"
              name="aanhef"
              value="mevrouw"
              checked={aanhef === 'mevrouw'}
              onChange={() => handleAanhefChange('mevrouw')}
              className="sr-only"
            />
            <div
              className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                aanhef === 'mevrouw' ? 'border-[#C5A065]' : 'border-gray-300'
              }`}
            >
              {aanhef === 'mevrouw' && <div className="h-3 w-3 rounded-full bg-[#C5A065]"></div>}
            </div>
            <span className="text-gray-700">Mevrouw</span>
          </label>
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

export default function BookingFormSection({
  aanhef,
  setAanhef,
  voornaam,
  setVoornaam,
  achternaam,
  setAchternaam,
  adres,
  setAdres,
  postcode,
  setPostcode,
  plaats,
  setPlaats,
  land,
  setLand,
  geboortedatum,
  setGeboortedatum,
  telefoon,
  setTelefoon,
  emailadres,
  setEmailadres,
  validationErrors,
  setValidationErrors,
  headerBackgroundColor,
  trackEvent,
  hasTrackedFormInteraction,
}: BookingFormSectionProps) {
  function makeFieldTracker(fieldName: string) {
    return () => trackFirstFormInteraction(fieldName, hasTrackedFormInteraction, trackEvent);
  }

  function makeFieldChangeHandler(
    setter: (v: string) => void,
    fieldName: string,
  ) {
    return (value: string) => {
      setter(value);
      clearFieldError(fieldName, setValidationErrors);
      trackFirstFormInteraction(fieldName, hasTrackedFormInteraction, trackEvent);
    };
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
      <h2 className="mb-6 text-2xl font-bold text-gray-900">Gegevens hoofdboeker</h2>
      <div className="mb-8 flex items-start gap-4 rounded-xl bg-[#F9F4E8] p-6">
        <TriangleAlert className="h-8 w-8 shrink-0 text-[#B89B5F]" />
        <div>
          <p className="font-bold text-gray-900">Let op!</p>
          <p className="text-gray-700">
            De gegevens moeten overeenkomen met de gegevens op uw paspoort!
          </p>
        </div>
      </div>
      <div className="space-y-6">
        <AanhefField
          aanhef={aanhef}
          setAanhef={setAanhef}
          validationErrors={validationErrors}
          setValidationErrors={setValidationErrors}
          hasTrackedFormInteraction={hasTrackedFormInteraction}
          trackEvent={trackEvent}
        />
        <FormTextField
          label="Voornaam"
          value={voornaam}
          onChange={makeFieldChangeHandler(setVoornaam, 'voornaam')}
          onFocus={makeFieldTracker('voornaam')}
          placeholder="Voer uw voornaam in"
          error={validationErrors.voornaam}
          headerBackgroundColor={headerBackgroundColor}
        />
        <FormTextField
          label="Achternaam"
          value={achternaam}
          onChange={makeFieldChangeHandler(setAchternaam, 'achternaam')}
          onFocus={makeFieldTracker('achternaam')}
          placeholder="Voer uw achternaam in"
          error={validationErrors.achternaam}
          headerBackgroundColor={headerBackgroundColor}
        />
        <FormTextField
          label="Adres"
          value={adres}
          onChange={makeFieldChangeHandler(setAdres, 'adres')}
          onFocus={makeFieldTracker('adres')}
          placeholder="Voer uw adres in"
          error={validationErrors.adres}
          headerBackgroundColor={headerBackgroundColor}
        />
        <FormTextField
          label="Postcode"
          value={postcode}
          onChange={(value) => {
            setPostcode(value);
            clearFieldError('postcode', setValidationErrors);
          }}
          placeholder="Voer uw postcode in"
          error={validationErrors.postcode}
          headerBackgroundColor={headerBackgroundColor}
        />
        <FormTextField
          label="Plaats"
          value={plaats}
          onChange={(value) => {
            setPlaats(value);
            clearFieldError('plaats', setValidationErrors);
          }}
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
        <FormTextField
          label="Geboortedatum"
          value={geboortedatum}
          onChange={(value) => {
            setGeboortedatum(value);
            clearFieldError('geboortedatum', setValidationErrors);
          }}
          placeholder=""
          type="date"
          error={validationErrors.geboortedatum}
          headerBackgroundColor={headerBackgroundColor}
        />
        <FormTextField
          label="Telefoon"
          value={telefoon}
          onChange={(value) => {
            setTelefoon(value);
            clearFieldError('telefoon', setValidationErrors);
          }}
          placeholder="Voer uw telefoonnummer in"
          type="tel"
          error={validationErrors.telefoon}
          headerBackgroundColor={headerBackgroundColor}
        />
        <FormTextField
          label="E-mailadres"
          value={emailadres}
          onChange={(value) => {
            setEmailadres(value);
            clearFieldError('emailadres', setValidationErrors);
          }}
          placeholder="Voer uw e-mailadres in"
          type="email"
          error={validationErrors.emailadres}
          headerBackgroundColor={headerBackgroundColor}
        />
      </div>
    </div>
  );
}
