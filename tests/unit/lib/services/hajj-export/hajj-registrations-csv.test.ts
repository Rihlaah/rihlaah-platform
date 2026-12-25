import { describe, expect, it } from 'vitest';

import { buildHajjRegistrationsCsv } from '@/lib/services/hajj-export/hajj-registrations-csv';

import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

// Card #683: the CSV export of the Hajj registrations. Dutch Excel: UTF-8 with BOM, `;`, CRLF, every
// field quoted; a value that Excel would read as a formula is neutralised.

const HEADER_PLUS_TWO_ROWS_PLUS_TRAILING = 4;
const BOM = '﻿';
const HEADER_LINE =
  '"Aanmeldnummer";"Voornaam";"Achternaam";"Geslacht";"E-mail";"Telefoon";"Paspoortnummer";' +
  '"Aantal medereizigers";"Pasfoto";"Paspoortkopie";"Aangemeld op";"Status";"Pakket"';

function row(overrides: Partial<HajjListRpcRow> = {}): HajjListRpcRow {
  return {
    registration_id: 'id-1',
    registration_number: 'HAJ-2027-05-0001',
    status: 'new',
    created_at: '2026-12-01T10:30:00Z',
    contact_first_name: 'Contact',
    contact_last_name: 'Persoon',
    contact_email: 'aisha@example.com',
    contact_phone: '0612345678',
    companion_count: 2,
    main_person_id: 'p-1',
    main_first_name: 'Aisha',
    main_last_name: 'Jansen',
    main_gender: 'female',
    main_passport_number: 'NX1234567',
    has_passport_copy: false,
    has_photo: true,
    total_count: 1,
    status_reason: null,
    package_name: null,
    package_check_requested_at: null,
    package_reminder_count: 0,
    package_reported_at: null,
    reported_person_count: null,
    details_requested_at: null,
    details_reminder_count: 0,
    details_submitted_at: null,
    details_state: null,
    person_count_mismatch: null,
    changed_by_customer: false,
    missing: [],
    ...overrides,
  };
}

function lines(csv: string): string[] {
  return csv.slice(BOM.length).split('\r\n');
}

describe('buildHajjRegistrationsCsv', () => {
  it('starts with a BOM and the Dutch headers in order, separated by semicolons', () => {
    const csv = buildHajjRegistrationsCsv([]);

    expect(csv.startsWith(BOM)).toBe(true);
    expect(lines(csv)[0]).toBe(HEADER_LINE);
  });

  it('writes one row per registration with CRLF line ends and a closing CRLF', () => {
    const csv = buildHajjRegistrationsCsv([
      row(),
      row({ registration_number: 'HAJ-2027-05-0002' }),
    ]);

    expect(csv.endsWith('\r\n')).toBe(true);
    expect(lines(csv)).toHaveLength(HEADER_PLUS_TWO_ROWS_PLUS_TRAILING);
    expect(lines(csv)[1]).toBe(
      '"HAJ-2027-05-0001";"Aisha";"Jansen";"Vrouw";"aisha@example.com";"0612345678";"NX1234567";' +
        '"2";"ja";"nee";"01-12-2026 11:30";"Nieuw";""',
    );
  });

  it('shows Man for male and ja / nee for the documents', () => {
    const [, data] = lines(
      buildHajjRegistrationsCsv([
        row({ main_gender: 'male', has_photo: false, has_passport_copy: true }),
      ]),
    );

    expect(data).toContain('"Man"');
    expect(data).toContain('"nee";"ja"');
  });

  it('falls back to the contact name when there is no main booker', () => {
    const [, data] = lines(
      buildHajjRegistrationsCsv([
        row({
          main_person_id: null,
          main_first_name: null,
          main_last_name: null,
          main_gender: null,
          main_passport_number: null,
        }),
      ]),
    );

    expect(data).toContain('"Contact";"Persoon";"";');
  });

  it('leaves empty optional values empty', () => {
    const [, data] = lines(
      buildHajjRegistrationsCsv([row({ main_gender: null, main_passport_number: null })]),
    );

    expect(data).toContain('"Jansen";"";"aisha@example.com"');
    expect(data).toContain('"0612345678";"";"2"');
  });

  it('doubles quotes inside a value', () => {
    const [, data] = lines(buildHajjRegistrationsCsv([row({ main_last_name: 'Van "Dijk"' })]));

    expect(data).toContain('"Van ""Dijk"""');
  });

  it.each(['=', '+', '-', '@', '\t', '\r'])(
    'puts a leading apostrophe before a value that starts with %j',
    (trigger) => {
      const [, data] = lines(
        buildHajjRegistrationsCsv([row({ main_first_name: `${trigger}SUM(A1)` })]),
      );

      expect(data.split(';')[1]).toBe(`"'${trigger === '\r' ? ' ' : trigger}SUM(A1)"`);
    },
  );

  it.each([
    ['new', 'Nieuw'],
    ['package_bought', 'Pakket gekocht'],
    ['no_package', 'Geen pakket'],
    ['converted', 'Ingedeeld'],
    ['cancelled', 'Geannuleerd'],
  ])('writes the status %s as %s with the package name', (status, label) => {
    const [, data] = lines(buildHajjRegistrationsCsv([row({ status, package_name: 'Comfort' })]));

    expect(data.endsWith(`;"${label}";"Comfort"`)).toBe(true);
  });

  it('neutralises a package name that looks like a formula', () => {
    const [, data] = lines(buildHajjRegistrationsCsv([row({ package_name: '=1+1' })]));

    expect(data.endsWith(`"'=1+1"`)).toBe(true);
  });

  it('neutralises a phone number that starts with +', () => {
    const [, data] = lines(buildHajjRegistrationsCsv([row({ contact_phone: '+31612345678' })]));

    expect(data).toContain(`"'+31612345678"`);
  });

  it('replaces line breaks inside a value by a space', () => {
    const [, data] = lines(
      buildHajjRegistrationsCsv([row({ main_last_name: 'Van\r\nDijk\nX\rY' })]),
    );

    expect(data).toContain('"Van Dijk X Y"');
  });

  it('shows the time of Amsterdam in winter and in summer', () => {
    const [, winter, summer] = lines(
      buildHajjRegistrationsCsv([
        row({ created_at: '2026-01-15T23:30:00Z' }),
        row({ created_at: '2026-07-15T23:30:00Z' }),
      ]),
    );

    expect(winter).toContain('"16-01-2026 00:30"');
    expect(summer).toContain('"16-07-2026 01:30"');
  });

  it('switches correctly across the daylight-saving change', () => {
    const [, before, after] = lines(
      buildHajjRegistrationsCsv([
        row({ created_at: '2027-03-28T00:59:00Z' }),
        row({ created_at: '2027-03-28T01:00:00Z' }),
      ]),
    );

    expect(before).toContain('"28-03-2027 01:59"');
    expect(after).toContain('"28-03-2027 03:00"');
  });
});
