import { formatDutchDate } from '@/lib/services/hajj/hajj-season-dates';
import {
  hasShortPassport,
  isBelowMinimumAge,
  requiredPassportExpiryIso,
} from '@/lib/services/hajj-registration/registration-warnings';
import { bindField } from '@/lib/services/hajj-registration-form/field-binding';
import { HAJJ_PERSON_TYPE_LABELS } from '@/lib/services/hajj-registration-form/person-labels';
import { todayCalendarDate } from '@/lib/utils/calendar-date';
import { dutchCountryOptions } from '@/lib/utils/country-options';
import {
  CARD,
  FIELD_ERROR,
  GRID_TWO,
  hajjErrorId,
  STEP_HEADING,
} from '@/lib/utils/hajj-registration-ui';

import ChoiceField from './ChoiceField';
import ErrorSummary from './ErrorSummary';
import PersonDocuments from './PersonDocuments';
import SelectField from './SelectField';
import TextField from './TextField';
import WizardActions from './WizardActions';

import type { HajjWizardController } from '@/hooks/useHajjWizard';
import type { HajjPersonForm } from '@/lib/services/hajj-registration-form/registration-form-state';
import type { HajjWizardConfig } from '@/lib/services/hajj-registration-form/wizard-config';
import type { RefObject } from 'react';

const GENDER_OPTIONS = [
  { value: 'male', label: 'Man' },
  { value: 'female', label: 'Vrouw' },
];

const RELATIONSHIP_OPTIONS = [
  { value: 'partner', label: 'Partner' },
  { value: 'child', label: 'Kind' },
  { value: 'parent', label: 'Ouder' },
  { value: 'sibling', label: 'Broer of zus' },
  { value: 'other', label: 'Anders' },
];

interface PersonPartProps {
  controller: HajjWizardController;
  config: HajjWizardConfig;
  person: HajjPersonForm;
  prefix: string;
}

function passportWarning(person: HajjPersonForm, config: HajjWizardConfig): string | null {
  if (
    !person.passport_expiry_date ||
    !hasShortPassport(person.passport_expiry_date, config.expectedStartDate)
  ) {
    return null;
  }
  const required = formatDutchDate(requiredPassportExpiryIso(config.expectedStartDate));
  return `Let op: dit paspoort is niet lang genoeg geldig. Nusuk vraagt een paspoort dat geldig is tot na ${required} (6 maanden na aankomst). U kunt zich wel aanmelden; vraag op tijd een nieuw paspoort aan.`;
}

function ageWarning(person: HajjPersonForm, config: HajjWizardConfig): string | null {
  const season = { expectedStartDate: config.expectedStartDate, minAge: config.minAge };
  if (!person.date_of_birth || !isBelowMinimumAge(person.date_of_birth, season)) {
    return null;
  }
  return `Let op: deze reiziger is op ${formatDutchDate(config.expectedStartDate)} jonger dan ${config.minAge} jaar. U kunt zich wel aanmelden; ${config.organizationName} neemt contact met u op.`;
}

function IdentityFields({ controller, config, person, prefix }: PersonPartProps) {
  const bind = (field: string) => bindField(controller, `${prefix}.${field}`);
  const isMain = controller.form.personIndex === 0;
  return (
    <div className={GRID_TWO}>
      <TextField {...bind('first_name')} label="Voornamen (zoals in het paspoort)" />
      <TextField {...bind('last_name')} label="Achternaam (zoals in het paspoort)" />
      <ChoiceField {...bind('gender')} legend="Geslacht" options={GENDER_OPTIONS} />
      <TextField
        {...bind('date_of_birth')}
        label="Geboortedatum"
        type="date"
        max={todayCalendarDate()}
        warning={ageWarning(person, config)}
      />
      <SelectField
        {...bind('nationality')}
        label="Nationaliteit (land van het paspoort)"
        options={dutchCountryOptions()}
      />
      {!isMain && (
        <SelectField
          {...bind('relationship')}
          label="Relatie tot de hoofdaanmelder"
          options={RELATIONSHIP_OPTIONS}
        />
      )}
    </div>
  );
}

function NusukEmailField({ controller, person, prefix }: Omit<PersonPartProps, 'config'>) {
  const binding = bindField(controller, `${prefix}.nusuk_account_email`);
  return (
    <div className="md:col-span-2">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-[var(--hajj-ink)]">
        <input
          type="checkbox"
          checked={person.nusuk_email_differs}
          onChange={(event) =>
            controller.setField(`${prefix}.nusuk_email_differs`, event.target.checked)
          }
          className="h-5 w-5 accent-[var(--hajj-ink)]"
        />
        Ik heb al een Nusuk-account met een ander e-mailadres
      </label>
      {person.nusuk_email_differs ? (
        <TextField
          {...binding}
          label="E-mailadres van het Nusuk-account"
          type="email"
          inputMode="email"
        />
      ) : (
        <>
          <p className="mt-1 text-sm text-[var(--hajj-muted)]">
            Voor Nusuk gebruiken wij het e-mailadres hierboven. Iedere volwassene heeft een eigen
            account nodig.
          </p>
          {binding.error && (
            <p id={hajjErrorId(binding.path)} className={FIELD_ERROR}>
              {binding.error}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function ContactFields({ controller, person, prefix }: Omit<PersonPartProps, 'config'>) {
  if (person.person_type !== 'adult') {
    return null;
  }
  const bind = (field: string) => bindField(controller, `${prefix}.${field}`);
  return (
    <div className={GRID_TWO}>
      <TextField {...bind('email')} label="E-mailadres" type="email" inputMode="email" />
      <TextField
        {...bind('phone')}
        label="Mobiel nummer"
        type="tel"
        inputMode="tel"
        hint="Nusuk stuurt hier sms-codes naartoe."
      />
      <NusukEmailField controller={controller} person={person} prefix={prefix} />
    </div>
  );
}

function PassportFields({ controller, config, person, prefix }: PersonPartProps) {
  const bind = (field: string) => bindField(controller, `${prefix}.${field}`);
  return (
    <div className={GRID_TWO}>
      <TextField {...bind('passport_number')} label="Paspoortnummer" autoComplete="off" />
      <TextField
        {...bind('passport_expiry_date')}
        label="Paspoort geldig tot"
        type="date"
        warning={passportWarning(person, config)}
      />
    </div>
  );
}

function personSubtitle(person: HajjPersonForm, index: number): string {
  return index === 0 ? 'Hoofdaanmelder (uzelf)' : HAJJ_PERSON_TYPE_LABELS[person.person_type];
}

export default function PersonStep({
  controller,
  config,
  headingRef,
}: {
  controller: HajjWizardController;
  config: HajjWizardConfig;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const { form } = controller;
  const index = form.personIndex;
  const person = form.persons[index];
  if (!person) {
    return null;
  }
  const prefix = `persons.${index}`;
  const isLast = index === form.persons.length - 1;
  const parts = { controller, config, person, prefix };
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        controller.goNext();
      }}
      className="flex flex-col gap-6"
    >
      <div>
        <h2 ref={headingRef} tabIndex={-1} className={STEP_HEADING}>
          Reiziger {index + 1} van {form.persons.length}
        </h2>
        <p className="mt-1 text-base font-medium">{personSubtitle(person, index)}</p>
      </div>
      <ErrorSummary errors={controller.errors} />
      <div className={`${CARD} flex flex-col gap-6`}>
        <IdentityFields {...parts} />
        <ContactFields {...parts} />
        <PassportFields {...parts} />
      </div>
      <div className={CARD}>
        <PersonDocuments controller={controller} config={config} />
      </div>
      <WizardActions
        onBack={controller.goBack}
        nextLabel={isLast ? 'Volgende: controleren' : 'Volgende reiziger'}
      />
    </form>
  );
}
