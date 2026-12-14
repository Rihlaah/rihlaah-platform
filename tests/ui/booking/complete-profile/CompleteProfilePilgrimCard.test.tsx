import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import CompleteProfilePilgrimCard, {
  type BookingPilgrim,
  type PilgrimFormData,
  type Settings,
} from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';

/**
 * Card #240 slice P4: the pilgrim card header derives its label from
 * `personTypeByName(personTypes, label)?.label_singular ?? label` instead of
 * the removed `convertPluralLabel()` table, and only falls back to the
 * age-based `derivePilgrimTypeFallback` when `person_type_label` is empty.
 */

function buildPilgrim(overrides: Partial<BookingPilgrim> = {}): BookingPilgrim {
  return {
    id: 'pilgrim-1',
    first_name: 'Amina',
    last_name: 'Booker',
    email: 'amina@example.com',
    type: 'dependent',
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
    nationality: 'Nederlandse',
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
    nationality: 'Nederlandse',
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

const SETTINGS: Settings = {
  primaryColor: '#000000',
  buttonColor: '#000000',
  backgroundColor: '#ffffff',
  headerBackgroundColor: '#000000',
  logoUrl: null,
  secondaryColor: '#ffffff',
};

interface RenderCardInput {
  pilgrim: BookingPilgrim;
  index: number;
  personTypes: PersonTypeConfig[];
}

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

function renderCard({ pilgrim, index, personTypes }: RenderCardInput) {
  render(
    <CompleteProfilePilgrimCard
      pilgrim={pilgrim}
      index={index}
      isExpanded={false}
      pilgrimData={buildFormData()}
      settings={SETTINGS}
      showTooltip={null}
      personTypes={personTypes}
      onToggle={vi.fn()}
      onUpdate={vi.fn()}
      onShowTooltip={vi.fn()}
    />,
    { wrapper },
  );
}

beforeEach(async () => {
  wrapper = await intlWrapper('nl');
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-11T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CompleteProfilePilgrimCard header label', () => {
  it('uses the matching person type label_singular', () => {
    const personTypes: PersonTypeConfig[] = [
      {
        name: 'Kinderen zonder bed',
        label_singular: 'Kind (zonder bed)',
        active: true,
        sortOrder: 3,
        room_places: 0,
        price_rule: { kind: 'none' },
      },
    ];
    renderCard({
      pilgrim: buildPilgrim({ person_type_label: 'Kinderen zonder bed', type: 'dependent' }),
      index: 1,
      personTypes,
    });

    expect(screen.getByText('Pelgrim 2 (Kind (zonder bed))')).toBeInTheDocument();
  });

  it('falls back to the label verbatim when no config entry matches', () => {
    renderCard({
      pilgrim: buildPilgrim({ person_type_label: 'Senioren', type: 'dependent' }),
      index: 1,
      personTypes: [],
    });

    expect(screen.getByText('Pelgrim 2 (Senioren)')).toBeInTheDocument();
  });

  it('shows "Baby" (not "Baby\'s") for the legacy DEFAULT_PERSON_TYPES config', () => {
    renderCard({
      pilgrim: buildPilgrim({ person_type_label: "Baby's", type: 'dependent' }),
      index: 2,
      personTypes: DEFAULT_PERSON_TYPES,
    });

    expect(screen.getByText('Pelgrim 3 (Baby)')).toBeInTheDocument();
    expect(screen.queryByText(/Baby's/)).not.toBeInTheDocument();
  });

  it('uses the age-based fallback only when the label is empty (adult)', () => {
    renderCard({
      pilgrim: buildPilgrim({
        person_type_label: '',
        type: 'dependent',
        birthdate: '1985-01-01',
      }),
      index: 1,
      personTypes: DEFAULT_PERSON_TYPES,
    });

    expect(screen.getByText('Pelgrim 2 (Volwassene)')).toBeInTheDocument();
  });

  it('uses the age-based fallback only when the label is empty (child)', () => {
    renderCard({
      pilgrim: buildPilgrim({
        person_type_label: null,
        type: 'dependent',
        birthdate: '2020-01-01',
      }),
      index: 1,
      personTypes: DEFAULT_PERSON_TYPES,
    });

    expect(screen.getByText('Pelgrim 2 (Kind)')).toBeInTheDocument();
  });
});
