import { bindField } from '@/lib/services/hajj-registration-form/field-binding';
import { dutchCountryOptions } from '@/lib/utils/country-options';
import { CARD, GRID_TWO, SECTION_HEADING, STEP_HEADING } from '@/lib/utils/hajj-registration-ui';

import ErrorSummary from './ErrorSummary';
import SelectField from './SelectField';
import TextField from './TextField';
import WizardActions from './WizardActions';

import type { HajjWizardController } from '@/hooks/useHajjWizard';
import type { RefObject } from 'react';

type Controller = HajjWizardController;

function ContactFields({ controller }: { controller: Controller }) {
  const bind = (path: string) => bindField(controller, path);
  return (
    <fieldset className={CARD}>
      <legend className={`${SECTION_HEADING} float-left mb-4 w-full`}>Uw gegevens</legend>
      <div className={`${GRID_TWO} clear-both`}>
        <TextField {...bind('contact.first_name')} label="Voornaam" autoComplete="given-name" />
        <TextField {...bind('contact.last_name')} label="Achternaam" autoComplete="family-name" />
        <TextField
          {...bind('contact.email')}
          label="E-mailadres"
          type="email"
          autoComplete="email"
          inputMode="email"
          hint="Hier sturen wij de bevestiging naartoe."
        />
        <TextField
          {...bind('contact.phone')}
          label="Mobiel nummer"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
        />
      </div>
    </fieldset>
  );
}

function AddressFields({ controller }: { controller: Controller }) {
  const bind = (path: string) => bindField(controller, path);
  return (
    <fieldset className={CARD}>
      <legend className={`${SECTION_HEADING} float-left mb-4 w-full`}>Uw adres</legend>
      <div className={`${GRID_TWO} clear-both`}>
        <TextField {...bind('address.street')} label="Straat" autoComplete="address-line1" />
        <TextField {...bind('address.house_number')} label="Huisnummer en toevoeging" />
        <TextField {...bind('address.postal_code')} label="Postcode" autoComplete="postal-code" />
        <TextField {...bind('address.city')} label="Plaats" autoComplete="address-level2" />
        <SelectField
          {...bind('address.country_code')}
          label="Land"
          autoComplete="country"
          options={dutchCountryOptions()}
        />
      </div>
    </fieldset>
  );
}

function EmergencyFields({ controller }: { controller: Controller }) {
  const bind = (path: string) => bindField(controller, path);
  return (
    <fieldset className={CARD}>
      <legend className={`${SECTION_HEADING} float-left mb-1 w-full`}>Noodcontact</legend>
      <p className="clear-both mb-4 text-[15px]">
        Iemand die niet meegaat en die wij kunnen bellen als er iets is.
      </p>
      <div className={GRID_TWO}>
        <TextField {...bind('emergency.name')} label="Naam" />
        <TextField {...bind('emergency.phone')} label="Telefoonnummer" type="tel" inputMode="tel" />
        <TextField
          {...bind('emergency.relationship')}
          label="Wie is dit voor u?"
          hint="Bijvoorbeeld broer, dochter of buurman."
        />
      </div>
    </fieldset>
  );
}

export default function MainApplicantStep({
  controller,
  headingRef,
}: {
  controller: Controller;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        controller.goNext();
      }}
      className="flex flex-col gap-6"
    >
      <h2 ref={headingRef} tabIndex={-1} className={STEP_HEADING}>
        Hoofdaanmelder
      </h2>
      <p className="text-base leading-relaxed">
        U bent onze contactpersoon voor deze aanmelding. Wij mailen en bellen u over de hele groep.
      </p>
      <ErrorSummary errors={controller.errors} />
      <ContactFields controller={controller} />
      <AddressFields controller={controller} />
      <EmergencyFields controller={controller} />
      <WizardActions onBack={controller.goBack} nextLabel="Volgende: reizigers" />
    </form>
  );
}
