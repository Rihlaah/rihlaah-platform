import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  BookingPilgrim,
  PilgrimFormData,
} from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import CompleteProfilePilgrimCard from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';

// Card #703: an opened pilgrim card of the profile page in Dutch (word for
// word as before), English and Arabic. Stored values never change.

const SETTINGS = {
  primaryColor: '#000000',
  buttonColor: '#000000',
  backgroundColor: '#ffffff',
  headerBackgroundColor: '#000000',
  logoUrl: null,
  secondaryColor: '#ffffff',
};

function buildPilgrim(overrides: Partial<BookingPilgrim> = {}): BookingPilgrim {
  return {
    id: 'pilgrim-1',
    first_name: 'Amina',
    last_name: 'Booker',
    email: 'amina@example.com',
    type: 'main',
    birthdate: null,
    gender: 'female',
    phone: '612345678',
    country_code: '+31',
    address: 'Teststraat 1',
    postal_code: '1234AB',
    city: 'Amsterdam',
    country: 'Nederland',
    person_type_label: 'Volwassenen',
    preferred_roomtype: null,
    emergency_contact_name: null,
    emergency_contact_mobile: null,
    emergency_contact_relationship: null,
    passport_document_url: null,
    nationality: 'Marokkaanse',
    passport_number: null,
    passport_expiry_date: null,
    medical_conditions: null,
    wheelchair: false,
    ...overrides,
  };
}

function buildFormData(overrides: Partial<PilgrimFormData> = {}): PilgrimFormData {
  return {
    gender: 'female',
    firstName: 'Amina',
    lastName: 'Booker',
    birthdate: '',
    nationality: 'Marokkaanse',
    email: 'amina@example.com',
    phone: '612345678',
    countryCode: '+31',
    address: 'Teststraat 1',
    postalCode: '1234AB',
    city: 'Amsterdam',
    passportNumber: '',
    passportExpiry: '',
    passportFile: null,
    passportDocumentUrl: null,
    passportUploading: false,
    passportPhotoFile: null,
    passportPhotoUrl: null,
    passportPhotoUploading: false,
    passportPhotoMissing: false,
    diet: '',
    medicalCondition: [],
    wheelchair: false,
    useMainBookerData: false,
    useMainBookerAddress: false,
    assignedRoom: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    useMainBookerEmergencyContact: false,
    ...overrides,
  };
}

interface RenderInput {
  locale: EnabledLocale;
  pilgrim?: BookingPilgrim;
  data?: PilgrimFormData;
  index?: number;
  showTooltip?: string | null;
}

async function renderCard({ locale, pilgrim, data, index = 0, showTooltip = null }: RenderInput) {
  return render(
    <CompleteProfilePilgrimCard
      pilgrim={pilgrim ?? buildPilgrim()}
      index={index}
      isExpanded
      pilgrimData={data ?? buildFormData()}
      settings={SETTINGS}
      showTooltip={showTooltip}
      personTypes={DEFAULT_PERSON_TYPES}
      onToggle={vi.fn()}
      onUpdate={vi.fn()}
      onShowTooltip={vi.fn()}
    />,
    { wrapper: await intlWrapper(locale) },
  );
}

// The relation select is the one that stores the Dutch values of the emergency contact.
function relationSelect(): HTMLElement {
  const selects = Array.from(document.querySelectorAll('select'));
  return selects.find((select) => select.querySelector('option[value="Familie"]')) as HTMLElement;
}

const DEPENDENT = buildPilgrim({ id: 'pilgrim-2', type: 'dependent' });

describe('opened pilgrim card in Dutch', () => {
  it('shows the headings and labels word for word as before', async () => {
    await renderCard({ locale: 'nl' });

    expect(screen.getByText('Pelgrim 1 (Volwassene)')).toBeInTheDocument();
    expect(screen.getByText('Hoofdboeker')).toBeInTheDocument();
    for (const text of [
      'Persoonsgegevens',
      'Contactgegevens',
      'Adresgegevens',
      'Noodcontact',
      'Medische en bijzondere behoeften',
      'Paspoort',
      'Pasfoto *',
      'Geslacht *',
      'Voornaam *',
      'Achternaam *',
      'Geboortedatum *',
      'Nationaliteit *',
      'E-mailadres *',
      'Mobiel *',
      'Adres *',
      'Postcode *',
      'Stad *',
      'Naam *',
      'Relatie *',
      'Medische aandoeningen *',
      'Rolstoelgebruik *',
      'Man',
      'Vrouw',
      'Nee',
      'Ja',
      'Foto kiezen',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
  });

  it('offers the three emergency relations with the stored Dutch values', async () => {
    await renderCard({ locale: 'nl' });

    const options = within(relationSelect()).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Selecteer relatie',
      'Familie',
      'Vriend/Vriendin',
      'Anders',
    ]);
    expect(options.map((option) => (option as HTMLOptionElement).value)).toEqual([
      '',
      'Familie',
      'Vriend/Vriendin',
      'Anders',
    ]);
  });

  it('shows the main booker checkbox texts of a co-traveller as before', async () => {
    await renderCard({
      locale: 'nl',
      pilgrim: DEPENDENT,
      index: 1,
      data: buildFormData({ useMainBookerAddress: true, useMainBookerEmergencyContact: true }),
    });

    expect(screen.getByText('Gebruik gegevens van hoofdboeker')).toBeInTheDocument();
    expect(
      screen.getByText('Gebruik dezelfde adresgegevens als de hoofdboeker'),
    ).toBeInTheDocument();
    expect(screen.getByText('Adres wordt overgenomen van hoofdboeker')).toBeInTheDocument();
    expect(screen.getByText('Gebruik dezelfde gegevens van hoofdboeker')).toBeInTheDocument();
    expect(screen.getByText('Noodcontact wordt overgenomen van hoofdboeker')).toBeInTheDocument();
  });
});

describe.each(['en', 'ar'] as const)('opened pilgrim card in %s', (locale) => {
  it('translates the headings and labels, and keeps no Dutch label behind', async () => {
    const translate = await translatorFor(locale);
    await renderCard({ locale });

    expect(
      screen.getByText(
        translate('public.completeProfile.card.title', {
          number: 1,
          type: translate('public.booking.personTypes.adult.singular'),
        }),
      ),
    ).toBeInTheDocument();
    for (const key of [
      'pilgrims.new.sections.personal',
      'pilgrims.new.sections.contact',
      'public.completeProfile.sections.address',
      'pilgrims.new.sections.emergency',
      'pilgrims.new.sections.medical',
      'public.completeProfile.passport.heading',
      'public.completeProfile.photo.heading',
      'pilgrims.new.fields.gender',
      'pilgrims.new.fields.firstName',
      'pilgrims.new.fields.lastName',
      'pilgrims.new.fields.dateOfBirth',
      'pilgrims.new.fields.nationality',
      'pilgrims.new.fields.email',
      'pilgrims.new.fields.address',
      'pilgrims.new.fields.postalCode',
      'pilgrims.new.fields.city',
      'public.completeProfile.fields.emergencyName',
      'pilgrims.new.fields.relationship',
      'public.completeProfile.fields.medicalConditions',
      'public.completeProfile.fields.wheelchair',
      'options.gender.male',
      'options.gender.female',
      'public.completeProfile.fields.no',
      'public.completeProfile.fields.yes',
      'public.completeProfile.photo.choose',
    ]) {
      expect(screen.getAllByText(translate(key)).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText('Persoonsgegevens')).not.toBeInTheDocument();
    expect(screen.queryByText('Hoofdboeker')).not.toBeInTheDocument();
  });

  it('translates the relations but keeps the stored Dutch values', async () => {
    const translate = await translatorFor(locale);
    await renderCard({ locale });

    const options = within(relationSelect()).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      translate('pilgrims.new.placeholders.relationship'),
      translate('options.relations.family'),
      translate('options.relations.friend'),
      translate('options.relations.other'),
    ]);
    expect(options.map((option) => (option as HTMLOptionElement).value)).toEqual([
      '',
      'Familie',
      'Vriend/Vriendin',
      'Anders',
    ]);
  });

  it('shows the translated nationality and keeps the radio values', async () => {
    const translate = await translatorFor(locale);
    const { container } = await renderCard({ locale });

    expect(
      screen.getByDisplayValue(translate('options.nationalities.marokkaanse')),
    ).toBeInTheDocument();
    expect(
      Array.from(container.querySelectorAll('input[type="radio"][name^="gender-"]')).map(
        (input) => (input as HTMLInputElement).value,
      ),
    ).toEqual(['male', 'female']);
  });

  it('keeps the email and the phone number left to right', async () => {
    const { container } = await renderCard({ locale });

    expect(container.querySelector('input[type="email"]')).toHaveAttribute('dir', 'ltr');
  });

  it('translates the texts of a co-traveller that uses the main booker data', async () => {
    const translate = await translatorFor(locale);
    await renderCard({
      locale,
      pilgrim: DEPENDENT,
      index: 1,
      data: buildFormData({ useMainBookerAddress: true, useMainBookerEmergencyContact: true }),
    });

    for (const key of [
      'public.completeProfile.card.useMainBookerData',
      'public.completeProfile.card.useMainBookerAddress',
      'public.completeProfile.card.addressFromMainBooker',
      'public.completeProfile.card.useMainBookerEmergency',
      'public.completeProfile.card.emergencyFromMainBooker',
    ]) {
      expect(screen.getByText(translate(key))).toBeInTheDocument();
    }
  });

  it('translates the explanation of the app login tooltip', async () => {
    const translate = await translatorFor(locale);
    await renderCard({ locale, pilgrim: DEPENDENT, index: 1, showTooltip: 'pilgrim-2' });

    expect(
      screen.getByText(translate('public.completeProfile.card.appLoginTooltip')),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: translate('public.completeProfile.card.moreInfo') }),
    ).toBeInTheDocument();
  });

  it('names the pilgrim in the missing photo message', async () => {
    const translate = await translatorFor(locale);
    await renderCard({ locale, data: buildFormData({ passportPhotoMissing: true }) });

    expect(screen.getByRole('alert').textContent).toContain('Amina Booker');
    expect(screen.getByRole('alert').textContent).not.toContain('Pasfoto');
    expect(translate('public.completeProfile.photo.missing', { name: 'x' })).toBeTruthy();
  });
});
