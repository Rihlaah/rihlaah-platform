import 'server-only';

import { jsPDF } from 'jspdf';

import type { InvoicePdfModel } from './invoice-pdf-model';

// A4 portrait, millimetres.
const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 20;
const RIGHT_EDGE = PAGE_WIDTH - MARGIN;
const FOOTER_OFFSET = 22;
const BODY_MARGIN = 12;
const FOOTER_TOP = PAGE_HEIGHT - FOOTER_OFFSET;
const BODY_LIMIT = FOOTER_TOP - BODY_MARGIN;
const TOTAL_LABEL_X = 98;
const PRICE_RIGHT_X = 160;
const HEADER_BLOCK_HEIGHT = 24;
const CUSTOMER_GAP = 6;
const TOTAL_BLOCK_HEIGHT = 15;
const TABLE_GAP = 10;
const LINE_HEIGHT = 5;
const ROW_GAP = 2;
const COLUMN_QUANTITY = 118;
const COLUMN_PRICE = 150;
const DESCRIPTION_WIDTH = 92;
const TITLE_SIZE = 20;
const HEADING_SIZE = 13;
const BODY_SIZE = 10;
const SMALL_SIZE = 8;
const GREY = 110;
const DARK = 30;
const RULE_GREY = 200;

type Cursor = { y: number };

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);
}

interface TextStyle {
  size: number;
  bold?: boolean;
  shade?: number;
}

function setText(doc: jsPDF, style: TextStyle): void {
  doc.setFont('helvetica', style.bold ? 'bold' : 'normal');
  doc.setFontSize(style.size);
  doc.setTextColor(style.shade ?? DARK);
}

function writeLines(doc: jsPDF, lines: string[], origin: { x: number; y: number }): number {
  let positionY = origin.y;
  for (const line of lines) {
    doc.text(line, origin.x, positionY);
    positionY += LINE_HEIGHT;
  }
  return positionY;
}

function drawHeader(doc: jsPDF, model: InvoicePdfModel): number {
  const { organization } = model;
  setText(doc, { size: HEADING_SIZE, bold: true });
  doc.text(organization.name, MARGIN, MARGIN);
  setText(doc, { size: BODY_SIZE, shade: GREY });
  const contact = [organization.phone, organization.email].filter((item): item is string =>
    Boolean(item),
  );
  const nextY = writeLines(doc, [...organization.addressLines, ...contact], {
    x: MARGIN,
    y: MARGIN + LINE_HEIGHT + 1,
  });
  setText(doc, { size: TITLE_SIZE, bold: true });
  doc.text(model.isCreditNote ? 'Creditnota' : 'Factuur', RIGHT_EDGE, MARGIN, { align: 'right' });
  return nextY;
}

function drawMeta(doc: jsPDF, model: InvoicePdfModel, startY: number): number {
  const rows: Array<[string, string | null]> = [
    [model.isCreditNote ? 'Creditnotanummer' : 'Factuurnummer', model.invoiceNumber],
    ['Datum', model.invoiceDate],
    ['Boekingsnummer', model.bookingNumber],
    ['Reis', model.tripName],
  ];
  let positionY = startY;
  for (const [label, value] of rows) {
    if (!value) {
      continue;
    }
    setText(doc, { size: BODY_SIZE, shade: GREY });
    doc.text(label, COLUMN_QUANTITY, positionY);
    setText(doc, { size: BODY_SIZE });
    doc.text(doc.splitTextToSize(value, RIGHT_EDGE - COLUMN_PRICE - 2), COLUMN_PRICE, positionY);
    positionY += LINE_HEIGHT;
  }
  return positionY;
}

function drawCustomer(doc: jsPDF, model: InvoicePdfModel, startY: number): number {
  setText(doc, { size: SMALL_SIZE, bold: true, shade: GREY });
  doc.text(model.isCreditNote ? 'CREDITNOTA AAN' : 'FACTUUR AAN', MARGIN, startY);
  setText(doc, { size: BODY_SIZE, bold: true });
  doc.text(model.customer.name, MARGIN, startY + LINE_HEIGHT);
  setText(doc, { size: BODY_SIZE });
  const lines = [...model.customer.addressLines, model.customer.email ?? ''].filter(Boolean);
  return writeLines(doc, lines, { x: MARGIN, y: startY + LINE_HEIGHT * 2 });
}

function drawTableHeader(doc: jsPDF, cursor: Cursor): void {
  setText(doc, { size: SMALL_SIZE, bold: true, shade: GREY });
  doc.text('OMSCHRIJVING', MARGIN, cursor.y);
  doc.text('AANTAL', COLUMN_QUANTITY, cursor.y, { align: 'right' });
  doc.text('PRIJS', PRICE_RIGHT_X, cursor.y, { align: 'right' });
  doc.text('TOTAAL', RIGHT_EDGE, cursor.y, { align: 'right' });
  doc.setDrawColor(RULE_GREY);
  doc.line(MARGIN, cursor.y + 2, RIGHT_EDGE, cursor.y + 2);
  cursor.y += LINE_HEIGHT + 2;
}

function drawFooter(doc: jsPDF, model: InvoicePdfModel): void {
  const { organization } = model;
  const parts = [
    organization.cocNumber ? `KvK ${organization.cocNumber}` : null,
    organization.vatNumber ? `BTW ${organization.vatNumber}` : null,
    organization.iban ? `IBAN ${organization.iban}` : null,
  ].filter((part): part is string => Boolean(part));
  doc.setDrawColor(RULE_GREY);
  doc.line(MARGIN, FOOTER_TOP, RIGHT_EDGE, FOOTER_TOP);
  setText(doc, { size: SMALL_SIZE, shade: GREY });
  doc.text(parts.join('   |   '), PAGE_WIDTH / 2, FOOTER_TOP + LINE_HEIGHT, { align: 'center' });
}

function drawRow(doc: jsPDF, line: InvoicePdfModel['lines'][number], cursor: Cursor): void {
  const description: string[] = doc.splitTextToSize(line.description, DESCRIPTION_WIDTH);
  setText(doc, { size: BODY_SIZE });
  doc.text(description, MARGIN, cursor.y);
  doc.text(String(line.quantity), COLUMN_QUANTITY, cursor.y, { align: 'right' });
  doc.text(formatMoney(line.unitPrice), PRICE_RIGHT_X, cursor.y, { align: 'right' });
  doc.text(formatMoney(line.total), RIGHT_EDGE, cursor.y, { align: 'right' });
  cursor.y += description.length * LINE_HEIGHT + ROW_GAP;
}

function drawLines(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  drawTableHeader(doc, cursor);
  for (const line of model.lines) {
    const wrapped: string[] = doc.splitTextToSize(line.description, DESCRIPTION_WIDTH);
    const rowHeight = wrapped.length * LINE_HEIGHT + ROW_GAP;
    if (cursor.y + rowHeight > BODY_LIMIT) {
      drawFooter(doc, model);
      doc.addPage();
      cursor.y = MARGIN;
      drawTableHeader(doc, cursor);
    }
    drawRow(doc, line, cursor);
  }
}

function drawTotal(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  if (cursor.y + TOTAL_BLOCK_HEIGHT > BODY_LIMIT) {
    drawFooter(doc, model);
    doc.addPage();
    cursor.y = MARGIN;
  }
  doc.setDrawColor(DARK);
  doc.line(TOTAL_LABEL_X, cursor.y, RIGHT_EDGE, cursor.y);
  setText(doc, { size: HEADING_SIZE, bold: true });
  doc.text('Totaal', TOTAL_LABEL_X, cursor.y + LINE_HEIGHT + 2);
  doc.text(formatMoney(model.total), RIGHT_EDGE, cursor.y + LINE_HEIGHT + 2, { align: 'right' });
  cursor.y += TOTAL_BLOCK_HEIGHT;
}

/** Lays out an A4 invoice or credit note and returns the PDF bytes. */
export function renderInvoicePdfBuffer(model: InvoicePdfModel): Buffer {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const headerEnd = drawHeader(doc, model);
  const metaEnd = drawMeta(doc, model, MARGIN + LINE_HEIGHT * 2);
  const customerStart = Math.max(headerEnd, MARGIN + HEADER_BLOCK_HEIGHT) + CUSTOMER_GAP;
  const customerEnd = drawCustomer(doc, model, customerStart);
  const cursor: Cursor = { y: Math.max(metaEnd, customerEnd) + TABLE_GAP };
  drawLines(doc, model, cursor);
  drawTotal(doc, model, cursor);
  drawFooter(doc, model);
  return Buffer.from(doc.output('arraybuffer'));
}
