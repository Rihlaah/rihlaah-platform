import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { InvoicePdfModel } from '@/lib/services/invoice/invoice-pdf-model';

const loadInvoicePdfModelMock = vi.fn();

vi.mock('@/lib/services/invoice/invoice-pdf-model', () => ({
  loadInvoicePdfModel: loadInvoicePdfModelMock,
}));

const SAMPLE_DIRECTORY = path.join(tmpdir(), 'rihlaah-invoice-pdf-samples');
const MINIMUM_PDF_BYTES = 1024;
const PDF_HEADER_LENGTH = 5;

const organization = {
  name: 'Celebrity Hajj',
  addressLines: ['Kerkstraat 10', '1011 AA Amsterdam'],
  email: 'info@example.com',
  phone: '020 1234567',
  cocNumber: '12345678',
  vatNumber: 'NL001234567B01',
  iban: 'NL00BANK0123456789',
};

const customer = {
  name: 'Yassin Bakkali',
  addressLines: ['Kerkstraat 1', '1011 AA Amsterdam'],
  email: 'rihlaah+wa01@gmail.com',
};

const invoiceModel: InvoicePdfModel = {
  isCreditNote: false,
  invoiceNumber: 'INV-2026-0042',
  invoiceDate: '30-11-2026',
  bookingNumber: 'BK-2026-0007',
  tripName: 'Umrah December',
  organization,
  customer,
  lines: [
    { description: 'Volwassene - 2-persoonskamer', quantity: 2, unitPrice: 1500, total: 3000 },
    { description: 'Volwassene - 4-persoonskamer', quantity: 1, unitPrice: 1200, total: 1200 },
    { description: 'Extra bagage (15 kg)', quantity: 3, unitPrice: 75, total: 225 },
    { description: 'Korting: VROEG100', quantity: 1, unitPrice: -100, total: -100 },
    { description: 'Wijzigingskosten', quantity: 1, unitPrice: 90, total: 90 },
  ],
  total: 4415,
};

const creditNoteModel: InvoicePdfModel = {
  ...invoiceModel,
  isCreditNote: true,
  invoiceNumber: 'CN-2026-0007',
  lines: [
    {
      description: 'Creditering factuur INV-2026-0041',
      quantity: 1,
      unitPrice: -3150,
      total: -3150,
    },
  ],
  total: -3150,
};

function startsWithPdfHeader(buffer: Buffer): boolean {
  return buffer.subarray(0, PDF_HEADER_LENGTH).toString('latin1') === '%PDF-';
}

describe('renderInvoicePdf', () => {
  it('renders an invoice as a PDF named factuur-<number>.pdf', async () => {
    loadInvoicePdfModelMock.mockResolvedValue(invoiceModel);
    const { renderInvoicePdf } = await import('@/lib/services/invoice/render-invoice-pdf');

    const { buffer, filename } = await renderInvoicePdf('invoice-1');

    expect(filename).toBe('factuur-INV-2026-0042.pdf');
    expect(startsWithPdfHeader(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(MINIMUM_PDF_BYTES);
    mkdirSync(SAMPLE_DIRECTORY, { recursive: true });
    writeFileSync(path.join(SAMPLE_DIRECTORY, filename), buffer);
  });

  it('renders a credit note as a PDF named creditnota-<number>.pdf', async () => {
    loadInvoicePdfModelMock.mockResolvedValue(creditNoteModel);
    const { renderInvoicePdf } = await import('@/lib/services/invoice/render-invoice-pdf');

    const { buffer, filename } = await renderInvoicePdf('credit-1');

    expect(filename).toBe('creditnota-CN-2026-0007.pdf');
    expect(startsWithPdfHeader(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(MINIMUM_PDF_BYTES);
    mkdirSync(SAMPLE_DIRECTORY, { recursive: true });
    writeFileSync(path.join(SAMPLE_DIRECTORY, filename), buffer);
  });

  it('keeps a long invoice on several pages without failing', async () => {
    const manyLines = Array.from({ length: 80 }, (_, index) => ({
      description: `Regel ${index + 1} met een tamelijk lange omschrijving die moet worden afgebroken`,
      quantity: 1,
      unitPrice: 10,
      total: 10,
    }));
    loadInvoicePdfModelMock.mockResolvedValue({ ...invoiceModel, lines: manyLines, total: 800 });
    const { renderInvoicePdf } = await import('@/lib/services/invoice/render-invoice-pdf');

    const { buffer } = await renderInvoicePdf('invoice-2');

    expect(startsWithPdfHeader(buffer)).toBe(true);
  });
});
