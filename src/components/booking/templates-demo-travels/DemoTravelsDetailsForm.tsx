'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { COUNTRIES } from '@/lib/constants/countries';

import { DTS_COLORS, DTS_FONT_SIZES, DTS_INPUT_CLASS, DTS_RADII } from './DemoTravelsTheme';
import { DemoTravelsCard, DemoTravelsCardTitle, FieldError } from './DemoTravelsUi';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { MutableRefObject } from 'react';

type Aanhef = 'heer' | 'mevrouw' | '';

// The booking flow's main-booker state (useBookingFormState), bound 1:1.
export interface DemoTravelsDetailsFormState {
  aanhef: Aanhef;
  setAanhef: (value: Aanhef) => void;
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
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
  hasTrackedFormInteraction: MutableRefObject<boolean>;
}

type TextFieldKey =
  | 'first_name'
  | 'last_name'
  | 'address'
  | 'postal_code'
  | 'city'
  | 'date_of_birth'
  | 'phone'
  | 'emailadres';

type SetterKey =
  | 'setFirstName'
  | 'setLastName'
  | 'setAddress'
  | 'setPostalCode'
  | 'setCity'
  | 'setDateOfBirth'
  | 'setPhone'
  | 'setEmailadres';

interface TextFieldConfig {
  field: TextFieldKey;
  setter: SetterKey;
  label: string;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}

const TEXT_FIELDS_BEFORE_COUNTRY: TextFieldConfig[] = [
  {
    field: 'first_name',
    setter: 'setFirstName',
    label: 'Voornaam',
    placeholder: 'Voer uw voornaam in',
    autoComplete: 'given-name',
  },
  {
    field: 'last_name',
    setter: 'setLastName',
    label: 'Achternaam',
    placeholder: 'Voer uw achternaam in',
    autoComplete: 'family-name',
  },
  {
    field: 'address',
    setter: 'setAddress',
    label: 'Adres',
    placeholder: 'Voer uw adres in',
    autoComplete: 'street-address',
  },
  {
    field: 'postal_code',
    setter: 'setPostalCode',
    label: 'Postcode',
    placeholder: 'Voer uw postcode in',
    autoComplete: 'postal-code',
  },
  {
    field: 'city',
    setter: 'setCity',
    label: 'Stad',
    placeholder: 'Voer uw stad in',
    autoComplete: 'address-level2',
  },
];

const TEXT_FIELDS_AFTER_COUNTRY: TextFieldConfig[] = [
  {
    field: 'date_of_birth',
    setter: 'setDateOfBirth',
    label: 'Geboortedatum',
    type: 'date',
    autoComplete: 'bday',
  },
  {
    field: 'phone',
    setter: 'setPhone',
    label: 'Telefoon',
    placeholder: 'Voer uw telefoonnummer in',
    type: 'tel',
    autoComplete: 'tel',
  },
  {
    field: 'emailadres',
    setter: 'setEmailadres',
    label: 'E-mailadres',
    placeholder: 'Voer uw e-mailadres in',
    type: 'email',
    autoComplete: 'email',
  },
];

const AANHEF_OPTIONS: Array<{ value: Exclude<Aanhef, ''>; label: string }> = [
  { value: 'heer', label: 'De heer' },
  { value: 'mevrouw', label: 'Mevrouw' },
];

// Same side effects as the default page's form: clear the field's error and
// log interaction_details_form once, on the first edit.
function recordFieldEdit(form: DemoTravelsDetailsFormState, errorKeys: string[]) {
  form.setValidationErrors((previous) => {
    const next = { ...previous };
    errorKeys.forEach((key) => delete next[key]);
    return next;
  });
  if (!form.hasTrackedFormInteraction.current) {
    form.hasTrackedFormInteraction.current = true;
    form.trackEvent('interaction_details_form', { field: errorKeys[0] }).catch(() => {});
  }
}

const FIELD_LABEL_CLASS = 'flex flex-col gap-1.5';

function TextField({
  form,
  config,
}: {
  form: DemoTravelsDetailsFormState;
  config: TextFieldConfig;
}) {
  const error = form.validationErrors[config.field];
  return (
    <label className={FIELD_LABEL_CLASS} style={{ fontSize: DTS_FONT_SIZES.small }}>
      {config.label}
      <input
        className={DTS_INPUT_CLASS}
        type={config.type ?? 'text'}
        value={form[config.field]}
        placeholder={config.placeholder}
        autoComplete={config.autoComplete}
        aria-invalid={error ? true : undefined}
        onChange={(event) => {
          form[config.setter](event.target.value);
          recordFieldEdit(form, [config.field]);
        }}
      />
      <FieldError message={error} />
    </label>
  );
}

function CountryField({ form }: { form: DemoTravelsDetailsFormState }) {
  return (
    <label className={FIELD_LABEL_CLASS} style={{ fontSize: DTS_FONT_SIZES.small }}>
      Land
      <select
        className={DTS_INPUT_CLASS}
        value={form.land}
        autoComplete="country-name"
        aria-invalid={form.validationErrors.land ? true : undefined}
        onChange={(event) => {
          form.setLand(event.target.value);
          recordFieldEdit(form, ['land', 'postal_code']);
        }}
      >
        <option value="" disabled>
          Selecteer uw land
        </option>
        {COUNTRIES.map((country) => (
          <option key={country} value={country}>
            {country}
          </option>
        ))}
      </select>
      <FieldError message={form.validationErrors.land} />
    </label>
  );
}

function AanhefField({ form }: { form: DemoTravelsDetailsFormState }) {
  return (
    <fieldset
      className="m-0 flex flex-col gap-1.5 border-0 p-0"
      style={{ fontSize: DTS_FONT_SIZES.small }}
    >
      <legend className="mb-1.5 p-0">Aanhef</legend>
      <div className="flex gap-5">
        {AANHEF_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-2"
            style={{ fontSize: DTS_FONT_SIZES.base }}
          >
            <input
              type="radio"
              name="dts-aanhef"
              checked={form.aanhef === option.value}
              onChange={() => {
                form.setAanhef(option.value);
                recordFieldEdit(form, ['aanhef']);
              }}
              style={{ accentColor: DTS_COLORS.gold }}
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldError message={form.validationErrors.aanhef} />
    </fieldset>
  );
}

function PassportWarning() {
  return (
    <div
      className="px-4 py-3"
      style={{
        background: DTS_COLORS.noticeBackground,
        border: `1px solid ${DTS_COLORS.noticeBorder}`,
        borderRadius: DTS_RADII.small,
        fontSize: DTS_FONT_SIZES.small,
        color: DTS_COLORS.noticeText,
      }}
    >
      <strong>Let op!</strong> De gegevens moeten overeenkomen met de gegevens op uw paspoort!
    </div>
  );
}

// "Gegevens hoofdboeker": own fields in the demotravel.nl 2-column grid
// (the shared BookingFormFields has a fixed label-left layout), bound to the
// same booking-flow state so validation and submit stay shared.
export default function DemoTravelsDetailsForm({ form }: { form: DemoTravelsDetailsFormState }) {
  return (
    <DemoTravelsCard labelledBy="dts-details" spacing="gap-[18px]">
      <DemoTravelsCardTitle id="dts-details">Gegevens hoofdboeker</DemoTravelsCardTitle>
      <PassportWarning />
      <AanhefField form={form} />
      <div className="grid grid-cols-1 gap-x-[18px] gap-y-[14px] sm:grid-cols-2">
        {TEXT_FIELDS_BEFORE_COUNTRY.map((config) => (
          <TextField key={config.field} form={form} config={config} />
        ))}
        <CountryField form={form} />
        {TEXT_FIELDS_AFTER_COUNTRY.map((config) => (
          <TextField key={config.field} form={form} config={config} />
        ))}
      </div>
    </DemoTravelsCard>
  );
}
