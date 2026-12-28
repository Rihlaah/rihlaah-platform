import * as React from 'react';

import { Column, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { ltr, richTagsFor } from './EmailBidi';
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
  // Card #703: the recipient's language. The sender passes `amount` already
  // written in it. Default: Dutch.
  language?: EmailLanguage;
}

// ============================================
// Sub-components
// ============================================

const AmountBox = ({
  amount,
  tripName,
  language,
}: {
  amount: string;
  tripName: string;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.financialBox}>
      <Row style={styles.boxRow}>
        <Column style={styles.boxColumn}>
          <Text style={styles.boxTitle}>{language.translate('paymentLink.amountTitle')}</Text>
          <Text style={styles.amount}>{ltr(language, amount)}</Text>
          <Text style={styles.boxSubtext}>
            {language.translate.rich('paymentLink.trip', { tripName, ...richTagsFor(language) })}
          </Text>
        </Column>
      </Row>
    </Section>
  );
};

/** The subject line of the payment link mail. */
export function paymentLinkSubject(tripName: string, language: EmailLanguage): string {
  return language.translate('paymentLink.subject', { tripName });
}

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
  language = DUTCH_EMAIL_LANGUAGE,
}: PaymentLinkEmailProps) => {
  const { translate } = language;

  return (
    <EmailLayout
      previewText={translate('paymentLink.preview', { tripName })}
      headerTitle={translate('paymentLink.headerTitle')}
      branding={branding}
      language={language}
      cta={{ text: translate('paymentLink.payNow'), link: paymentLink }}
    >
      <Section style={baseStyles.section}>
        <Text style={baseStyles.greeting}>
          {translate('common.greeting', { name: customerName })}
        </Text>
        <Text style={baseStyles.paragraph}>
          {translate.rich('paymentLink.intro', {
            bookingNumber,
            tripName,
            ...richTagsFor(language),
          })}
        </Text>
        <Text style={baseStyles.paragraph}>{translate('paymentLink.clickToPay')}</Text>
      </Section>

      <AmountBox amount={amount} tripName={tripName} language={language} />
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const baseStyles = {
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
