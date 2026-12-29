import { generateInvoiceLines } from './invoice-line-generator';

import type { InvoiceLine } from '@/emails/InvoiceEmail';
import type { PersonTypeConfig } from '@/lib/types/person-type';

/**
 * Frozen invoice content (backend card #633, snapshot version 1). Written once
 * when the invoice is issued; the invoice mail, the organizer invoice page and
 * the PDFs render from it so an invoice never changes after the fact.
 */
export interface InvoiceSnapshotRoomLine {
  room_type_label: string;
  room_type?: string | null;
  unit_price_per_person: number;
  /** Room places on this line; an amended booking has a line per room type and price. */
  quantity?: number | null;
}

export interface InvoiceSnapshotPilgrim {
  booking_pilgrim_id?: string;
  person_type_label: string | null;
  preferred_roomtype: string | null;
}

export interface InvoiceSnapshotMainBooker {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
}

export interface InvoiceSnapshot {
  version: number;
  booking_number: string;
  trip_name: string | null;
  main_booker: InvoiceSnapshotMainBooker | null;
  room_selection: InvoiceSnapshotRoomLine[] | null;
  extras_selection: Array<Record<string, unknown>> | null;
  person_types_snapshot: unknown | null;
  pilgrims: InvoiceSnapshotPilgrim[] | null;
  discount: { code: string | null; amount: number } | null;
  extra_lines: Array<{ description: string; amount: number }> | null;
  amounts: { total_amount: number } | null;
}

export interface SnapshotLinesInput {
  snapshot: InvoiceSnapshot;
  personTypes: PersonTypeConfig[];
  invoiceTotal: number;
}

export function isInvoiceSnapshot(value: unknown): value is InvoiceSnapshot {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function buildDiscountLines(discount: InvoiceSnapshot['discount']): InvoiceLine[] {
  const amount = Number(discount?.amount ?? 0);
  if (amount <= 0) {
    return [];
  }
  const description = discount?.code ? `Korting: ${discount.code}` : 'Korting';
  return [{ description, quantity: 1, unitPrice: -amount, total: -amount }];
}

function buildExtraFeeLines(extraLines: InvoiceSnapshot['extra_lines']): InvoiceLine[] {
  return (extraLines ?? []).map((line) => ({
    description: line.description,
    quantity: 1,
    unitPrice: Number(line.amount),
    total: Number(line.amount),
  }));
}

function buildFallbackLine({ snapshot, invoiceTotal }: SnapshotLinesInput): InvoiceLine[] {
  const amount = Math.abs(invoiceTotal);
  return [
    { description: snapshot.trip_name || 'Reis', quantity: 1, unitPrice: amount, total: amount },
  ];
}

/**
 * Single line builder for every non-credit-note invoice that has a snapshot
 * (mail body, organizer page, browser PDF, and the future server-side PDF).
 * Pure, no I/O. Order: person/room lines, extras (one line per snapshot entry,
 * so the same extra with two prices stays two lines), discount, extra fees.
 */
export function buildInvoiceLinesFromSnapshot(input: SnapshotLinesInput): InvoiceLine[] {
  const { snapshot, personTypes } = input;
  const lines = [
    ...generateInvoiceLines({
      pilgrims: snapshot.pilgrims ?? [],
      roomSelection: snapshot.room_selection ?? [],
      extrasSelection: snapshot.extras_selection ?? [],
      personTypes,
    }),
    ...buildDiscountLines(snapshot.discount),
    ...buildExtraFeeLines(snapshot.extra_lines),
  ];
  return lines.length > 0 ? lines : buildFallbackLine(input);
}

export function describeCreditedInvoice(
  creditedInvoiceNumber: string | null,
  bookingNumber: string,
): string {
  return `Creditering factuur ${creditedInvoiceNumber ?? bookingNumber}`;
}
