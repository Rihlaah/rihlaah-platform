import * as React from 'react';

import { Column, Hr, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCurrency } from '@/lib/i18n/format';
import { paymentMethodKey } from '@/lib/utils/booking-label-keys';

import { directionAttributes, ltr, richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface PaymentReceiptEmailProps {
  // Customer Info
  customerName: string;

  // Booking Details
  bookingNumber: string;
  tripName: string;

  // Payment Details
  paymentAmount: number;
  paymentMethod: string; // 'cash', 'ideal', 'bancontact', etc.

  // Financial Summary
  totalAmount: number; // Totale reissom
  paidAmount: number; // Reeds voldaan (inclusief deze betaling)
  outstandingAmount: number; // Openstaand saldo

  // CTA
  paymentLink?: string; // Link naar betaalpagina (alleen als outstandingAmount > 0)

  // Branding
  branding: EmailBranding;

  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

// ============================================
// Helper Functions
// ============================================

// The shared label map (DECISIONS §B, card #456): a payment link reads
// "Betaallink", never a raw provider key. Card #703: the label of the
// `bookings` catalog, the same words the dashboard uses.
export const formatPaymentMethod = (
  method: string,
  language: EmailLanguage = DUTCH_EMAIL_LANGUAGE,
): string => language.translateIn('bookings')(paymentMethodKey(method));

// ============================================
// Sub-components
// ============================================

const PaymentDetailsBox = ({
  paymentAmount,
  paymentMethod,
  bookingNumber,
  language,
}: {
  paymentAmount: number;
  paymentMethod: string;
  bookingNumber: string;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  const { translate, locale } = language;
  const tags = richTagsFor(language);
  return (
    <Section style={styles.section}>
      <Row style={styles.boxRow}>
        <Column style={styles.boxColumn}>
          <Text style={styles.boxTitle}>{translate('paymentReceipt.detailsTitle')}</Text>
          <Text style={styles.boxText}>
            {translate.rich('paymentReceipt.amountLine', {
              amount: formatCurrency(paymentAmount, locale),
              ...tags,
            })}
          </Text>
          <Text style={styles.boxText}>
            {translate.rich('paymentReceipt.methodLine', {
              method: formatPaymentMethod(paymentMethod, language),
              ...tags,
            })}
          </Text>
          <Text style={styles.boxText}>
            {translate.rich('paymentReceipt.bookingLine', { bookingNumber, ...tags })}
          </Text>
        </Column>
      </Row>
    </Section>
  );
};

const SummaryRow = ({
  label,
  value,
  language,
  bold = false,
}: {
  label: string;
  value: string;
  language: EmailLanguage;
  bold?: boolean;
}) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Row style={styles.tableRow} {...directionAttributes(language)}>
      <Column style={styles.colLabel}>
        <Text style={bold ? styles.tableCellBold : styles.tableCell}>{label}</Text>
      </Column>
      <Column style={styles.colValue}>
        <Text style={bold ? styles.tableCellBoldRight : styles.tableCellRight}>
          {ltr(language, value)}
        </Text>
      </Column>
    </Row>
  );
};

const FinancialSummaryTable = ({
  totalAmount,
  paidAmount,
  outstandingAmount,
  language,
}: {
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  const { translate, locale } = language;
  return (
    <Section style={styles.tableSection} {...directionAttributes(language)}>
      <Row style={styles.tableHeaderRow} {...directionAttributes(language)}>
        <Column style={styles.colLabel}>
          <Text style={styles.tableHeaderText}>{translate('paymentReceipt.tableDescription')}</Text>
        </Column>
        <Column style={styles.colValue}>
          <Text style={styles.tableHeaderTextRight}>{translate('paymentReceipt.tableAmount')}</Text>
        </Column>
      </Row>
      <Hr style={styles.tableDivider} />
      <SummaryRow
        label={translate('paymentReceipt.totalBooking')}
        value={formatCurrency(totalAmount, locale)}
        language={language}
      />
      <SummaryRow
        label={translate('paymentReceipt.alreadyPaid')}
        value={formatCurrency(paidAmount, locale)}
        language={language}
      />
      <Hr style={styles.tableDivider} />
      <SummaryRow
        label={translate('paymentReceipt.stillToPay')}
        value={
          outstandingAmount > 0
            ? formatCurrency(outstandingAmount, locale)
            : translate('paymentReceipt.zeroAmount')
        }
        language={language}
        bold
      />
    </Section>
  );
};

const OutstandingBalanceMessage = ({
  outstandingAmount,
  language,
}: {
  outstandingAmount: number;
  language: EmailLanguage;
}) => {
  const { translate, locale } = language;
  if (outstandingAmount > 0) {
    return (
      <Section style={baseStyles.section}>
        <Text style={baseStyles.paragraph}>
          {translate.rich('paymentReceipt.stillOpen', {
            amount: formatCurrency(outstandingAmount, locale),
            ...richTagsFor(language),
          })}
        </Text>
      </Section>
    );
  }

  return (
    <Section style={baseStyles.paidSection}>
      <Row>
        <Column>
          <Text style={baseStyles.paidText}>{translate('paymentReceipt.allPaid')}</Text>
        </Column>
      </Row>
    </Section>
  );
};

const ReceiptIntro = ({
  customerName,
  bookingNumber,
  tripName,
  paymentAmount,
  language,
}: {
  customerName: string;
  bookingNumber: string;
  tripName: string;
  paymentAmount: number;
  language: EmailLanguage;
}) => {
  const { translate, locale } = language;
  return (
    <Section style={baseStyles.section}>
      <Text style={baseStyles.paragraph}>
        {translate('common.greeting', { name: customerName })}
      </Text>
      <Text style={baseStyles.paragraph}>
        {translate.rich('paymentReceipt.received', {
          amount: formatCurrency(paymentAmount, locale),
          bookingNumber,
          tripName,
          ...richTagsFor(language),
        })}
      </Text>
      <Text style={baseStyles.paragraph}>{translate('paymentReceipt.overview')}</Text>
    </Section>
  );
};

const QuestionsNote = ({
  branding,
  language,
}: {
  branding: EmailBranding;
  language: EmailLanguage;
}) => (
  <Section style={baseStyles.section}>
    <Text style={baseStyles.footerNote}>
      {language.translate.rich('paymentReceipt.questions', {
        companyEmail: branding.companyEmail,
        companyPhone: branding.companyPhone,
        ...richTagsFor(language),
      })}
    </Text>
  </Section>
);

// ============================================
// Payment Receipt Email Component
// ============================================

export const PaymentReceiptEmail = ({
  customerName,
  bookingNumber,
  tripName,
  paymentAmount,
  paymentMethod,
  totalAmount,
  paidAmount,
  outstandingAmount,
  paymentLink: _paymentLink,
  branding,
  language = DUTCH_EMAIL_LANGUAGE,
}: PaymentReceiptEmailProps) => (
  <EmailLayout
    previewText={language.translate('paymentReceipt.subject', { bookingNumber })}
    headerTitle={language.translate('paymentReceipt.headerTitle')}
    branding={branding}
    language={language}
  >
    <ReceiptIntro
      customerName={customerName}
      bookingNumber={bookingNumber}
      tripName={tripName}
      paymentAmount={paymentAmount}
      language={language}
    />
    <PaymentDetailsBox
      paymentAmount={paymentAmount}
      paymentMethod={paymentMethod}
      bookingNumber={bookingNumber}
      language={language}
    />
    <FinancialSummaryTable
      totalAmount={totalAmount}
      paidAmount={paidAmount}
      outstandingAmount={outstandingAmount}
      language={language}
    />
    <OutstandingBalanceMessage outstandingAmount={outstandingAmount} language={language} />
    <QuestionsNote branding={branding} language={language} />
  </EmailLayout>
);

// ============================================
// Styles
// ============================================

const baseStyles = {
  section: {
    padding: '0 0 20px 0',
  },
  paragraph: {
    fontSize: '16px',
    lineHeight: '24px',
    color: '#333333',
    margin: '0 0 16px 0',
  },
  boxRow: {
    backgroundColor: '#f9fafb',
    borderRadius: '8px',
    padding: '20px',
    marginBottom: '20px',
  },
  boxColumn: {
    padding: '0',
  },
  boxTitle: {
    fontSize: '18px',
    fontWeight: '700' as const,
    color: '#111827',
    margin: '0 0 16px 0',
  },
  boxText: {
    fontSize: '14px',
    lineHeight: '20px',
    color: '#4b5563',
    margin: '0 0 8px 0',
  },
  tableSection: {
    margin: '20px 0',
  },
  tableHeaderRow: {
    backgroundColor: '#f9fafb',
    padding: '12px 0',
  },
  tableHeaderText: {
    fontSize: '14px',
    fontWeight: '600' as const,
    color: '#374151',
    margin: '0',
  },
  tableHeaderTextRight: {
    fontSize: '14px',
    fontWeight: '600' as const,
    color: '#374151',
    margin: '0',
    textAlign: 'right' as const,
  },
  tableDivider: {
    borderColor: '#e5e7eb',
    margin: '0',
  },
  tableRow: {
    padding: '12px 0',
  },
  colLabel: {
    width: '70%',
    paddingRight: '16px',
  },
  colValue: {
    width: '30%',
    textAlign: 'right' as const,
  },
  tableCell: {
    fontSize: '14px',
    lineHeight: '20px',
    color: '#4b5563',
    margin: '0',
  },
  tableCellRight: {
    fontSize: '14px',
    lineHeight: '20px',
    color: '#4b5563',
    margin: '0',
    textAlign: 'right' as const,
  },
  tableCellBold: {
    fontSize: '16px',
    fontWeight: '700' as const,
    color: '#111827',
    margin: '0',
  },
  tableCellBoldRight: {
    fontSize: '16px',
    fontWeight: '700' as const,
    color: '#111827',
    margin: '0',
    textAlign: 'right' as const,
  },
  paidSection: {
    backgroundColor: '#f0fdf4',
    borderRadius: '8px',
    padding: '16px',
    margin: '20px 0',
  },
  paidText: {
    fontSize: '16px',
    fontWeight: '600' as const,
    color: '#166534',
    margin: '0',
    textAlign: 'center' as const,
  },
  footerNote: {
    fontSize: '14px',
    lineHeight: '20px',
    color: '#6b7280',
    margin: '0',
    fontStyle: 'italic' as const,
  },
};

export default PaymentReceiptEmail;
