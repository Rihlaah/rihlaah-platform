import { describe, expect, it } from 'vitest';

import { buildHajjRegistrationsCsv } from '@/lib/services/hajj-export/hajj-registrations-csv';

import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

const ROW = {
  registration_id: 'r1',
  registration_number: 'H-1',
  created_at: '2027-01-02T10:00:00Z',
  contact_first_name: 'A',
  contact_last_name: 'B',
  contact_email: 'a@example.com',
  contact_phone: '0612345678',
  companion_count: 0,
  main_first_name: null,
  main_last_name: null,
  main_gender: null,
  main_passport_number: null,
  has_photo: false,
  has_passport_copy: false,
  status: 'new',
  package_name: null,
} as unknown as HajjListRpcRow;

const HEADER_COUNT = 13;

describe('export of the organiser questions', () => {
  it('adds one column per question with the answers', () => {
    const csv = buildHajjRegistrationsCsv([ROW], undefined, {
      questions: [
        { id: 'reason', label: 'Why?', kind: 'text', required: false },
        { id: 'chair', label: 'Chair?', kind: 'yes_no', required: false },
      ],
      extrasById: new Map([['r1', { custom: { reason: 'Mijn vader', chair: true } }]]),
    });
    const [header, line] = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(header.endsWith('"Why?";"Chair?"')).toBe(true);
    expect(line.endsWith('"Mijn vader";"ja"')).toBe(true);
  });

  it('is the same file as before without questions', () => {
    const csv = buildHajjRegistrationsCsv([ROW]);
    expect(csv.split('\r\n')[0].split(';')).toHaveLength(HEADER_COUNT);
  });
});
