import { describe, expect, it } from 'vitest';

import {
  buildInvoiceLinesFromSnapshot,
  type InvoiceSnapshot,
} from '@/lib/services/invoice/invoice-snapshot-lines';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

const INVOICE_TOTAL = 6000;

function adultIn(roomType: string) {
  return { person_type_label: 'Volwassenen', preferred_roomtype: roomType };
}

// Card #650 round 3: booking umrah-travel-2026675 — two adults booked at 1500,
// two added through "Boeking wijzigen" after the price went to 1600.
const amendedSnapshot: InvoiceSnapshot = {
  version: 1,
  booking_number: 'umrah-travel-2026675',
  trip_name: 'Umrah voorjaar',
  main_booker: null,
  room_selection: [
    { room_type_label: '2-persoons', unit_price_per_person: 1500, quantity: 2 },
    { room_type_label: '2-persoons', unit_price_per_person: 1600, quantity: 2 },
  ],
  extras_selection: [],
  person_types_snapshot: null,
  pilgrims: [
    adultIn('2-persoons'),
    adultIn('2-persoons'),
    adultIn('2-persoons'),
    adultIn('2-persoons'),
  ],
  discount: { code: 'PP50', amount: 200 },
  extra_lines: [],
  amounts: { total_amount: INVOICE_TOTAL },
};

describe('buildInvoiceLinesFromSnapshot: room type at two prices', () => {
  it('shows 2 x 1500 and 2 x 1600 and adds up to the invoice total', () => {
    const lines = buildInvoiceLinesFromSnapshot({
      snapshot: amendedSnapshot,
      personTypes: DEFAULT_PERSON_TYPES,
      invoiceTotal: INVOICE_TOTAL,
    });

    expect(lines).toEqual([
      { description: 'Volwassene - 2-persoons', quantity: 2, unitPrice: 1500, total: 3000 },
      { description: 'Volwassene - 2-persoons', quantity: 2, unitPrice: 1600, total: 3200 },
      { description: 'Korting: PP50', quantity: 1, unitPrice: -200, total: -200 },
    ]);
    expect(lines.reduce((sum, line) => sum + line.total, 0)).toBe(INVOICE_TOTAL);
  });
});
