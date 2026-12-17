import 'server-only';

import { jsPDF } from 'jspdf';

import { INVOICE_DUA_FONT_BASE64 } from './invoice-pdf-arabic-font';

import type { InvoicePdfModel } from './invoice-pdf-model';

// Card #650: the attached invoice follows the layout of the invoice page in the
// app (dashboard/organisator/boekingen/[id]/invoice): logo or company name with
// the organization's details on the left, the title in the brand colour with
// date and numbers on the right, "Aan", the Product table, "Totaalprijs", and at
// the foot the travel-agency VAT note, the contact line and the du'a.

// A4 portrait, millimetres.
const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 16;
const RIGHT_EDGE = PAGE_WIDTH - MARGIN;
const CELL_PADDING = 4;
const LINE_HEIGHT = 5.5;
const SECTION_GAP = 9;
const LOGO_MAX_WIDTH = 90;
const LOGO_MAX_HEIGHT = 34;
const COLUMN_QUANTITY_CENTER = 128;
const COLUMN_PRICE_RIGHT = 160;
const QUANTITY_HALF_WIDTH = 12;
const DESCRIPTION_WIDTH = COLUMN_QUANTITY_CENTER - QUANTITY_HALF_WIDTH - MARGIN - CELL_PADDING;
const COMPANY_OFFSET = 6;
const COMPANY_BASELINE = MARGIN + COMPANY_OFFSET;
const TITLE_OFFSET = 8;
const TITLE_BASELINE = MARGIN + TITLE_OFFSET;
const RULE_WIDTH = 0.3;
const HEADER_RULE_OFFSET = 3;
const ROW_HEIGHT_PADDING = 6;
const TOTAL_BLOCK_WIDTH = 68;
const FOOTER_HEIGHT = 34;
const BODY_LIMIT = PAGE_HEIGHT - MARGIN - FOOTER_HEIGHT;
const TITLE_SIZE = 22;
const COMPANY_SIZE = 18;
const TOTAL_SIZE = 13;
const BODY_SIZE = 11;
const SMALL_SIZE = 9.5;
const DUA_SIZE = 24;
const DUA_TEXT = 'اللهم تقبل عمرتكم واستجب دعاءكم';
const DUA_FONT = 'InvoiceDua';
const GREY_TEXT = '#4B5563';
const MUTED_TEXT = '#6B7280';
const DARK_TEXT = '#111827';
const ROW_RULE = '#F3F4F6';

type Cursor = { y: number };

interface TextStyle {
  size: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);
}

function fontStyleOf(style: TextStyle): string {
  if (style.bold) {
    return 'bold';
  }
  return style.italic ? 'italic' : 'normal';
}

function setText(doc: jsPDF, style: TextStyle): void {
  doc.setFont('helvetica', fontStyleOf(style));
  doc.setFontSize(style.size);
  doc.setTextColor(style.color ?? DARK_TEXT);
}

function writeLines(doc: jsPDF, lines: string[], origin: { x: number; y: number }): number {
  let positionY = origin.y;
  for (const line of lines) {
    doc.text(line, origin.x, positionY);
    positionY += LINE_HEIGHT;
  }
  return positionY;
}

function drawLogo(doc: jsPDF, logo: NonNullable<InvoicePdfModel['branding']['logo']>): number {
  const { width, height } = doc.getImageProperties(logo.data);
  const scale = Math.min(LOGO_MAX_WIDTH / width, LOGO_MAX_HEIGHT / height);
  const drawnHeight = height * scale;
  doc.addImage(logo.data, logo.format, MARGIN, MARGIN, width * scale, drawnHeight);
  return MARGIN + drawnHeight + LINE_HEIGHT + 1;
}

function drawCompanyName(doc: jsPDF, name: string): number {
  setText(doc, { size: COMPANY_SIZE, bold: true });
  doc.text(name, MARGIN, COMPANY_BASELINE);
  return COMPANY_BASELINE + LINE_HEIGHT + 2;
}

function organizationLines(organization: InvoicePdfModel['organization']): string[] {
  return [
    ...organization.addressLines,
    organization.cocNumber ? `KvK nr: ${organization.cocNumber}` : null,
    organization.vatNumber ? `BTW-nr: ${organization.vatNumber}` : null,
    organization.iban ? `Bank: ${organization.iban}` : null,
  ].filter((line): line is string => Boolean(line));
}

function drawOrganization(doc: jsPDF, model: InvoicePdfModel): number {
  const { logo } = model.branding;
  const detailsY = logo ? drawLogo(doc, logo) : drawCompanyName(doc, model.organization.name);
  setText(doc, { size: BODY_SIZE, color: GREY_TEXT });
  return writeLines(doc, organizationLines(model.organization), { x: MARGIN, y: detailsY });
}

function documentMeta(model: InvoicePdfModel): string[] {
  return [
    `Datum ${model.invoiceDate}`,
    `Factuurnr ${model.invoiceNumber}`,
    `Boekingnr ${model.bookingNumber}`,
    model.tripName ? `Reis ${model.tripName}` : null,
  ].filter((line): line is string => Boolean(line));
}

function drawDocumentTitle(doc: jsPDF, model: InvoicePdfModel): number {
  setText(doc, { size: TITLE_SIZE, bold: true, color: model.branding.color });
  doc.text(model.isCreditNote ? 'CREDITNOTA' : 'FACTUUR', RIGHT_EDGE, TITLE_BASELINE, {
    align: 'right',
  });
  setText(doc, { size: BODY_SIZE, color: GREY_TEXT });
  let positionY = TITLE_BASELINE + SECTION_GAP + 1;
  for (const line of documentMeta(model)) {
    doc.text(line, RIGHT_EDGE, positionY, { align: 'right' });
    positionY += LINE_HEIGHT;
  }
  return positionY;
}

function drawCustomer(doc: jsPDF, model: InvoicePdfModel, startY: number): number {
  setText(doc, { size: BODY_SIZE, bold: true, color: '#374151' });
  doc.text('Aan', MARGIN, startY);
  setText(doc, { size: BODY_SIZE, color: GREY_TEXT });
  const { customer } = model;
  const lines = [customer.name, ...customer.addressLines, customer.email ?? ''].filter(Boolean);
  return writeLines(doc, lines, { x: MARGIN, y: startY + LINE_HEIGHT + 1 });
}

function drawTableHeader(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  setText(doc, { size: BODY_SIZE, color: MUTED_TEXT });
  doc.text('Product', MARGIN + CELL_PADDING, cursor.y);
  doc.text('Aantal', COLUMN_QUANTITY_CENTER, cursor.y, { align: 'center' });
  doc.text('Prijs', COLUMN_PRICE_RIGHT, cursor.y, { align: 'right' });
  doc.text('Totaal', RIGHT_EDGE - CELL_PADDING, cursor.y, { align: 'right' });
  doc.setDrawColor(model.branding.color);
  doc.setLineWidth(RULE_WIDTH);
  doc.line(MARGIN, cursor.y + HEADER_RULE_OFFSET, RIGHT_EDGE, cursor.y + HEADER_RULE_OFFSET);
  cursor.y += HEADER_RULE_OFFSET + ROW_HEIGHT_PADDING + 1;
}

function drawRow(doc: jsPDF, line: InvoicePdfModel['lines'][number], cursor: Cursor): void {
  const description: string[] = doc.splitTextToSize(line.description, DESCRIPTION_WIDTH);
  setText(doc, { size: BODY_SIZE });
  doc.text(description, MARGIN + CELL_PADDING, cursor.y);
  doc.text(String(line.quantity), COLUMN_QUANTITY_CENTER, cursor.y, { align: 'center' });
  doc.text(formatMoney(line.unitPrice), COLUMN_PRICE_RIGHT, cursor.y, { align: 'right' });
  doc.text(formatMoney(line.total), RIGHT_EDGE - CELL_PADDING, cursor.y, { align: 'right' });
  const ruleY = cursor.y + (description.length - 1) * LINE_HEIGHT + ROW_HEIGHT_PADDING / 2 + 1;
  doc.setDrawColor(ROW_RULE);
  doc.setLineWidth(RULE_WIDTH);
  doc.line(MARGIN, ruleY, RIGHT_EDGE, ruleY);
  cursor.y = ruleY + ROW_HEIGHT_PADDING + 1;
}

function rowHeight(doc: jsPDF, line: InvoicePdfModel['lines'][number]): number {
  const wrapped: string[] = doc.splitTextToSize(line.description, DESCRIPTION_WIDTH);
  return wrapped.length * LINE_HEIGHT + ROW_HEIGHT_PADDING + 1;
}

function drawLines(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  drawTableHeader(doc, model, cursor);
  for (const line of model.lines) {
    if (cursor.y + rowHeight(doc, line) > BODY_LIMIT) {
      doc.addPage();
      cursor.y = MARGIN + LINE_HEIGHT;
      drawTableHeader(doc, model, cursor);
    }
    drawRow(doc, line, cursor);
  }
}

function drawTotal(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  if (cursor.y + SECTION_GAP > BODY_LIMIT) {
    doc.addPage();
    cursor.y = MARGIN + LINE_HEIGHT;
  }
  const totalY = cursor.y + 2;
  setText(doc, { size: TOTAL_SIZE, bold: true });
  doc.text('Totaalprijs', RIGHT_EDGE - TOTAL_BLOCK_WIDTH, totalY);
  doc.text(formatMoney(model.total), RIGHT_EDGE, totalY, { align: 'right' });
  cursor.y = totalY + SECTION_GAP;
}

function drawDua(doc: jsPDF, color: string, baselineY: number): void {
  doc.addFileToVFS('invoice-dua.ttf', INVOICE_DUA_FONT_BASE64);
  doc.addFont('invoice-dua.ttf', DUA_FONT, 'normal');
  doc.setFont(DUA_FONT, 'normal');
  doc.setFontSize(DUA_SIZE);
  doc.setTextColor(color);
  doc.text(DUA_TEXT, PAGE_WIDTH / 2, baselineY, { align: 'center' });
}

function drawFooter(doc: jsPDF, model: InvoicePdfModel): void {
  const documentLabel = model.isCreditNote ? 'creditnota' : 'factuur';
  const center = PAGE_WIDTH / 2;
  let positionY = PAGE_HEIGHT - MARGIN - FOOTER_HEIGHT + LINE_HEIGHT;
  setText(doc, { size: SMALL_SIZE, italic: true, color: MUTED_TEXT });
  doc.text(
    `Op deze ${documentLabel} is de Btw-regeling reisbureaus van toepassing.`,
    center,
    positionY,
    {
      align: 'center',
    },
  );
  positionY += LINE_HEIGHT + 2;
  if (model.organization.email) {
    setText(doc, { size: BODY_SIZE, color: GREY_TEXT });
    const contact = `Voor vragen over deze ${documentLabel} kunt u contact opnemen via ${model.organization.email}.`;
    doc.text(doc.splitTextToSize(contact, PAGE_WIDTH - 2 * MARGIN), center, positionY, {
      align: 'center',
    });
  }
  if (!model.isCreditNote) {
    drawDua(doc, model.branding.color, PAGE_HEIGHT - MARGIN);
  }
}

/** Lays out an A4 invoice or credit note and returns the PDF bytes. */
export function renderInvoicePdfBuffer(model: InvoicePdfModel): Buffer {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const organizationEnd = drawOrganization(doc, model);
  const titleEnd = drawDocumentTitle(doc, model);
  const customerStart = Math.max(organizationEnd, titleEnd) + SECTION_GAP;
  const customerEnd = drawCustomer(doc, model, customerStart);
  const cursor: Cursor = { y: customerEnd + SECTION_GAP };
  drawLines(doc, model, cursor);
  drawTotal(doc, model, cursor);
  drawFooter(doc, model);
  return Buffer.from(doc.output('arraybuffer'));
}
