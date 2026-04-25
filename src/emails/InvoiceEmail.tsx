import * as React from 'react';

import { Column, Hr, Row, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface InvoiceLine {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface InvoiceEmailProps {
  // Customer Info
  customerName: string;
  customerEmail?: string;

  // Invoice Details
  invoiceNumber: string;
  invoiceDate: string;
  bookingNumber: string;

  // Invoice Lines
  lines: InvoiceLine[];
  totalAmount: number;

  // Optional: Credit note specific
  isCreditNote?: boolean;
  originalInvoiceNumber?: string;

  // CTA
  pdfDownloadUrl?: string;

  // Branding (from getOrganizationBranding)
  branding: EmailBranding;
}

// ============================================
// Helper Functions
// ============================================

const formatCurrency = (amount: number, isCreditNote: boolean = false): string => {
  const displayAmount = isCreditNote ? -Math.abs(amount) : amount;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(displayAmount);
};

// ============================================
// Sub-components
// ============================================

const getDocumentLabel = (isCreditNote: boolean): string =>
  isCreditNote ? 'creditnota' : 'factuur';

const getNumberLabel = (isCreditNote: boolean): string =>
  isCreditNote ? 'Creditnotanummer' : 'Factuurnummer';

const getIntroductionText = (isCreditNote: boolean): string =>
  isCreditNote
    ? 'Hierbij ontvangt u de creditnota voor uw annulering.'
    : 'Hierbij ontvangt u de factuur voor uw boeking.';

const InvoiceDetailsBox = ({
  invoiceNumber,
  invoiceDate,
  bookingNumber,
  isCreditNote,
  originalInvoiceNumber,
}: {
  invoiceNumber: string;
  invoiceDate: string;
  bookingNumber: string;
  isCreditNote: boolean;
  originalInvoiceNumber?: string;
}) => (
  <Section style={styles.detailsBox}>
    <Row>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>{getNumberLabel(isCreditNote)}</Text>
        <Text style={styles.detailValue}>{invoiceNumber}</Text>
      </Column>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Datum</Text>
        <Text style={styles.detailValue}>{invoiceDate}</Text>
      </Column>
    </Row>
    <Row>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Boekingsnummer</Text>
        <Text style={styles.detailValue}>{bookingNumber}</Text>
      </Column>
      {isCreditNote && originalInvoiceNumber && (
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>Originele factuur</Text>
          <Text style={styles.detailValue}>{originalInvoiceNumber}</Text>
        </Column>
      )}
    </Row>
  </Section>
);

const InvoiceTableHeader = () => (
  <Row style={styles.tableHeader}>
    <Column style={styles.colProduct}>
      <Text style={styles.tableHeaderText}>Omschrijving</Text>
    </Column>
    <Column style={styles.colQty}>
      <Text style={styles.tableHeaderTextCenter}>Aantal</Text>
    </Column>
    <Column style={styles.colPrice}>
      <Text style={styles.tableHeaderTextRight}>Prijs</Text>
    </Column>
    <Column style={styles.colTotal}>
      <Text style={styles.tableHeaderTextRight}>Totaal</Text>
    </Column>
  </Row>
);

const InvoiceLineRow = ({ line, isCreditNote }: { line: InvoiceLine; isCreditNote: boolean }) => (
  <Row style={styles.tableRow}>
    <Column style={styles.colProduct}>
      <Text style={styles.tableCell}>{line.description}</Text>
    </Column>
    <Column style={styles.colQty}>
      <Text style={styles.tableCellCenter}>{line.quantity}</Text>
    </Column>
    <Column style={styles.colPrice}>
      <Text style={styles.tableCellRight}>{formatCurrency(line.unitPrice, isCreditNote)}</Text>
    </Column>
    <Column style={styles.colTotal}>
      <Text style={styles.tableCellRight}>{formatCurrency(line.total, isCreditNote)}</Text>
    </Column>
  </Row>
);

const InvoiceTotalRow = ({
  totalAmount,
  isCreditNote,
}: {
  totalAmount: number;
  isCreditNote: boolean;
}) => (
  <Row style={styles.totalRow}>
    <Column style={styles.colProduct}>
      <Text style={styles.totalLabel}>Totaalbedrag</Text>
    </Column>
    <Column style={styles.colQty}></Column>
    <Column style={styles.colPrice}></Column>
    <Column style={styles.colTotal}>
      <Text style={styles.totalValue}>{formatCurrency(totalAmount, isCreditNote)}</Text>
    </Column>
  </Row>
);

// ============================================
// Invoice Email Component
// ============================================

export const InvoiceEmail = ({
  customerName,
  invoiceNumber,
  invoiceDate,
  bookingNumber,
  lines,
  totalAmount,
  isCreditNote = false,
  originalInvoiceNumber,
  pdfDownloadUrl,
  branding,
}: InvoiceEmailProps) => {
  const documentType = getDocumentLabel(isCreditNote);
  const headerTitle = isCreditNote ? 'Creditnota' : 'Uw Factuur';
  const previewText = `${isCreditNote ? 'Creditnota' : 'Factuur'} ${invoiceNumber} voor uw boeking ${bookingNumber}`;
  const ctaText = `Download ${isCreditNote ? 'Creditnota' : 'Factuur'}`;

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle={headerTitle}
      branding={branding}
      cta={pdfDownloadUrl ? { text: ctaText, link: pdfDownloadUrl } : undefined}
    >
      <Text style={styles.greeting}>Beste {customerName},</Text>
      <Text style={styles.paragraph}>{getIntroductionText(isCreditNote)}</Text>

      <InvoiceDetailsBox
        invoiceNumber={invoiceNumber}
        invoiceDate={invoiceDate}
        bookingNumber={bookingNumber}
        isCreditNote={isCreditNote}
        originalInvoiceNumber={originalInvoiceNumber}
      />

      <Section style={styles.tableSection}>
        <InvoiceTableHeader />
        <Hr style={styles.tableDivider} />
        {lines.map((line, index) => (
          <InvoiceLineRow key={index} line={line} isCreditNote={isCreditNote} />
        ))}
        <Hr style={styles.tableDivider} />
        <InvoiceTotalRow totalAmount={totalAmount} isCreditNote={isCreditNote} />
      </Section>

      <Text style={styles.footerNote}>
        De {documentType} vindt u ook als PDF-bijlage bij deze e-mail.
      </Text>
      <Text style={styles.footerNote}>
        <em>Op deze {documentType} is de BTW-regeling reisbureaus van toepassing.</em>
      </Text>
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const styles = {
  greeting: {
    color: '#1F2937',
    fontSize: '16px',
    lineHeight: '26px',
    margin: '0 0 16px 0',
  },

  paragraph: {
    color: '#4B5563',
    fontSize: '16px',
    lineHeight: '26px',
    margin: '0 0 24px 0',
  },

  detailsBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: '8px',
    padding: '20px',
    marginBottom: '32px',
  },

  detailColumn: {
    paddingRight: '16px',
    paddingBottom: '12px',
  },

  detailLabel: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0 0 4px 0',
  },

  detailValue: {
    color: '#1F2937',
    fontSize: '16px',
    fontWeight: '600' as const,
    margin: '0',
  },

  tableSection: {
    marginBottom: '32px',
  },

  tableHeader: {
    backgroundColor: '#F3F4F6',
  },

  tableHeaderText: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0',
    padding: '12px 8px',
  },

  tableHeaderTextCenter: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'center' as const,
  },

  tableHeaderTextRight: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'right' as const,
  },

  tableDivider: {
    borderColor: '#E5E7EB',
    margin: '0',
  },

  tableRow: {
    borderBottom: '1px solid #F3F4F6',
  },

  tableCell: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
    padding: '12px 8px',
  },

  tableCellCenter: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'center' as const,
  },

  tableCellRight: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'right' as const,
  },

  totalRow: {
    backgroundColor: '#F9FAFB',
  },

  totalLabel: {
    color: '#1F2937',
    fontSize: '16px',
    fontWeight: '700' as const,
    margin: '0',
    padding: '16px 8px',
  },

  totalValue: {
    color: '#1F2937',
    fontSize: '18px',
    fontWeight: '700' as const,
    margin: '0',
    padding: '16px 8px',
    textAlign: 'right' as const,
  },

  // Column widths
  colProduct: {
    width: '50%',
  },

  colQty: {
    width: '15%',
  },

  colPrice: {
    width: '17.5%',
  },

  colTotal: {
    width: '17.5%',
  },

  footerNote: {
    color: '#6B7280',
    fontSize: '14px',
    lineHeight: '22px',
    margin: '0 0 12px 0',
  },
};

// ============================================
// Exports
// ============================================

export default InvoiceEmail;
export type { InvoiceEmailProps, InvoiceLine };
