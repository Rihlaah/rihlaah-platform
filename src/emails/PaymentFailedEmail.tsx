import * as React from 'react';

import { Section, Text } from '@react-email/components';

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
}

export const PaymentFailedEmail = ({
  customerName,
  bookingNumber,
  tripName,
  retryLink,
  branding,
}: PaymentFailedEmailProps) => (
  <EmailLayout
    previewText={`Betaling niet gelukt voor boeking ${bookingNumber}`}
    headerTitle="Betaling niet gelukt"
    branding={branding}
    cta={{ text: 'Opnieuw betalen', link: retryLink }}
  >
    <Section style={styles.section}>
      <Text style={styles.greeting}>Beste {customerName},</Text>
      <Text style={styles.paragraph}>
        De betaling voor boeking <strong>{bookingNumber}</strong> — reis <strong>{tripName}</strong>{' '}
        is niet gelukt. Uw boeking staat nog open.
      </Text>
      <Text style={styles.paragraph}>
        Klik op de knop hieronder om de betaling opnieuw te doen.
      </Text>
    </Section>
  </EmailLayout>
);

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
