import * as React from 'react';

import { Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface RefundDetails {
  total: number;
  stripe: number;
  cash: number;
  pending?: boolean;
}

interface BookingCancellationEmailProps {
  customerName: string;
  bookingNumber: string;
  refundDetails: RefundDetails;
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

// ============================================
// Sub-Components
// ============================================

const NoRefundMessage = () => (
  <Text style={styles.paragraph}>
    Er is geen terugbetaling van toepassing voor deze annulering.
  </Text>
);

const PendingOnlineRefundSentence = ({ amount }: { amount: number }) => (
  <>
    Het bedrag van <strong>{formatCurrency(amount)}</strong> is aangevraagd bij de betaalprovider en
    wordt binnen enkele werkdagen op uw rekening bijgeschreven.
  </>
);

const OnlineOnlyRefundMessage = ({ amount, pending }: { amount: number; pending: boolean }) => (
  <Text style={styles.paragraph}>
    {pending ? (
      <PendingOnlineRefundSentence amount={amount} />
    ) : (
      <>
        Het bedrag van <strong>{formatCurrency(amount)}</strong> is teruggestort op uw rekening. Dit
        staat binnen enkele werkdagen op uw rekening.
      </>
    )}
  </Text>
);

const CashOnlyRefundMessage = ({ amount }: { amount: number }) => (
  <Text style={styles.paragraph}>
    Er vindt een terugbetaling van <strong>{formatCurrency(amount)}</strong> plaats. Omdat u contant
    heeft betaald, verzoeken wij u contact op te nemen om een afspraak te maken voor het ophalen van
    het bedrag.
  </Text>
);

const MixedRefundMessage = ({ total, stripe, cash, pending }: RefundDetails) => (
  <>
    <Text style={styles.paragraph}>
      Er vindt een terugbetaling plaats van in totaal <strong>{formatCurrency(total)}</strong>:
    </Text>
    <Text style={styles.listItem}>
      •{' '}
      {pending ? (
        <PendingOnlineRefundSentence amount={stripe} />
      ) : (
        <>
          <strong>{formatCurrency(stripe)}</strong> wordt teruggestort op uw rekening (binnen enkele
          werkdagen zichtbaar)
        </>
      )}
    </Text>
    <Text style={styles.listItem}>
      • <strong>{formatCurrency(cash)}</strong> dient contant te worden opgehaald. Wij verzoeken u
      contact met ons op te nemen om een afspraak te maken.
    </Text>
  </>
);

const RefundSection = ({ refundDetails }: { refundDetails: RefundDetails }) => (
  <Section style={styles.refundSection}>{getRefundContent(refundDetails)}</Section>
);

const getRefundContent = (refundDetails: RefundDetails): React.ReactNode => {
  const { total, stripe, cash, pending = false } = refundDetails;

  if (total === 0) {
    return <NoRefundMessage />;
  }
  if (stripe > 0 && cash === 0) {
    return <OnlineOnlyRefundMessage amount={stripe} pending={pending} />;
  }
  if (cash > 0 && stripe === 0) {
    return <CashOnlyRefundMessage amount={cash} />;
  }
  if (stripe > 0 && cash > 0) {
    return <MixedRefundMessage {...refundDetails} />;
  }
  return null;
};

// ============================================
// Booking Cancellation Email Component
// ============================================

export const BookingCancellationEmail = ({
  customerName,
  bookingNumber,
  refundDetails,
  branding,
}: BookingCancellationEmailProps) => {
  const previewText = `Uw boeking ${bookingNumber} is geannuleerd`;

  return (
    <EmailLayout previewText={previewText} headerTitle="Boeking geannuleerd" branding={branding}>
      <Text style={styles.greeting}>Beste {customerName},</Text>
      <Text style={styles.paragraph}>
        Uw boeking <strong>{bookingNumber}</strong> is geannuleerd.
      </Text>
      <RefundSection refundDetails={refundDetails} />
      <Section style={styles.infoSection}>
        <Text style={styles.paragraph}>
          Heeft u vragen over deze annulering? Neem gerust contact met ons op via{' '}
          <a href={`mailto:${branding.companyEmail}`} style={styles.link}>
            {branding.companyEmail}
          </a>
          {branding.companyPhone && <> of bel ons op {branding.companyPhone}</>}.
        </Text>
      </Section>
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

  refundSection: {
    marginBottom: '32px',
  },

  listItem: {
    color: '#4B5563',
    fontSize: '16px',
    lineHeight: '26px',
    margin: '0 0 12px 0',
    paddingLeft: '8px',
  },

  infoSection: {
    marginBottom: '24px',
  },

  link: {
    color: '#2563EB',
    textDecoration: 'underline',
  },
};

// ============================================
// Exports
// ============================================

export default BookingCancellationEmail;
export type { BookingCancellationEmailProps, RefundDetails };
