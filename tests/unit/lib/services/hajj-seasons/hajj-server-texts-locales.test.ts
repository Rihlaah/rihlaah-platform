import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { addDocumentResponse } from '@/lib/services/hajj-document-add/add-document-responses';
import { buildHajjRegistrationsCsv } from '@/lib/services/hajj-export/hajj-registrations-csv';
import { HajjSeasonConflictError } from '@/lib/services/hajj-seasons/hajj-season-errors';
import { hajjSeasonErrorResponse } from '@/lib/services/hajj-seasons/hajj-season-http';
import { createHajjSeasonInputSchema } from '@/lib/validations/hajj-season.schema';

import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

// Card #703: the server side of the organiser's Hajj screens answers in the language of the request.

const HTTP_UNPROCESSABLE = 422;

const ROW = {
  registration_number: 'HAJ-2027-05-0001',
  created_at: '2026-12-01T10:30:00Z',
  contact_first_name: 'Contact',
  contact_last_name: 'Persoon',
  contact_email: 'aisha@example.com',
  contact_phone: '0612345678',
  companion_count: 2,
  main_first_name: 'Aisha',
  main_last_name: 'Jansen',
  main_gender: 'female',
  main_passport_number: 'NX1234567',
  has_passport_copy: false,
  has_photo: true,
  status: 'new',
  package_name: null,
} as unknown as HajjListRpcRow;

describe('season validation messages', () => {
  it.each([
    ['nl', 'Vul de naam van het seizoen in.'],
    ['en', 'Enter the name of the season.'],
    ['ar', 'أدخل اسم الموسم.'],
  ] as const)('speaks %s', async (locale, message) => {
    const schema = createHajjSeasonInputSchema(
      await translatorFor(locale, 'hajj.seasonForm.validation'),
    );

    const result = schema.safeParse({});

    expect(result.success ? [] : result.error.flatten().fieldErrors.label).toEqual([message]);
  });

  it('writes the Hijri limits as plain numbers', async () => {
    const schema = createHajjSeasonInputSchema(
      await translatorFor('ar', 'hajj.seasonForm.validation'),
    );

    const result = schema.safeParse({ hijriYear: 1, label: 'x' });

    expect(result.success ? [] : result.error.flatten().fieldErrors.hijriYear).toEqual([
      'أدخل سنة هجرية بين 1440 و1600.',
    ]);
  });
});

describe('season error answers', () => {
  it('translates a conflict on the Hijri year and marks its field', async () => {
    const response = await hajjSeasonErrorResponse(
      new HajjSeasonConflictError('hijriYear', 'Dutch text'),
      await translatorFor('en', 'hajj'),
    );

    expect(await response.json()).toEqual({
      error: 'This organisation already has a season for this Hijri year.',
      fields: { hijriYear: ['This organisation already has a season for this Hijri year.'] },
    });
  });
});

describe('registrations export', () => {
  it('keeps Dutch headings and labels without a translator', () => {
    const [headerLine, dataLine] = buildHajjRegistrationsCsv([ROW]).slice(1).split('\r\n');

    expect(headerLine.startsWith('"Aanmeldnummer";"Voornaam"')).toBe(true);
    expect(dataLine).toContain('"Vrouw"');
  });

  it('writes the headings and the labels in the language of the organiser, the data as it is', async () => {
    const translate = await translatorFor('en', 'hajj.csv');

    const [headerLine, dataLine] = buildHajjRegistrationsCsv([ROW], translate)
      .slice(1)
      .split('\r\n');

    expect(headerLine.startsWith('"Registration number";"First name"')).toBe(true);
    expect(dataLine).toContain('"HAJ-2027-05-0001";"Aisha";"Jansen";"Female"');
    expect(dataLine).toContain('"yes";"no";"01-12-2026 11:30"');
  });
});

describe('add document answers', () => {
  it('answers a refusal in the given language', async () => {
    const response = addDocumentResponse(
      { kind: 'invalid_request' },
      await translatorFor('en', 'hajj.api.document'),
    );

    expect(response.status).toBe(HTTP_UNPROCESSABLE);
    expect(await response.json()).toEqual({
      code: 'INVALID_REQUEST',
      error: 'Choose a passport photo or passport copy to add.',
    });
  });
});
