'use client';

// Demo Travel checkout template: step 2 "Gegevens hoofdboeker" in the site's markup.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { COUNTRIES } from '@/lib/constants/countries';

import { FieldMessage } from './DemoTravelsFieldMessage';
import { Icon } from './DemoTravelsIcons';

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

function TextField({
  form,
  config,
  wide,
}: {
  form: DemoTravelsDetailsFormState;
  config: TextFieldConfig;
  wide?: boolean;
}) {
  const error = form.validationErrors[config.field];
  return (
    <div className={wide ? 'field-group field-group--wide' : 'field-group'}>
      <label className={error ? 'field field--error' : 'field'}>
        <span className="field__label">{config.label}</span>
        <input
          className="field__input"
          type={config.type ?? 'text'}
          name={config.field}
          data-field={config.field}
          value={form[config.field]}
          placeholder={config.placeholder}
          autoComplete={config.autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `err-${config.field}` : undefined}
          onChange={(event) => {
            form[config.setter](event.target.value);
            recordFieldEdit(form, [config.field]);
          }}
        />
      </label>
      <FieldMessage id={`err-${config.field}`} message={error} />
    </div>
  );
}

function CountryField({ form }: { form: DemoTravelsDetailsFormState }) {
  const error = form.validationErrors.land;
  return (
    <div className="field-group">
      <label className={error ? 'field field--select field--error' : 'field field--select'}>
        <span className="field__label">Land</span>
        <select
          className="field__input"
          name="country"
          data-field="land"
          value={form.land}
          autoComplete="country-name"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'err-land' : undefined}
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
        <Icon name="chevron-down" className="field__chevron" />
      </label>
      <FieldMessage id="err-land" message={error} />
    </div>
  );
}

function AanhefField({ form }: { form: DemoTravelsDetailsFormState }) {
  const error = form.validationErrors.aanhef;
  return (
    <fieldset className="fieldset" data-field="aanhef">
      <legend className="fieldset__legend">Aanhef</legend>
      <div className="choice-row">
        {AANHEF_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={error ? 'choice choice--row choice--error' : 'choice choice--row'}
          >
            <input
              className="choice__input"
              type="radio"
              name="aanhef"
              value={option.value}
              checked={form.aanhef === option.value}
              aria-describedby={error ? 'err-aanhef' : undefined}
              onChange={() => {
                form.setAanhef(option.value);
                recordFieldEdit(form, ['aanhef']);
              }}
            />
            <span className="choice__body">
              <span className="choice__title">{option.label}</span>
            </span>
            <span className="choice__check">
              <Icon name="check" />
            </span>
          </label>
        ))}
      </div>
      <FieldMessage id="err-aanhef" message={error} />
    </fieldset>
  );
}

function PassportNotice() {
  return (
    <p className="notice">
      <Icon name="info" />
      <span>
        <strong>Let op!</strong> De gegevens moeten overeenkomen met de gegevens op uw paspoort!
      </span>
    </p>
  );
}

// "Gegevens hoofdboeker", bound to the same booking-flow state so validation and submit stay shared.
export default function DemoTravelsDetailsForm({ form }: { form: DemoTravelsDetailsFormState }) {
  return (
    <section className="form-tile" aria-labelledby="tile-booker">
      <h2 className="form-tile__title h3" id="tile-booker">
        Gegevens hoofdboeker
      </h2>
      <PassportNotice />
      <AanhefField form={form} />
      <div className="form-grid">
        {TEXT_FIELDS_BEFORE_COUNTRY.map((config) => (
          <TextField key={config.field} form={form} config={config} />
        ))}
        <CountryField form={form} />
        {TEXT_FIELDS_AFTER_COUNTRY.map((config) => (
          <TextField
            key={config.field}
            form={form}
            config={config}
            wide={config.field === 'emailadres'}
          />
        ))}
      </div>
    </section>
  );
}
