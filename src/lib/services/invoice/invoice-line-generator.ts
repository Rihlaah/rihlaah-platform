import {
  type BookingLine,
  type BookingLinePilgrim,
  type BookingLineRoomSelectionItem,
  buildBookingLines,
} from '@/lib/services/booking/booking-line-builder';

import type { InvoiceLine } from '@/emails/InvoiceEmail';
import type { PersonTypeConfig } from '@/lib/types/person-type';

interface ExtraSelectionItem {
  name?: string;
  extra_name?: string;
  quantity?: number;
  unit_price?: number;
  price_per_person?: number;
  total_price?: number;
}

function describeBookingLine(line: BookingLine): string {
  return line.roomType ? `${line.label} - ${line.roomType}` : line.label;
}

function toInvoiceLine(line: BookingLine): InvoiceLine {
  return {
    description: describeBookingLine(line),
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    total: line.lineTotal,
  };
}

function buildExtrasLines(extras: ExtraSelectionItem[]): InvoiceLine[] {
  return extras.map((extra) => {
    const name = extra.name || extra.extra_name || 'Extra';
    const quantity = extra.quantity || 1;
    const unitPrice = extra.unit_price || extra.price_per_person || 0;
    const total = extra.total_price || quantity * unitPrice;
    return { description: name, quantity, unitPrice, total };
  });
}

interface GenerateInvoiceLinesInput {
  pilgrims: BookingLinePilgrim[];
  roomSelection: BookingLineRoomSelectionItem[];
  extrasSelection: ExtraSelectionItem[];
  personTypes: PersonTypeConfig[];
}

export function generateInvoiceLines({
  pilgrims,
  roomSelection,
  extrasSelection,
  personTypes,
}: GenerateInvoiceLinesInput): InvoiceLine[] {
  if (pilgrims.length === 0) {
    return [];
  }

  const lines = buildBookingLines({ pilgrims, roomSelection, personTypes }).map(toInvoiceLine);
  lines.push(...buildExtrasLines(extrasSelection));
  return lines;
}
