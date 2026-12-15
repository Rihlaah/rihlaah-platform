import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { paymentFailedSubject } from '@/lib/email/payment-email-subjects';

import { richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// The booker's payment-failed mail (card #456, PLAT-233): the online payment
// did not go through, the booking is still open, and the button leads back
// to the booking's retry page.

interface PaymentFailedEmailProps {
  customerName: string;
  bookingNumber: string;
  tripName: string;
  retryLink: string;
  branding: EmailBranding;
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

export const PaymentFailedEmail = ({
  customerName,
  bookingNumber,
  tripName,
  retryLink,
  branding,
  language = DUTCH_EMAIL_LANGUAGE,
}: PaymentFailedEmailProps) => {
  const { translate } = language;
  return (
    <EmailLayout
      previewText={paymentFailedSubject(bookingNumber, language)}
      headerTitle={translate('paymentFailed.headerTitle')}
      branding={branding}
      language={language}
      cta={{ text: translate('paymentFailed.retryButton'), link: retryLink }}
    >
      <Section style={styles.section}>
        <Text style={styles.greeting}>{translate('common.greeting', { name: customerName })}</Text>
        <Text style={styles.paragraph}>
          {translate.rich('paymentFailed.failed', {
            bookingNumber,
            tripName,
            ...richTagsFor(language),
          })}
        </Text>
        <Text style={styles.paragraph}>{translate('paymentFailed.retry')}</Text>
      </Section>
    </EmailLayout>
  );
};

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
};

export default PaymentFailedEmail;
