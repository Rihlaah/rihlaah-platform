import * as React from 'react';

import { Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

export interface RefundNoticeEmailProps {
  customerName: string;
  bookingNumber: string;
  onlineAmount: number;
  cashAmount: number;
  branding: EmailBranding;
}

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);

export const RefundNoticeEmail = ({
  customerName,
  bookingNumber,
  onlineAmount,
  cashAmount,
  branding,
}: RefundNoticeEmailProps) => (
  <EmailLayout
    previewText={`Terugbetaling voor je boeking ${bookingNumber}`}
    headerTitle="Terugbetaling"
    branding={branding}
  >
    <Text style={styles.paragraph}>Beste {customerName},</Text>
    <Text style={styles.paragraph}>
      Over je boeking <strong>{bookingNumber}</strong>:
    </Text>
    <Section>
      {onlineAmount > 0 && (
        <Text style={styles.paragraph}>
          De terugbetaling van <strong>{formatCurrency(onlineAmount)}</strong> is in gang gezet. Het
          kan enkele werkdagen duren voordat het bedrag op je rekening staat.
        </Text>
      )}
      {cashAmount > 0 && (
        <Text style={styles.paragraph}>
          <strong>{formatCurrency(cashAmount)}</strong> wordt contant/per overboeking terugbetaald
          door {branding.companyName}.
        </Text>
      )}
    </Section>
  </EmailLayout>
);

const styles = {
  paragraph: { color: '#4B5563', fontSize: '16px', lineHeight: '26px', margin: '0 0 16px 0' },
};
