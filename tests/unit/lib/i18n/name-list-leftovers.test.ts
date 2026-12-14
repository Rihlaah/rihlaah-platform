import { describe, expect, it } from 'vitest';

import { fullName } from '@/lib/booking-amendment/amendment-wizard-persons';
import { buildExtrasSummaryRows } from '@/lib/booking-extras/extras-summary-rows';
import { formatGroupGuideNames } from '@/lib/helpers/group-guides';
import { joinNames } from '@/lib/i18n/format';

import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

// Card #703: lists of names and the label of a nameless person follow the
// language of the screen; Dutch keeps its old text byte for byte.

const extra: BookingExtrasAssignmentRow = {
  extra_code: 'lunch',
  extra_name: 'Lunch',
  booked_quantity: 3,
  assigned_quantity: 3,
  show_in_guide_pilgrim_list: false,
  assignments: [
    { booking_pilgrim_id: 'a', quantity: 1 },
    { booking_pilgrim_id: 'b', quantity: 2 },
    { booking_pilgrim_id: 'gone', quantity: 0 },
  ],
};

describe('joinNames', () => {
  it('keeps the comma of Dutch and English and uses the Arabic comma in Arabic', () => {
    expect(joinNames(['Ali', 'Bilal'], 'nl')).toBe('Ali, Bilal');
    expect(joinNames(['Ali', 'Bilal'], 'en')).toBe('Ali, Bilal');
    expect(joinNames(['علي', 'بلال'], 'ar')).toBe('علي، بلال');
  });
});

describe('fullName', () => {
  it('keeps "Onbekend" for a person without names in Dutch', () => {
    expect(fullName(null, '')).toBe('Onbekend');
  });

  it('shows the label the screen gives', () => {
    expect(fullName(null, null, 'Unknown')).toBe('Unknown');
    expect(fullName('Ali', 'Bakker', 'Unknown')).toBe('Ali Bakker');
  });
});

describe('buildExtrasSummaryRows', () => {
  const pilgrims = [
    { id: 'a', name: 'Zainab' },
    { id: 'b', name: 'Bilal' },
  ];

  it('lists the pilgrims the Dutch way without a language', () => {
    expect(buildExtrasSummaryRows([extra], pilgrims)[0].pilgrimName).toBe('Bilal (×2), Zainab');
  });

  it('lists them with the Arabic comma in Arabic', () => {
    const rows = buildExtrasSummaryRows([extra], pilgrims, {
      unknownPilgrim: 'غير معروف',
      locale: 'ar',
    });

    expect(rows[0].pilgrimName).toBe('Bilal (×2)، Zainab');
  });

  it('labels a pilgrim without a name in the language of the screen', () => {
    const rows = buildExtrasSummaryRows([extra], [], { unknownPilgrim: 'Unknown', locale: 'en' });

    expect(rows[0].pilgrimName).toBe('Unknown, Unknown (×2)');
    expect(buildExtrasSummaryRows([extra], [])[0].pilgrimName).toBe('Onbekend, Onbekend (×2)');
  });
});

describe('formatGroupGuideNames', () => {
  const guides = [
    { id: '1', first_name: 'Ali', last_name: 'Bakker' },
    { id: '2', first_name: 'Bilal', last_name: 'Demir' },
  ];

  it('stays Dutch by default and follows the locale when given', () => {
    expect(formatGroupGuideNames(guides)).toBe('Ali Bakker, Bilal Demir');
    expect(formatGroupGuideNames(guides, 'x', 'ar')).toBe('Ali Bakker، Bilal Demir');
  });
});
