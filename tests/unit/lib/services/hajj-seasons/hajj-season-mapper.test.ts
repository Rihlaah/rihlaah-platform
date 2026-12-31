import { describe, expect, it } from 'vitest';

import {
  amsterdamLocalToInstant,
  instantToAmsterdamLocal,
} from '@/lib/services/hajj-seasons/amsterdam-time';
import {
  toSeasonDetail,
  toSeasonListItem,
  toSeasonPayload,
} from '@/lib/services/hajj-seasons/hajj-season-mapper';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import { hajjSeasonInputSchema } from '@/lib/validations/hajj-season.schema';

import type { HajjSeasonRow } from '@/lib/services/hajj-seasons/hajj-season-rows';

// Card #683: form <-> database row of a season. An empty value is left out of the contact object,
// the registration window is Amsterdam civil time in the form and an instant in the row.

const FORM = {
  label: 'Hadj 2027',
  hijriYear: '1448',
  expectedStartDate: '2027-05-01',
  expectedEndDate: '2027-05-25',
  registrationOpensAt: '',
  registrationClosesAt: '',
  whatsappNumber: '',
  communityUrl: '',
  saudiPartnerNames: [],
  privacyUrl: '',
  passportCopyRequirement: 'required',
  photoRequirement: 'optional',
  maxPersons: '10',
};

function payloadOf(overrides: Record<string, unknown> = {}) {
  return toSeasonPayload(hajjSeasonInputSchema.parse({ ...FORM, ...overrides }));
}

const ADDRESSES = { rihlaahPath: '/hadj/umrah/hadj-mei-2027', rihlaahUrl: null, ownUrl: null };

const ROW: HajjSeasonRow = {
  id: 'season-1',
  slug: 'hadj-mei-2027',
  label: 'Hadj 2027',
  hijri_year: 1448,
  status: 'draft',
  expected_start_date: '2027-05-01',
  expected_end_date: '2027-05-25',
  registration_opens_at: '2027-04-10T16:00:00+00:00',
  registration_closes_at: null,
  contact: { whatsapp_number: '+31612345678' },
  saudi_partner_names: ['Al Safwa'],
  privacy_url: null,
  passport_copy_requirement: 'required',
  photo_requirement: 'optional',
  max_persons: 12,
  hajj_registrations: [{ count: 4 }],
};

describe('amsterdam time', () => {
  it('converts summer and winter time to the right instant and back', () => {
    expect(amsterdamLocalToInstant('2027-04-10T18:00')).toBe('2027-04-10T16:00:00.000Z');
    expect(amsterdamLocalToInstant('2027-01-10T09:00')).toBe('2027-01-10T08:00:00.000Z');
    expect(instantToAmsterdamLocal('2027-04-10T16:00:00+00:00')).toBe('2027-04-10T18:00');
    expect(instantToAmsterdamLocal('2027-01-10T08:00:00Z')).toBe('2027-01-10T09:00');
  });
});

describe('season features', () => {
  it('a form without features stores an empty object (everything off)', () => {
    expect(payloadOf().features).toEqual({});
  });

  it('stores only the features that are on and reads them back', () => {
    const features = { ...NO_HAJJ_FEATURES, other: true, questions: ['nusuk', 'call_me'] };
    const payload = payloadOf({ features });
    expect(payload.features).toEqual({ other: true, questions: ['nusuk', 'call_me'] });
    expect(
      toSeasonDetail(
        { ...ROW, features: payload.features },
        { addresses: ADDRESSES, waitingForPrices: 0 },
      ).values.features,
    ).toEqual(features);
  });

  it('refuses an unknown question', () => {
    const features = { ...NO_HAJJ_FEATURES, questions: ['blood_type'] };
    expect(() => payloadOf({ features })).toThrow();
  });
});

describe('toSeasonPayload', () => {
  it('leaves an empty contact value out of the object and keeps no other keys', () => {
    expect(payloadOf().contact).toEqual({});
    expect(payloadOf({ whatsappNumber: '+31 6 12345678' }).contact).toEqual({
      whatsapp_number: '+31612345678',
    });
    expect(payloadOf({ communityUrl: 'https://chat.whatsapp.com/abc' }).contact).toEqual({
      community_url: 'https://chat.whatsapp.com/abc',
    });
  });

  it('never carries the organisation, the slug or the status', () => {
    const keys = Object.keys(payloadOf());

    expect(keys).not.toContain('organization_id');
    expect(keys).not.toContain('slug');
    expect(keys).not.toContain('status');
  });

  it('maps the fields to their columns and the window to instants', () => {
    const payload = payloadOf({
      registrationOpensAt: '2027-04-10T18:00',
      saudiPartnerNames: ['Al Safwa', ' '],
      privacyUrl: 'https://example.org/privacy',
    });

    expect(payload).toMatchObject({
      label: 'Hadj 2027',
      hijri_year: 1448,
      expected_start_date: '2027-05-01',
      expected_end_date: '2027-05-25',
      registration_opens_at: '2027-04-10T16:00:00.000Z',
      registration_closes_at: null,
      saudi_partner_names: ['Al Safwa'],
      privacy_url: 'https://example.org/privacy',
      passport_copy_requirement: 'optional',
      photo_requirement: 'optional',
      max_persons: 10,
    });
  });
});

describe('toSeasonDetail and toSeasonListItem', () => {
  it('shows a stored required as optional in the form', () => {
    const addresses = { rihlaahPath: '/hadj/umrah/hadj-mei-2027', rihlaahUrl: null, ownUrl: null };
    const { values } = toSeasonDetail(ROW, { addresses, waitingForPrices: 0 });

    expect(values.passportCopyRequirement).toBe('optional');
  });

  const addresses = { rihlaahPath: '/hadj/umrah/hadj-mei-2027', rihlaahUrl: null, ownUrl: null };

  it('turns a row into form values with empty strings for what is not set', () => {
    const detail = toSeasonDetail(ROW, { addresses, waitingForPrices: 0 });

    expect(detail.values).toEqual({
      ...FORM,
      passportCopyRequirement: 'optional',
      features: NO_HAJJ_FEATURES,
      content: { guides: [], reviews: [], days: [], questions: [] },
      registrationOpensAt: '2027-04-10T18:00',
      whatsappNumber: '+31612345678',
      saudiPartnerNames: ['Al Safwa'],
      maxPersons: '12',
    });
    expect(detail).toMatchObject({ id: 'season-1', slug: 'hadj-mei-2027', status: 'draft' });
    expect(detail.name).toBe('Hadj mei 2027');
    expect(detail.addresses).toEqual(addresses);
  });

  it('tolerates a contact without keys and a null partner list', () => {
    const detail = toSeasonDetail({ ...ROW, contact: null }, { addresses, waitingForPrices: 0 });

    expect(detail.values.whatsappNumber).toBe('');
    expect(detail.values.communityUrl).toBe('');
  });

  it('builds the list item with name, window, registration count and public addresses', () => {
    expect(toSeasonListItem(ROW, addresses)).toEqual({
      id: 'season-1',
      slug: 'hadj-mei-2027',
      name: 'Hadj mei 2027',
      hijriYear: 1448,
      status: 'draft',
      startDate: '2027-05-01',
      endDate: '2027-05-25',
      registrationOpensAt: '2027-04-10T18:00',
      registrationClosesAt: null,
      registrationCount: 4,
      addresses,
    });
  });
});
