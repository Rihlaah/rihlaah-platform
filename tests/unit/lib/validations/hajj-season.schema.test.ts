import { describe, expect, it } from 'vitest';

import { hajjSeasonInputSchema } from '@/lib/validations/hajj-season.schema';

// Card #683: the season form of the organisation. One schema for the form and the API routes.

const VALID = {
  label: 'Hadj 2027',
  hijriYear: 1448,
  expectedStartDate: '2027-05-01',
  expectedEndDate: '2027-05-25',
  registrationOpensAt: '',
  registrationClosesAt: '',
  whatsappNumber: '',
  communityUrl: '',
  saudiPartnerNames: [],
  privacyUrl: '',
  passportCopyRequirement: 'required',
  photoRequirement: 'required',
  maxPersons: 10,
};

function issuesOf(overrides: Record<string, unknown>): Record<string, string[]> {
  const result = hajjSeasonInputSchema.safeParse({ ...VALID, ...overrides });
  return result.success ? {} : result.error.flatten().fieldErrors;
}

describe('hajjSeasonInputSchema', () => {
  it('accepts a minimal season and normalises the empty optional values', () => {
    const result = hajjSeasonInputSchema.safeParse(VALID);

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      registrationOpensAt: null,
      registrationClosesAt: null,
      whatsappNumber: null,
      communityUrl: null,
      privacyUrl: null,
    });
  });

  // Card #861: an older client may still send `required`.
  it('stores a required photo or passport copy as optional', () => {
    const result = hajjSeasonInputSchema.safeParse(VALID);

    expect(result.data).toMatchObject({
      photoRequirement: 'optional',
      passportCopyRequirement: 'optional',
    });
  });

  it('requires a name that is not blank', () => {
    expect(issuesOf({ label: '   ' }).label).toEqual(['Vul de naam van het seizoen in.']);
  });

  it('keeps the Hijri year between 1440 and 1600, as a whole number', () => {
    const message = 'Vul een Hijri-jaar tussen 1440 en 1600 in.';

    expect(issuesOf({ hijriYear: 1439 }).hijriYear).toEqual([message]);
    expect(issuesOf({ hijriYear: 1601 }).hijriYear).toEqual([message]);
    expect(issuesOf({ hijriYear: 1448.5 }).hijriYear).toEqual([message]);
    expect(issuesOf({ hijriYear: '' }).hijriYear).toEqual([message]);
    expect(issuesOf({ hijriYear: '1450' })).toEqual({});
  });

  it('requires real dates and an end date that is not before the start', () => {
    expect(issuesOf({ expectedStartDate: '' }).expectedStartDate).toEqual([
      'Vul de verwachte begindatum in.',
    ]);
    expect(issuesOf({ expectedStartDate: '2027-02-31' }).expectedStartDate).toEqual([
      'Vul de verwachte begindatum in.',
    ]);
    expect(issuesOf({ expectedEndDate: '2027-04-30' }).expectedEndDate).toEqual([
      'De einddatum kan niet voor de begindatum liggen.',
    ]);
    expect(issuesOf({ expectedEndDate: '2027-05-01' })).toEqual({});
  });

  it('lets the registration window be open ended and checks close after open', () => {
    expect(issuesOf({ registrationOpensAt: '2027-01-10T09:00' })).toEqual({});
    expect(issuesOf({ registrationClosesAt: '2027-04-10T18:00' })).toEqual({});
    expect(
      issuesOf({
        registrationOpensAt: '2027-04-10T18:00',
        registrationClosesAt: '2027-04-10T18:00',
      }).registrationClosesAt,
    ).toEqual(['De aanmelding moet sluiten na het moment van openen.']);
    expect(issuesOf({ registrationOpensAt: '10-01-2027' }).registrationOpensAt).toEqual([
      'Vul een geldige datum en tijd in.',
    ]);
  });

  it('accepts a WhatsApp number as typed and stores it without separators', () => {
    const result = hajjSeasonInputSchema.safeParse({ ...VALID, whatsappNumber: '+31 6 1234-5678' });

    expect(result.data?.whatsappNumber).toBe('+31612345678');
    expect(issuesOf({ whatsappNumber: 'bel mij' }).whatsappNumber).toEqual([
      'Vul een telefoonnummer in, bijvoorbeeld +31612345678.',
    ]);
  });

  it('only accepts https links for the community and the privacy page', () => {
    const message = 'Vul een link in die begint met https://.';

    expect(issuesOf({ communityUrl: 'http://chat.example.com/x' }).communityUrl).toEqual([message]);
    expect(issuesOf({ privacyUrl: 'privacy.example.com' }).privacyUrl).toEqual([message]);
    expect(issuesOf({ privacyUrl: 'javascript:alert(1)' }).privacyUrl).toEqual([message]);
    expect(issuesOf({ communityUrl: 'https://chat.whatsapp.com/abc' })).toEqual({});
  });

  it('trims the partner names and drops the empty ones', () => {
    const result = hajjSeasonInputSchema.safeParse({
      ...VALID,
      saudiPartnerNames: [' Al Safwa ', '', '  '],
    });

    expect(result.data?.saudiPartnerNames).toEqual(['Al Safwa']);
  });

  it('knows three requirements per document and keeps the number of persons from 1 to 50', () => {
    expect(issuesOf({ photoRequirement: 'maybe' }).photoRequirement).toBeDefined();
    expect(issuesOf({ passportCopyRequirement: 'hidden', photoRequirement: 'optional' })).toEqual(
      {},
    );
    const message = 'Vul een aantal personen tussen 1 en 50 in.';
    expect(issuesOf({ maxPersons: 0 }).maxPersons).toEqual([message]);
    expect(issuesOf({ maxPersons: 51 }).maxPersons).toEqual([message]);
    expect(issuesOf({ maxPersons: 50 })).toEqual({});
  });

  it('rejects keys it does not know, such as the organisation, the slug or the status', () => {
    for (const key of ['organization_id', 'slug', 'status', 'min_age', 'content']) {
      expect(hajjSeasonInputSchema.safeParse({ ...VALID, [key]: 'x' }).success).toBe(false);
    }
  });

  it('keeps the packages switch, off when an older client does not send it', () => {
    const older = { dates: true, other: false, updates: false, device: false, team: false };
    const without = hajjSeasonInputSchema.safeParse({
      ...VALID,
      features: { ...older, questions: [] },
    });
    const withSwitch = hajjSeasonInputSchema.safeParse({
      ...VALID,
      features: { ...older, packages: true, questions: [] },
    });

    expect(without.data?.features.packages).toBe(false);
    expect(withSwitch.data?.features.packages).toBe(true);
  });
});
