import type {
  HajjDetailPerson,
  HajjRegistrationDetail,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #770: one registration as the detail page receives it, for the dashboard tests.

export function detailPerson(overrides: Partial<HajjDetailPerson> = {}): HajjDetailPerson {
  return {
    id: 'person-1',
    isMainApplicant: true,
    personType: 'adult',
    relationship: 'self',
    firstName: 'Aisha',
    lastName: 'Jansen',
    gender: 'female',
    dateOfBirth: '1980-02-03',
    nationality: 'NL',
    email: 'aisha@example.com',
    phone: '0612345678',
    nusukAccountEmail: null,
    passportNumber: 'NX1234567',
    passportExpiryDate: '2032-01-01',
    roomType: '2-persoons',
    hasPhoto: true,
    hasPassportCopy: true,
    isOffTrip: false,
    ...overrides,
  };
}

export function registrationDetail(
  overrides: Partial<HajjRegistrationDetail> = {},
): HajjRegistrationDetail {
  return {
    id: 'reg-1',
    registrationNumber: 'HAJ-2027-05-0001',
    season: { id: 's2', slug: 'hadj-mei-2027', name: 'Hadj mei 2027', maxPersons: 4 },
    status: 'new',
    displayStatus: overrides.status ?? 'new',
    statusReason: null,
    source: 'public',
    createdAt: '2026-12-01T10:30:00Z',
    consentAt: '2026-12-01T10:29:00Z',
    companionCount: 0,
    contact: { firstName: 'Contact', lastName: 'Persoon', email: 'c@example.com', phone: '061' },
    address: {
      street: 'Teststraat',
      houseNumber: '1',
      postalCode: '1000AA',
      city: 'Amsterdam',
      countryCode: 'NL',
    },
    emergency: { name: 'Nood', phone: '0687654321', relationship: 'broer' },
    packageId: null,
    packageName: null,
    packageTripName: null,
    travellerCount: 1,
    missing: null,
    detailsState: null,
    detailsFilled: null,
    detailsTotal: null,
    roomType: null,
    nusukReference: null,
    hasNusukConfirmation: false,
    tripId: null,
    packageCheckRequestedAt: null,
    packageReminderCount: 0,
    packageReportedAt: null,
    reportedPersonCount: null,
    detailsRequestedAt: null,
    detailsReminderCount: 0,
    detailsSubmittedAt: null,
    customerUpdatedAt: null,
    persons: [detailPerson()],
    customAnswers: [],
    ...overrides,
  };
}
