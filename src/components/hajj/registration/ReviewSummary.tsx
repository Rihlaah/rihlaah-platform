import { formatDutchDate } from '@/lib/services/hajj/hajj-season-dates';
import { computeRegistrationWarnings } from '@/lib/services/hajj-registration/registration-warnings';
import {
  HAJJ_PERSON_TYPE_LABELS,
  HAJJ_RELATIONSHIP_LABELS,
} from '@/lib/services/hajj-registration-form/person-labels';
import { dutchCountryName } from '@/lib/utils/country-options';
import {
  CARD,
  FIELD_WARNING,
  LINK_BUTTON,
  SECTION_HEADING,
} from '@/lib/utils/hajj-registration-ui';

import type { HajjWizardController } from '@/hooks/useHajjWizard';
import type { HajjPersonForm } from '@/lib/services/hajj-registration-form/registration-form-state';
import type { HajjWizardConfig } from '@/lib/services/hajj-registration-form/wizard-config';
import type { HajjDocumentRequirement } from '@/lib/types/hajj';
import type { ReactNode } from 'react';

type Row = [label: string, value: string];

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-2 text-[15px] sm:grid-cols-[200px_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-[var(--hajj-muted)]">{label}</dt>
          <dd className="font-medium break-words text-[var(--hajj-ink)]">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function SummaryCard(props: {
  title: string;
  editLabel: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className={SECTION_HEADING}>{props.title}</h3>
        <button
          type="button"
          className={LINK_BUTTON}
          onClick={props.onEdit}
          aria-label={props.editLabel}
        >
          Wijzigen
        </button>
      </div>
      {props.children}
    </section>
  );
}

function documentState(path: string | null, requirement: HajjDocumentRequirement): string | null {
  if (requirement === 'hidden') {
    return null;
  }
  if (path) {
    return 'Toegevoegd';
  }
  return requirement === 'optional' ? 'Nog niet toegevoegd (kan later)' : 'Ontbreekt';
}

function personRows(person: HajjPersonForm, index: number, config: HajjWizardConfig): Row[] {
  const isAdult = person.person_type === 'adult';
  const nusukEmail = person.nusuk_email_differs ? person.nusuk_account_email : person.email;
  const rows: Array<Row | null> = [
    ['Soort', HAJJ_PERSON_TYPE_LABELS[person.person_type]],
    index > 0 && person.relationship
      ? ['Relatie', HAJJ_RELATIONSHIP_LABELS[person.relationship]]
      : null,
    ['Geslacht', person.gender === 'male' ? 'Man' : 'Vrouw'],
    ['Geboortedatum', formatDutchDate(person.date_of_birth)],
    ['Nationaliteit', dutchCountryName(person.nationality)],
    isAdult ? ['E-mailadres', person.email] : null,
    isAdult ? ['Mobiel nummer', person.phone] : null,
    isAdult ? ['Nusuk-account', nusukEmail] : null,
    [
      'Paspoort',
      `${person.passport_number.replace(/\s/g, '').toUpperCase()} · geldig tot ${formatDutchDate(person.passport_expiry_date)}`,
    ],
  ];
  const documents: Array<[string, string | null]> = [
    ['Foto van het paspoort', documentState(person.passport_path, config.passportCopyRequirement)],
    ['Pasfoto', documentState(person.photo_path, config.photoRequirement)],
  ];
  const documentRows = documents.filter((row): row is Row => row[1] !== null);
  return [...rows.filter((row): row is Row => row !== null), ...documentRows];
}

function MainApplicantCard({ controller }: { controller: HajjWizardController }) {
  const { contact, address, emergency } = controller.form;
  const rows: Row[] = [
    ['Naam', `${contact.first_name} ${contact.last_name}`],
    ['E-mailadres', contact.email],
    ['Mobiel nummer', contact.phone],
    [
      'Adres',
      `${address.street} ${address.house_number}, ${address.postal_code} ${address.city}, ${dutchCountryName(address.country_code)}`,
    ],
    ['Noodcontact', `${emergency.name} (${emergency.relationship}), ${emergency.phone}`],
  ];
  return (
    <SummaryCard
      title="Hoofdaanmelder"
      editLabel="Gegevens van de hoofdaanmelder wijzigen"
      onEdit={() => controller.goTo({ step: 2, personIndex: 0 })}
    >
      <Rows rows={rows} />
    </SummaryCard>
  );
}

export default function ReviewSummary({
  controller,
  config,
}: {
  controller: HajjWizardController;
  config: HajjWizardConfig;
}) {
  const { persons } = controller.form;
  const warnings = computeRegistrationWarnings(
    persons.map((person, index) => ({ ...person, person_key: index })),
    { expectedStartDate: config.expectedStartDate, minAge: config.minAge },
  );
  return (
    <div className="flex flex-col gap-4">
      <MainApplicantCard controller={controller} />
      {persons.map((person, index) => {
        const name = `${person.first_name} ${person.last_name}`.trim() || `Reiziger ${index + 1}`;
        return (
          <SummaryCard
            key={index}
            title={name}
            editLabel={`Gegevens van ${name} wijzigen`}
            onEdit={() => controller.goTo({ step: 3, personIndex: index })}
          >
            <Rows rows={personRows(person, index, config)} />
            {warnings
              .filter((warning) => warning.person_key === index)
              .map((warning) => (
                <p key={warning.kind} className={FIELD_WARNING}>
                  {warning.message}
                </p>
              ))}
          </SummaryCard>
        );
      })}
    </div>
  );
}
