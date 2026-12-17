import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { jsPDF } from 'jspdf';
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
  branding: { color: '#A81918', logo: null },
};

// 1x1 red PNG: enough to prove the logo is placed instead of the company name.
const ONE_PIXEL_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
    'base64',
  ),
);

function pdfText(buffer: Buffer): string {
  return buffer.toString('latin1');
}

// jsPDF defines its drawing methods per instance, so the spies go on the doc.
async function layoutWithSpies(model: InvoicePdfModel) {
  const { layoutInvoicePdf } = await import('@/lib/services/invoice/invoice-pdf-renderer');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const text = vi.spyOn(doc, 'text');
  const curveTo = vi.spyOn(doc, 'curveTo');
  layoutInvoicePdf(doc, model);
  const written = text.mock.calls.flatMap(([value]) => (Array.isArray(value) ? value : [value]));
  return { written, curveCount: curveTo.mock.calls.length };
}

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

  it('#650: uses the labels and footer of the invoice page in the app', async () => {
    const { written } = await layoutWithSpies(invoiceModel);

    for (const label of ['FACTUUR', 'Aan', 'Product', 'Totaalprijs', 'KvK nr: 12345678']) {
      expect(written).toContain(label);
    }
    expect(written).toContain('Reis Umrah December');
    expect(written.join(' ')).toContain('Btw-regeling reisbureaus');
  });

  it('#650 round 3: writes amounts like the app, with a space after the euro sign', async () => {
    const { written } = await layoutWithSpies(invoiceModel);

    expect(written).toContain('€ 1.500,00');
    expect(written).toContain('€ -100,00');
    expect(written).toContain('€ 4.415,00');
  });

  it('#650 round 3: embeds the font of the app page (Arial metrics)', async () => {
    loadInvoicePdfModelMock.mockResolvedValue(invoiceModel);
    const { renderInvoicePdf } = await import('@/lib/services/invoice/render-invoice-pdf');

    const text = pdfText((await renderInvoicePdf('invoice-1')).buffer);

    expect(text).toContain('LiberationSans');
    expect(text).not.toContain('/BaseFont /Helvetica');
  });

  it("#650 round 3: draws the du'a with its harakat as vector outlines", async () => {
    const { curveCount } = await layoutWithSpies(invoiceModel);

    expect(curveCount).toBeGreaterThan(100);
  });

  it('#650: shows the logo instead of the company name when there is one', async () => {
    const withLogo = {
      ...invoiceModel,
      branding: { color: '#A81918', logo: { data: ONE_PIXEL_PNG, format: 'PNG' as const } },
    };
    loadInvoicePdfModelMock.mockResolvedValue(withLogo);
    const { renderInvoicePdf } = await import('@/lib/services/invoice/render-invoice-pdf');

    const text = pdfText((await renderInvoicePdf('invoice-1')).buffer);
    const { written } = await layoutWithSpies(withLogo);

    expect(text).toContain('/Subtype /Image');
    expect(written).not.toContain('Celebrity Hajj');
  });

  it("#650: a credit note has no du'a, like in the app", async () => {
    const { written, curveCount } = await layoutWithSpies(creditNoteModel);

    expect(written).toContain('CREDITNOTA');
    expect(curveCount).toBe(0);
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
