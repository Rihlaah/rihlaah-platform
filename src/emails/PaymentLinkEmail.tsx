import * as React from 'react';

import { Column, Row, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface PaymentLinkEmailProps {
  customerName: string;
  bookingNumber: string;
  tripName: string;
  amount: string; // Already formatted as currency string
  paymentLink: string;
  branding: EmailBranding;
}

// ============================================
// Sub-components
// ============================================

const AmountBox = ({ amount, tripName }: { amount: string; tripName: string }) => (
  <Section style={styles.financialBox}>
    <Row style={styles.boxRow}>
      <Column style={styles.boxColumn}>
        <Text style={styles.boxTitle}>Te betalen bedrag</Text>
        <Text style={styles.amount}>{amount}</Text>
        <Text style={styles.boxSubtext}>Reis: {tripName}</Text>
      </Column>
    </Row>
  </Section>
);

// ============================================
// Payment Link Email Component
// ============================================

export const PaymentLinkEmail = ({
  customerName,
  bookingNumber,
  tripName,
  amount,
  paymentLink,
  branding,
}: PaymentLinkEmailProps) => {
  const previewText = `Betaallink ontvangen voor je ${tripName} reis`;

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Betaallink"
      branding={branding}
      cta={{ text: 'Betaal nu', link: paymentLink }}
    >
      <Section style={styles.section}>
        <Text style={styles.greeting}>Beste {customerName},</Text>
        <Text style={styles.paragraph}>
          Hierbij ontvang je een betaallink voor boeking <strong>{bookingNumber}</strong> — reis{' '}
          <strong>{tripName}</strong>.
        </Text>
        <Text style={styles.paragraph}>Klik op de knop hieronder om direct te betalen.</Text>
      </Section>

      <AmountBox amount={amount} tripName={tripName} />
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
    margin: '0 0 16px 0',
  },
  financialBox: {
    margin: '20px 0',
  },
  boxRow: {
    backgroundColor: '#FEF3C7',
    borderLeft: '4px solid #F59E0B',
    borderRadius: '8px',
    padding: '24px',
    marginBottom: '20px',
  },
  boxColumn: {
    padding: '0',
  },
  boxTitle: {
    fontSize: '14px',
    fontWeight: '600' as const,
    color: '#92400E',
    margin: '0 0 8px 0',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.5px',
  },
  amount: {
    fontSize: '32px',
    fontWeight: '700' as const,
    color: '#92400E',
    margin: '0 0 8px 0',
  },
  boxSubtext: {
    fontSize: '14px',
    color: '#78350F',
    margin: '0',
  },
};

export default PaymentLinkEmail;
