'use client';

import { type MutableRefObject } from 'react';
import { useTranslations } from 'next-intl';

import { TriangleAlert } from 'lucide-react';

import { COUNTRIES } from '@/lib/constants/countries';
import { countryLabel } from '@/lib/i18n/country-names';
import { resolveFormSurfaceColor } from '@/lib/utils/form-surface-color';
import SearchableSelect from '@/components/forms/SearchableSelect';
import { useAppLocale } from '@/hooks/useAppLocale';
import { type EventType } from '@/hooks/useBookingAnalytics';

interface BookingFormSectionProps {
  aanhef: 'heer' | 'mevrouw' | '';
  setAanhef: (value: 'heer' | 'mevrouw' | '') => void;
  first_name: string;
  setFirstName: (value: string) => void;
  last_name: string;
  setLastName: (value: string) => void;
  address: string;
  setAddress: (value: string) => void;
  postal_code: string;
  setPostalCode: (value: string) => void;
  city: string;
  setCity: (value: string) => void;
  land: string;
  setLand: (value: string) => void;
  date_of_birth: string;
  setDateOfBirth: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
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
        className={`me-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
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
  const translate = useTranslations('public.booking.form');
  function handleAanhefChange(value: 'heer' | 'mevrouw') {
    setAanhef(value);
    clearFieldError('aanhef', setValidationErrors);
    trackFirstFormInteraction('aanhef', hasTrackedFormInteraction, trackEvent);
  }

  return (
    <div className="grid grid-cols-[30%_70%] items-start gap-4">
      <label className="pt-3 font-bold text-gray-700">{translate('fields.salutation')}</label>
      <div className="flex flex-col">
        <div className="flex gap-6">
          <AanhefRadioOption
            value="heer"
            label={translate('salutationMr')}
            selectedValue={aanhef}
            onSelect={handleAanhefChange}
          />
          <AanhefRadioOption
            value="mevrouw"
            label={translate('salutationMrs')}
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

// Typed values that are never translated: an e-mail address and a phone number
// read left-to-right in every language; other text follows its own script.
function inputDirectionFor(type: string): 'ltr' | 'auto' | undefined {
  if (type === 'email' || type === 'tel') {
    return 'ltr';
  }
  return type === 'date' ? undefined : 'auto';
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
          dir={inputDirectionFor(type)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          placeholder={placeholder}
          className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
            error ? 'ring-2 ring-red-500' : ''
          }`}
          style={{ backgroundColor: resolveFormSurfaceColor(headerBackgroundColor, '#F3F1EC') }}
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
  const translate = useTranslations('public.booking.form');
  const locale = useAppLocale();
  return (
    <div className="grid grid-cols-[30%_70%] items-start gap-4">
      <label className="pt-3 font-bold text-gray-700">{translate('fields.country')}</label>
      <div className="flex flex-col">
        <SearchableSelect
          value={land}
          onChange={(value) => {
            setLand(typeof value === 'string' ? value : '');
            setValidationErrors((prev) => ({ ...prev, land: '', postal_code: '' }));
          }}
          options={COUNTRIES}
          getOptionLabel={(country) => countryLabel(country, locale)}
          placeholder={translate('placeholders.country')}
          className={`w-full rounded-lg px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
            validationErrors.land ? 'ring-2 ring-red-500' : ''
          }`}
          style={{
            backgroundColor: resolveFormSurfaceColor(headerBackgroundColor, '#F3F1EC'),
            border: 'none',
          }}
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
  const translate = useTranslations('public.booking.form');
  return (
    <div className="mb-8 flex items-start gap-4 rounded-xl bg-[#F9F4E8] p-6">
      <TriangleAlert className="h-8 w-8 shrink-0 text-[#B89B5F]" />
      <div>
        <p className="font-bold text-gray-900">{translate('passportNoticeTitle')}</p>
        <p className="text-gray-700">{translate('passportNotice')}</p>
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
  first_name: string;
  setFirstName: (value: string) => void;
  last_name: string;
  setLastName: (value: string) => void;
  validationErrors: Record<string, string>;
  headerBackgroundColor?: string | null;
  helpers: FormFieldHelpersProps;
}

function PersonalDetailsFields({
  first_name,
  setFirstName,
  last_name,
  setLastName,
  validationErrors,
  headerBackgroundColor,
  helpers,
}: PersonalDetailsFieldsProps) {
  const translate = useTranslations('public.booking.form');
  return (
    <>
      <FormTextField
        label={translate('fields.firstName')}
        value={first_name}
        onChange={makeFieldChangeHandler(helpers, setFirstName, 'first_name')}
        onFocus={makeFieldTracker(helpers, 'first_name')}
        placeholder={translate('placeholders.firstName')}
        error={validationErrors.first_name}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label={translate('fields.lastName')}
        value={last_name}
        onChange={makeFieldChangeHandler(helpers, setLastName, 'last_name')}
        onFocus={makeFieldTracker(helpers, 'last_name')}
        placeholder={translate('placeholders.lastName')}
        error={validationErrors.last_name}
        headerBackgroundColor={headerBackgroundColor}
      />
    </>
  );
}

interface StreetAddressFieldProps {
  address: string;
  setAddress: (value: string) => void;
  validationErrors: Record<string, string>;
  headerBackgroundColor?: string | null;
  helpers: FormFieldHelpersProps;
}

function StreetAddressField({
  address,
  setAddress,
  validationErrors,
  headerBackgroundColor,
  helpers,
}: StreetAddressFieldProps) {
  const translate = useTranslations('public.booking.form');
  return (
    <FormTextField
      label={translate('fields.address')}
      value={address}
      onChange={makeFieldChangeHandler(helpers, setAddress, 'address')}
      onFocus={makeFieldTracker(helpers, 'address')}
      placeholder={translate('placeholders.address')}
      error={validationErrors.address}
      headerBackgroundColor={headerBackgroundColor}
    />
  );
}

interface PostalLocationFieldsProps {
  postal_code: string;
  setPostalCode: (value: string) => void;
  city: string;
  setCity: (value: string) => void;
  land: string;
  setLand: (value: string) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  headerBackgroundColor?: string | null;
}

function PostalLocationFields({
  postal_code,
  setPostalCode,
  city,
  setCity,
  land,
  setLand,
  validationErrors,
  setValidationErrors,
  headerBackgroundColor,
}: PostalLocationFieldsProps) {
  const translate = useTranslations('public.booking.form');
  return (
    <>
      <FormTextField
        label={translate('fields.postalCode')}
        value={postal_code}
        onChange={makeSimpleChangeHandler(setValidationErrors, setPostalCode, 'postal_code')}
        placeholder={translate('placeholders.postalCode')}
        error={validationErrors.postal_code}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label={translate('fields.city')}
        value={city}
        onChange={makeSimpleChangeHandler(setValidationErrors, setCity, 'city')}
        placeholder={translate('placeholders.city')}
        error={validationErrors.city}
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
  date_of_birth: string;
  setDateOfBirth: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
  emailadres: string;
  setEmailadres: (value: string) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  headerBackgroundColor?: string | null;
}

function ContactFields({
  date_of_birth,
  setDateOfBirth,
  phone,
  setPhone,
  emailadres,
  setEmailadres,
  validationErrors,
  setValidationErrors,
  headerBackgroundColor,
}: ContactFieldsProps) {
  const translate = useTranslations('public.booking.form');
  return (
    <>
      <FormTextField
        label={translate('fields.dateOfBirth')}
        value={date_of_birth}
        onChange={makeSimpleChangeHandler(setValidationErrors, setDateOfBirth, 'date_of_birth')}
        placeholder=""
        type="date"
        error={validationErrors.date_of_birth}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label={translate('fields.phone')}
        value={phone}
        onChange={makeSimpleChangeHandler(setValidationErrors, setPhone, 'phone')}
        placeholder={translate('placeholders.phone')}
        type="tel"
        error={validationErrors.phone}
        headerBackgroundColor={headerBackgroundColor}
      />
      <FormTextField
        label={translate('fields.email')}
        value={emailadres}
        onChange={makeSimpleChangeHandler(setValidationErrors, setEmailadres, 'emailadres')}
        placeholder={translate('placeholders.email')}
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
        first_name={props.first_name}
        setFirstName={props.setFirstName}
        last_name={props.last_name}
        setLastName={props.setLastName}
        validationErrors={props.validationErrors}
        headerBackgroundColor={props.headerBackgroundColor}
        helpers={helpers}
      />
      <StreetAddressField
        address={props.address}
        setAddress={props.setAddress}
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
        postal_code={props.postal_code}
        setPostalCode={props.setPostalCode}
        city={props.city}
        setCity={props.setCity}
        land={props.land}
        setLand={props.setLand}
        validationErrors={props.validationErrors}
        setValidationErrors={props.setValidationErrors}
        headerBackgroundColor={props.headerBackgroundColor}
      />
      <ContactFields
        date_of_birth={props.date_of_birth}
        setDateOfBirth={props.setDateOfBirth}
        phone={props.phone}
        setPhone={props.setPhone}
        emailadres={props.emailadres}
        setEmailadres={props.setEmailadres}
        validationErrors={props.validationErrors}
        setValidationErrors={props.setValidationErrors}
        headerBackgroundColor={props.headerBackgroundColor}
      />
    </>
  );
}

// The bare field list, without the card, heading or passport banner, so a
// checkout template can wrap the same fields in its own chrome.
export function BookingFormFields(props: BookingFormSectionProps) {
  return (
    <div className="space-y-6">
      <IdentityFields {...props} />
      <LocationAndContactFields {...props} />
    </div>
  );
}

export default function BookingFormSection(props: BookingFormSectionProps) {
  const translate = useTranslations('public.booking.form');
  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
      <h2 className="mb-6 text-2xl font-bold text-gray-900">{translate('title')}</h2>
      <PassportWarningBanner />
      <BookingFormFields {...props} />
    </div>
  );
}
