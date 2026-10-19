import * as React from 'react';

import { Column, Hr, Row, Section, Text } from '@react-email/components';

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
}

// ============================================
// Helper Functions
// ============================================

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
};

export const formatPaymentMethod = (method: string): string => {
  const methodMap: Record<string, string> = {
    online: 'Online betalen',
    cash: 'Contant',
    contant: 'Contant',
    ideal: 'iDEAL',
    bancontact: 'Bancontact',
    credit_card: 'Creditcard',
    creditcard: 'Creditcard',
    card: 'Creditcard',
  };

  return methodMap[method.toLowerCase()] || method.charAt(0).toUpperCase() + method.slice(1);
};

// ============================================
// Sub-components
// ============================================

const PaymentDetailsBox = ({
  paymentAmount,
  paymentMethod,
  bookingNumber,
}: {
  paymentAmount: number;
  paymentMethod: string;
  bookingNumber: string;
}) => (
  <Section style={styles.section}>
    <Row style={styles.boxRow}>
      <Column style={styles.boxColumn}>
        <Text style={styles.boxTitle}>Betalingsdetails</Text>
        <Text style={styles.boxText}>
          <strong>Bedrag:</strong> {formatCurrency(paymentAmount)}
        </Text>
        <Text style={styles.boxText}>
          <strong>Betaalmethode:</strong> {formatPaymentMethod(paymentMethod)}
        </Text>
        <Text style={styles.boxText}>
          <strong>Boekingsnummer:</strong> {bookingNumber}
        </Text>
      </Column>
    </Row>
  </Section>
);

const FinancialSummaryTable = ({
  totalAmount,
  paidAmount,
  outstandingAmount,
}: {
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
}) => (
  <Section style={styles.tableSection}>
    <Row style={styles.tableHeaderRow}>
      <Column style={styles.colLabel}>
        <Text style={styles.tableHeaderText}>Omschrijving</Text>
      </Column>
      <Column style={styles.colValue}>
        <Text style={styles.tableHeaderTextRight}>Bedrag</Text>
      </Column>
    </Row>
    <Hr style={styles.tableDivider} />
    <Row style={styles.tableRow}>
      <Column style={styles.colLabel}>
        <Text style={styles.tableCell}>Totale boekingsbedrag</Text>
      </Column>
      <Column style={styles.colValue}>
        <Text style={styles.tableCellRight}>{formatCurrency(totalAmount)}</Text>
      </Column>
    </Row>
    <Row style={styles.tableRow}>
      <Column style={styles.colLabel}>
        <Text style={styles.tableCell}>Reeds voldaan</Text>
      </Column>
      <Column style={styles.colValue}>
        <Text style={styles.tableCellRight}>{formatCurrency(paidAmount)}</Text>
      </Column>
    </Row>
    <Hr style={styles.tableDivider} />
    <Row style={styles.tableRow}>
      <Column style={styles.colLabel}>
        <Text style={styles.tableCellBold}>Nog te betalen</Text>
      </Column>
      <Column style={styles.colValue}>
        <Text style={styles.tableCellBoldRight}>
          {outstandingAmount > 0 ? formatCurrency(outstandingAmount) : '€ 0,00'}
        </Text>
      </Column>
    </Row>
  </Section>
);

const OutstandingBalanceMessage = ({ outstandingAmount }: { outstandingAmount: number }) => {
  if (outstandingAmount > 0) {
    return (
      <Section style={styles.section}>
        <Text style={styles.paragraph}>
          Er staat nog een bedrag van {formatCurrency(outstandingAmount)} open. Neem contact met ons
          op om de betaling hiervan in orde te maken.
        </Text>
      </Section>
    );
  }

  return (
    <Section style={styles.paidSection}>
      <Row>
        <Column>
          <Text style={styles.paidText}>✓ Alles voldaan</Text>
        </Column>
      </Row>
    </Section>
  );
};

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
}: PaymentReceiptEmailProps) => {
  const previewText = `Betaling ontvangen voor boeking ${bookingNumber}`;

  return (
    <EmailLayout previewText={previewText} headerTitle="Betaling ontvangen" branding={branding}>
      <Section style={styles.section}>
        <Text style={styles.paragraph}>Beste {customerName},</Text>
        <Text style={styles.paragraph}>
          We hebben uw betaling van {formatCurrency(paymentAmount)} ontvangen voor boeking{' '}
          <strong>{bookingNumber}</strong> ({tripName}).
        </Text>
        <Text style={styles.paragraph}>Hieronder vindt u een overzicht van uw betalingen.</Text>
      </Section>

      <PaymentDetailsBox
        paymentAmount={paymentAmount}
        paymentMethod={paymentMethod}
        bookingNumber={bookingNumber}
      />
      <FinancialSummaryTable
        totalAmount={totalAmount}
        paidAmount={paidAmount}
        outstandingAmount={outstandingAmount}
      />
      <OutstandingBalanceMessage outstandingAmount={outstandingAmount} />

      <Section style={styles.section}>
        <Text style={styles.footerNote}>
          Heeft u vragen over deze betaling? Neem dan contact met ons op via {branding.companyEmail}{' '}
          of {branding.companyPhone}.
        </Text>
      </Section>
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const styles = {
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
