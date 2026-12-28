import 'server-only';

import { jsPDF } from 'jspdf';

import { drawDua } from './invoice-pdf-dua';
import { INVOICE_FONT_FAMILY, registerInvoiceFonts } from './invoice-pdf-fonts';

import type { InvoicePdfModel } from './invoice-pdf-model';

// Card #650: the one invoice PDF of the platform (app download, print and every
// mail attachment). It reproduces the invoice page in the app
// (dashboard/organisator/boekingen/[id]/invoice) at its real size: the paper is
// 210 mm wide, so one CSS pixel is 0.2646 mm and 16px text is 12pt. The
// distances below are that page's Tailwind classes, written in CSS pixels.

const MILLIMETRES_PER_INCH = 25.4;
const CSS_PIXELS_PER_INCH = 96;
const POINTS_PER_INCH = 72;
const CSS_PIXEL_MM = MILLIMETRES_PER_INCH / CSS_PIXELS_PER_INCH;
const POINT_MM = MILLIMETRES_PER_INCH / POINTS_PER_INCH;
// Arial (and Liberation Sans) ascent and descent; CSS centres that box in a line.
const FONT_ASCENT = 0.905;
const FONT_CONTENT_HEIGHT = 1.117;

// The page's Tailwind sizes, in CSS pixels.
const PAGE_PX = {
  // Paper p-12.
  padding: 48,
  // Header: logo box h-40 w-96 + mb-4, or the company name (text-2xl, mb-2);
  // title text-3xl + mb-4; detail lines text-base with space-y-1; mb-8 below.
  logoBoxWidth: 384,
  logoBoxHeight: 160,
  logoGap: 16,
  companyLine: 32,
  companyGap: 8,
  titleLine: 36,
  titleGap: 16,
  bodyLine: 24,
  detailStep: 28,
  sectionGap: 32,
  // "Aan": h3 + mb-2, then one line per address part.
  headingGap: 8,
  // Product table: header py-3, rows py-4 with a 1px rule, cells px-4.
  cellPadding: 16,
  headerRowPadding: 12,
  rowPadding: 16,
  rule: 1,
  // Totals: a w-64 block, text-lg.
  totalBlockWidth: 256,
  totalLine: 28,
  // Footer at the foot of the paper: italic text-sm + mb-4, contact text-base,
  // du'a text-4xl after mt-6.
  noteLine: 20,
  noteGap: 16,
  duaLine: 40,
  duaGap: 24,
} as const;

function px(value: number): number {
  return value * CSS_PIXEL_MM;
}

// A4 portrait, millimetres.
const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = px(PAGE_PX.padding);
const RIGHT_EDGE = PAGE_WIDTH - MARGIN;
const PAGE_CENTER = PAGE_WIDTH / 2;

const LOGO_BOX_WIDTH = px(PAGE_PX.logoBoxWidth);
const LOGO_BOX_HEIGHT = px(PAGE_PX.logoBoxHeight);
const LOGO_GAP = px(PAGE_PX.logoGap);
const COMPANY_LINE = px(PAGE_PX.companyLine);
const COMPANY_GAP = px(PAGE_PX.companyGap);
const TITLE_LINE = px(PAGE_PX.titleLine);
const TITLE_GAP = px(PAGE_PX.titleGap);
const BODY_LINE = px(PAGE_PX.bodyLine);
const DETAIL_STEP = px(PAGE_PX.detailStep);
const SECTION_GAP = px(PAGE_PX.sectionGap);
const HEADING_GAP = px(PAGE_PX.headingGap);
const CELL_PADDING = px(PAGE_PX.cellPadding);
const HEADER_ROW_PADDING = px(PAGE_PX.headerRowPadding);
const ROW_PADDING = px(PAGE_PX.rowPadding);
const RULE = px(PAGE_PX.rule);
const TOTAL_BLOCK_WIDTH = px(PAGE_PX.totalBlockWidth);
const TOTAL_LINE = px(PAGE_PX.totalLine);
const NOTE_LINE = px(PAGE_PX.noteLine);
const NOTE_GAP = px(PAGE_PX.noteGap);
const DUA_LINE = px(PAGE_PX.duaLine);
const DUA_GAP = px(PAGE_PX.duaGap);
// The table columns as they fall on the page (auto layout), in mm.
const COLUMN_QUANTITY_CENTER = 104;
const COLUMN_PRICE_RIGHT = 153.6;
const COLUMN_TOTAL_RIGHT = RIGHT_EDGE - CELL_PADDING;
const DESCRIPTION_WIDTH = 76;
// Noto Naskh runs wider than the browser's Arabic fallback; this em (mm) gives
// the du'a the width it has on the page.
const DUA_EM = 8.4;

const TITLE_SIZE = 22.5;
const COMPANY_SIZE = 18;
const TOTAL_SIZE = 13.5;
const BODY_SIZE = 12;
const NOTE_SIZE = 10.5;

// Tailwind grays of the page.
const GRAY_900 = '#111827';
const GRAY_700 = '#374151';
const GRAY_600 = '#4B5563';
const GRAY_500 = '#6B7280';
const GRAY_100 = '#F3F4F6';

/** Where the next block starts, and where the body of the page ends. */
type Cursor = { y: number; limit: number };

type FontStyle = 'normal' | 'bold' | 'italic';

interface TextStyle {
  size: number;
  style?: FontStyle;
  color?: string;
}

type InvoicePdfLine = InvoicePdfModel['lines'][number];

/** "€ 1.500,00", "€ -200,00": the app's nl-NL format, with a plain space. */
function formatMoney(amount: number): string {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
    .format(amount)
    .replace(/\u00a0/g, ' ');
}

/** Baseline of text in a CSS line box that starts at `top`. */
function baselineIn(top: number, lineHeight: number, sizePt: number): number {
  const em = sizePt * POINT_MM;
  return top + (lineHeight - em * FONT_CONTENT_HEIGHT) / 2 + em * FONT_ASCENT;
}

function setText(doc: jsPDF, style: TextStyle): void {
  doc.setFont(INVOICE_FONT_FAMILY, style.style ?? 'normal');
  doc.setFontSize(style.size);
  doc.setTextColor(style.color ?? GRAY_900);
}

/** Writes lines in line boxes of `lineHeight`, `step` apart; returns the bottom. */
function writeLines(
  doc: jsPDF,
  lines: string[],
  layout: { x: number; top: number; step: number; align?: 'left' | 'center' | 'right' },
): number {
  lines.forEach((line, index) => {
    const baseline = baselineIn(layout.top + index * layout.step, BODY_LINE, BODY_SIZE);
    doc.text(line, layout.x, baseline, { align: layout.align ?? 'left' });
  });
  return lines.length === 0
    ? layout.top
    : layout.top + (lines.length - 1) * layout.step + BODY_LINE;
}

function drawLogo(doc: jsPDF, logo: NonNullable<InvoicePdfModel['branding']['logo']>): number {
  const { width, height } = doc.getImageProperties(logo.data);
  const scale = Math.min(LOGO_BOX_WIDTH / width, LOGO_BOX_HEIGHT / height);
  const drawnHeight = height * scale;
  const top = MARGIN + (LOGO_BOX_HEIGHT - drawnHeight) / 2;
  doc.addImage(logo.data, logo.format, MARGIN, top, width * scale, drawnHeight);
  return MARGIN + LOGO_BOX_HEIGHT + LOGO_GAP;
}

function drawCompanyName(doc: jsPDF, name: string): number {
  setText(doc, { size: COMPANY_SIZE, style: 'bold' });
  doc.text(name, MARGIN, baselineIn(MARGIN, COMPANY_LINE, COMPANY_SIZE));
  return MARGIN + COMPANY_LINE + COMPANY_GAP;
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
  const top = logo ? drawLogo(doc, logo) : drawCompanyName(doc, model.organization.name);
  setText(doc, { size: BODY_SIZE, color: GRAY_600 });
  const lines = organizationLines(model.organization);
  return writeLines(doc, lines, { x: MARGIN, top, step: DETAIL_STEP });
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
  setText(doc, { size: TITLE_SIZE, style: 'bold', color: model.branding.color });
  const title = model.isCreditNote ? 'CREDITNOTA' : 'FACTUUR';
  doc.text(title, RIGHT_EDGE, baselineIn(MARGIN, TITLE_LINE, TITLE_SIZE), { align: 'right' });
  setText(doc, { size: BODY_SIZE, color: GRAY_600 });
  const top = MARGIN + TITLE_LINE + TITLE_GAP;
  return writeLines(doc, documentMeta(model), {
    x: RIGHT_EDGE,
    top,
    step: DETAIL_STEP,
    align: 'right',
  });
}

function drawCustomer(doc: jsPDF, model: InvoicePdfModel, top: number): number {
  setText(doc, { size: BODY_SIZE, style: 'bold', color: GRAY_700 });
  doc.text('Aan', MARGIN, baselineIn(top, BODY_LINE, BODY_SIZE));
  setText(doc, { size: BODY_SIZE, color: GRAY_600 });
  const { customer } = model;
  const lines = [customer.name, ...customer.addressLines, customer.email ?? ''].filter(Boolean);
  const linesTop = top + BODY_LINE + HEADING_GAP;
  return writeLines(doc, lines, { x: MARGIN, top: linesTop, step: BODY_LINE });
}

function drawTableHeader(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  const baseline = baselineIn(cursor.y + HEADER_ROW_PADDING, BODY_LINE, BODY_SIZE);
  setText(doc, { size: BODY_SIZE, color: GRAY_500 });
  doc.text('Product', MARGIN + CELL_PADDING, baseline);
  doc.text('Aantal', COLUMN_QUANTITY_CENTER, baseline, { align: 'center' });
  doc.text('Prijs', COLUMN_PRICE_RIGHT, baseline, { align: 'right' });
  doc.text('Totaal', COLUMN_TOTAL_RIGHT, baseline, { align: 'right' });
  const ruleY = cursor.y + 2 * HEADER_ROW_PADDING + BODY_LINE;
  doc.setDrawColor(model.branding.color);
  doc.setLineWidth(RULE);
  doc.line(MARGIN, ruleY, RIGHT_EDGE, ruleY);
  cursor.y = ruleY + RULE / 2;
}

function descriptionLines(doc: jsPDF, line: InvoicePdfLine): string[] {
  setText(doc, { size: BODY_SIZE });
  return doc.splitTextToSize(line.description, DESCRIPTION_WIDTH);
}

function rowHeight(doc: jsPDF, line: InvoicePdfLine): number {
  return 2 * ROW_PADDING + descriptionLines(doc, line).length * BODY_LINE + RULE;
}

function drawRow(doc: jsPDF, line: InvoicePdfLine, cursor: Cursor): void {
  const description = descriptionLines(doc, line);
  const baseline = baselineIn(cursor.y + ROW_PADDING, BODY_LINE, BODY_SIZE);
  writeLines(doc, description, {
    x: MARGIN + CELL_PADDING,
    top: cursor.y + ROW_PADDING,
    step: BODY_LINE,
  });
  doc.text(String(line.quantity), COLUMN_QUANTITY_CENTER, baseline, { align: 'center' });
  doc.text(formatMoney(line.unitPrice), COLUMN_PRICE_RIGHT, baseline, { align: 'right' });
  doc.text(formatMoney(line.total), COLUMN_TOTAL_RIGHT, baseline, { align: 'right' });
  const ruleY = cursor.y + rowHeight(doc, line) - RULE / 2;
  doc.setDrawColor(GRAY_100);
  doc.setLineWidth(RULE);
  doc.line(MARGIN, ruleY, RIGHT_EDGE, ruleY);
  cursor.y = ruleY + RULE / 2;
}

function startNewPage(doc: jsPDF, cursor: Cursor): void {
  doc.addPage();
  cursor.y = MARGIN;
}

function drawLines(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  drawTableHeader(doc, model, cursor);
  for (const line of model.lines) {
    if (cursor.y + rowHeight(doc, line) > cursor.limit) {
      startNewPage(doc, cursor);
      drawTableHeader(doc, model, cursor);
    }
    drawRow(doc, line, cursor);
  }
  cursor.y += SECTION_GAP;
}

function drawTotal(doc: jsPDF, model: InvoicePdfModel, cursor: Cursor): void {
  if (cursor.y + TOTAL_LINE > cursor.limit) {
    startNewPage(doc, cursor);
  }
  const baseline = baselineIn(cursor.y, TOTAL_LINE, TOTAL_SIZE);
  setText(doc, { size: TOTAL_SIZE, style: 'bold' });
  doc.text('Totaalprijs', RIGHT_EDGE - TOTAL_BLOCK_WIDTH, baseline);
  doc.text(formatMoney(model.total), RIGHT_EDGE, baseline, { align: 'right' });
  cursor.y += TOTAL_LINE + SECTION_GAP;
}

function documentLabelOf(model: InvoicePdfModel): string {
  return model.isCreditNote ? 'creditnota' : 'factuur';
}

function contactLines(doc: jsPDF, model: InvoicePdfModel): string[] {
  if (!model.organization.email) {
    return [];
  }
  setText(doc, { size: BODY_SIZE, color: GRAY_600 });
  const contact = `Voor vragen over deze ${documentLabelOf(model)} kunt u contact opnemen via ${model.organization.email}.`;
  return doc.splitTextToSize(contact, RIGHT_EDGE - MARGIN);
}

interface FooterLayout {
  noteTop: number;
  contactTop: number;
  contact: string[];
  duaTop: number | null;
}

// The footer sits at the foot of the paper (the page is a flex column with
// justify-between), so it is laid out from the bottom up.
function footerLayout(doc: jsPDF, model: InvoicePdfModel): FooterLayout {
  const bottom = PAGE_HEIGHT - MARGIN;
  const duaTop = model.isCreditNote ? null : bottom - DUA_LINE;
  const contact = contactLines(doc, model);
  const contactBottom = duaTop === null ? bottom : duaTop - DUA_GAP;
  const contactTop = contactBottom - contact.length * BODY_LINE;
  return { noteTop: contactTop - NOTE_GAP - NOTE_LINE, contactTop, contact, duaTop };
}

function drawFooter(doc: jsPDF, model: InvoicePdfModel, layout: FooterLayout): void {
  setText(doc, { size: NOTE_SIZE, style: 'italic', color: GRAY_500 });
  const note = `Op deze ${documentLabelOf(model)} is de Btw-regeling reisbureaus van toepassing.`;
  doc.text(note, PAGE_CENTER, baselineIn(layout.noteTop, NOTE_LINE, NOTE_SIZE), {
    align: 'center',
  });
  setText(doc, { size: BODY_SIZE, color: GRAY_600 });
  writeLines(doc, layout.contact, {
    x: PAGE_CENTER,
    top: layout.contactTop,
    step: BODY_LINE,
    align: 'center',
  });
  if (layout.duaTop !== null) {
    drawDua(doc, {
      centerX: PAGE_CENTER,
      lineTop: layout.duaTop,
      lineHeight: DUA_LINE,
      emSize: DUA_EM,
      color: model.branding.color,
    });
  }
}

/** Draws the invoice or credit note on `doc` (A4 portrait, mm). */
export function layoutInvoicePdf(doc: jsPDF, model: InvoicePdfModel): void {
  registerInvoiceFonts(doc);
  const organizationEnd = drawOrganization(doc, model);
  const titleEnd = drawDocumentTitle(doc, model);
  const customerEnd = drawCustomer(doc, model, Math.max(organizationEnd, titleEnd) + SECTION_GAP);
  const footer = footerLayout(doc, model);
  const cursor: Cursor = { y: customerEnd + SECTION_GAP, limit: footer.noteTop };
  drawLines(doc, model, cursor);
  drawTotal(doc, model, cursor);
  drawFooter(doc, model, footer);
}

/** Lays out an A4 invoice or credit note and returns the PDF bytes. */
export function renderInvoicePdfBuffer(model: InvoicePdfModel): Buffer {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  layoutInvoicePdf(doc, model);
  return Buffer.from(doc.output('arraybuffer'));
}
