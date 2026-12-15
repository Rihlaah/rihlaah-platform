import * as React from 'react';

import { Column, Hr, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCurrency } from '@/lib/i18n/format';

import { directionAttributes, ltr } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

// The lines are the invoice's own text (typed by the organisation, as on the PDF).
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

  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

interface LanguageProps {
  language: EmailLanguage;
}

/** The subject line, also used as the preview text. */
export function invoiceSubject(params: {
  invoiceNumber: string;
  bookingNumber: string;
  isCreditNote: boolean;
  language: EmailLanguage;
}): string {
  const key = params.isCreditNote ? 'invoice.subjectCreditNote' : 'invoice.subjectInvoice';
  return params.language.translate(key, {
    invoiceNumber: params.invoiceNumber,
    bookingNumber: params.bookingNumber,
  });
}

// ============================================
// Helper Functions
// ============================================

const formatMoney = (amount: number, isCreditNote: boolean, language: EmailLanguage): string => {
  const displayAmount = isCreditNote ? -Math.abs(amount) : amount;
  return formatCurrency(displayAmount, language.locale);
};

const documentKey = (isCreditNote: boolean, name: string): string =>
  `invoice.${name}${isCreditNote ? 'CreditNote' : 'Invoice'}`;

// ============================================
// Sub-components
// ============================================

const InvoiceDetailsBox = ({
  invoiceNumber,
  invoiceDate,
  bookingNumber,
  isCreditNote,
  originalInvoiceNumber,
  language,
}: {
  invoiceNumber: string;
  invoiceDate: string;
  bookingNumber: string;
  isCreditNote: boolean;
  originalInvoiceNumber?: string;
} & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  return (
    <Section style={styles.detailsBox} {...directionAttributes(language)}>
      <Row {...directionAttributes(language)}>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{translate(documentKey(isCreditNote, 'number'))}</Text>
          <Text style={styles.detailValue}>{ltr(language, invoiceNumber)}</Text>
        </Column>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{translate('invoice.date')}</Text>
          <Text style={styles.detailValue}>{ltr(language, invoiceDate)}</Text>
        </Column>
      </Row>
      <Row {...directionAttributes(language)}>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{translate('invoice.bookingNumber')}</Text>
          <Text style={styles.detailValue}>{ltr(language, bookingNumber)}</Text>
        </Column>
        {isCreditNote && originalInvoiceNumber && (
          <Column style={styles.detailColumn}>
            <Text style={styles.detailLabel}>{translate('invoice.originalInvoice')}</Text>
            <Text style={styles.detailValue}>{ltr(language, originalInvoiceNumber)}</Text>
          </Column>
        )}
      </Row>
    </Section>
  );
};

const InvoiceTableHeader = ({ language }: LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  return (
    <Row style={styles.tableHeader} {...directionAttributes(language)}>
      <Column style={styles.colProduct}>
        <Text style={styles.tableHeaderText}>{translate('invoice.colDescription')}</Text>
      </Column>
      <Column style={styles.colQty}>
        <Text style={styles.tableHeaderTextCenter}>{translate('invoice.colQuantity')}</Text>
      </Column>
      <Column style={styles.colPrice}>
        <Text style={styles.tableHeaderTextRight}>{translate('invoice.colPrice')}</Text>
      </Column>
      <Column style={styles.colTotal}>
        <Text style={styles.tableHeaderTextRight}>{translate('invoice.colTotal')}</Text>
      </Column>
    </Row>
  );
};

const InvoiceLineRow = ({
  line,
  isCreditNote,
  language,
}: { line: InvoiceLine; isCreditNote: boolean } & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Row style={styles.tableRow} {...directionAttributes(language)}>
      <Column style={styles.colProduct}>
        <Text style={styles.tableCell}>{line.description}</Text>
      </Column>
      <Column style={styles.colQty}>
        <Text style={styles.tableCellCenter}>{line.quantity}</Text>
      </Column>
      <Column style={styles.colPrice}>
        <Text style={styles.tableCellRight}>
          {ltr(language, formatMoney(line.unitPrice, isCreditNote, language))}
        </Text>
      </Column>
      <Column style={styles.colTotal}>
        <Text style={styles.tableCellRight}>
          {ltr(language, formatMoney(line.total, isCreditNote, language))}
        </Text>
      </Column>
    </Row>
  );
};

const InvoiceTotalRow = ({
  totalAmount,
  isCreditNote,
  language,
}: { totalAmount: number; isCreditNote: boolean } & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Row style={styles.totalRow} {...directionAttributes(language)}>
      <Column style={styles.colProduct}>
        <Text style={styles.totalLabel}>{language.translate('invoice.totalAmount')}</Text>
      </Column>
      <Column style={styles.colQty}></Column>
      <Column style={styles.colPrice}></Column>
      <Column style={styles.colTotal}>
        <Text style={styles.totalValue}>
          {ltr(language, formatMoney(totalAmount, isCreditNote, language))}
        </Text>
      </Column>
    </Row>
  );
};

const InvoiceTable = ({
  lines,
  totalAmount,
  isCreditNote,
  language,
}: {
  lines: InvoiceLine[];
  totalAmount: number;
  isCreditNote: boolean;
} & LanguageProps) => (
  <Section
    style={directedStyles(baseStyles, language).tableSection}
    {...directionAttributes(language)}
  >
    <InvoiceTableHeader language={language} />
    <Hr style={baseStyles.tableDivider} />
    {lines.map((line, index) => (
      <InvoiceLineRow key={index} line={line} isCreditNote={isCreditNote} language={language} />
    ))}
    <Hr style={baseStyles.tableDivider} />
    <InvoiceTotalRow totalAmount={totalAmount} isCreditNote={isCreditNote} language={language} />
  </Section>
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
  language = DUTCH_EMAIL_LANGUAGE,
}: InvoiceEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  const previewText = invoiceSubject({ invoiceNumber, bookingNumber, isCreditNote, language });
  const ctaText = translate(documentKey(isCreditNote, 'download'));

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle={translate(documentKey(isCreditNote, 'headerTitle'))}
      branding={branding}
      language={language}
      cta={pdfDownloadUrl ? { text: ctaText, link: pdfDownloadUrl } : undefined}
    >
      <Text style={styles.greeting}>{translate('common.greeting', { name: customerName })}</Text>
      <Text style={styles.paragraph}>{translate(documentKey(isCreditNote, 'intro'))}</Text>

      <InvoiceDetailsBox
        invoiceNumber={invoiceNumber}
        invoiceDate={invoiceDate}
        bookingNumber={bookingNumber}
        isCreditNote={isCreditNote}
        originalInvoiceNumber={originalInvoiceNumber}
        language={language}
      />

      <InvoiceTable
        lines={lines}
        totalAmount={totalAmount}
        isCreditNote={isCreditNote}
        language={language}
      />

      <Text style={styles.footerNote}>{translate(documentKey(isCreditNote, 'pdfNote'))}</Text>
      <Text style={styles.footerNote}>
        <em>{translate(documentKey(isCreditNote, 'vat'))}</em>
      </Text>
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const baseStyles = {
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
