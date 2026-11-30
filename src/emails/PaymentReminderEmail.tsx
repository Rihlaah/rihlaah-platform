import * as React from 'react';

import { Column, Link, Row, Section, Text } from '@react-email/components';

import { calculateTimeUntilTrip } from '@/lib/email/time-until-trip';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface PaymentReminderEmailProps {
  // Customer Info
  customerName: string;

  // Booking Details
  bookingNumber: string;
  tripName: string;
  startDate: string;
  startDateIso?: string;

  // Financial
  outstandingBalance: string; // Already formatted as currency string

  // CTA
  paymentLink?: string; // Link naar dashboard/betaalpagina

  // Deadline: the term the organiser chose for a manual reminder. The
  // automatic reminder passes none and asks to pay as soon as possible.
  deadline?: string;

  // Branding
  branding: EmailBranding;
}

// ============================================
// Sub-components
// ============================================

const OutstandingAmountBox = ({
  outstandingBalance,
  startDate,
}: {
  outstandingBalance: string;
  startDate: string;
}) => (
  <Section style={styles.financialBox}>
    <Row style={styles.boxRow}>
      <Column style={styles.boxColumn}>
        <Text style={styles.boxTitle}>Openstaand bedrag</Text>
        <Text style={styles.outstandingAmount}>{outstandingBalance}</Text>
        <Text style={styles.boxSubtext}>Vertrekdatum: {startDate}</Text>
      </Column>
    </Row>
  </Section>
);

const PaymentTermText = ({ deadline }: { deadline?: string }) =>
  deadline ? (
    <Text style={styles.paragraph}>
      Gelieve dit bedrag zo spoedig mogelijk, maar uiterlijk binnen {deadline}, te voldoen.
    </Text>
  ) : (
    <Text style={styles.paragraph}>Gelieve dit bedrag zo spoedig mogelijk te voldoen.</Text>
  );

const PaymentInstructions = ({
  deadline,
  paymentLink,
}: {
  deadline?: string;
  paymentLink?: string;
}) => (
  <Section style={styles.section}>
    <PaymentTermText deadline={deadline} />
    {paymentLink ? (
      <Text style={styles.paragraph}>Klik op de knop hieronder om direct te betalen.</Text>
    ) : (
      <Text style={styles.paragraph}>Neem contact met ons op om de betaling in orde te maken.</Text>
    )}
  </Section>
);

const ContactHelpSection = ({
  companyEmail,
  companyPhone,
}: {
  companyEmail: string;
  companyPhone: string;
}) => (
  <Section style={styles.section}>
    <Text style={styles.paragraph}>
      Heb je vragen over deze betaling? Neem dan contact met ons op via{' '}
      <Link href={`mailto:${companyEmail}`} style={styles.link}>
        {companyEmail}
      </Link>{' '}
      of bel{' '}
      <Link href={`tel:${companyPhone}`} style={styles.link}>
        {companyPhone}
      </Link>
      .
    </Text>
  </Section>
);

// ============================================
// Payment Reminder Email Component
// ============================================

export const PaymentReminderEmail = ({
  customerName,
  bookingNumber,
  tripName,
  startDate,
  startDateIso,
  outstandingBalance,
  paymentLink,
  deadline,
  branding,
}: PaymentReminderEmailProps) => {
  const timeUntilTrip = calculateTimeUntilTrip(startDateIso ?? startDate);
  const previewText = `Betalingsherinnering: Je ${tripName} reis over ${timeUntilTrip}`;

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Betalingsherinnering"
      branding={branding}
      cta={paymentLink ? { text: 'Betaal nu', link: paymentLink } : undefined}
    >
      <Section style={styles.section}>
        <Text style={styles.greeting}>Beste {customerName},</Text>
        <Text style={styles.paragraph}>
          Over {timeUntilTrip} vertrekt je reis <strong>{tripName}</strong> in shaa Allah. We kijken
          er naar uit!
        </Text>
        <Text style={styles.paragraph}>
          We zien echter dat de betaling voor boeking <strong>{bookingNumber}</strong> nog niet
          volledig is voldaan.
        </Text>
      </Section>

      <OutstandingAmountBox outstandingBalance={outstandingBalance} startDate={startDate} />
      <PaymentInstructions deadline={deadline} paymentLink={paymentLink} />
      <ContactHelpSection
        companyEmail={branding.companyEmail}
        companyPhone={branding.companyPhone}
      />

      <Section style={styles.section}>
        <Text style={styles.closing}>We zien je graag op {startDate}!</Text>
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
    backgroundColor: '#FEF3C7', // yellow-100
    borderLeft: '4px solid #F59E0B', // yellow-500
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
    color: '#92400E', // yellow-800
    margin: '0 0 8px 0',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.5px',
  },
  outstandingAmount: {
    fontSize: '32px',
    fontWeight: '700' as const,
    color: '#92400E', // yellow-800
    margin: '0 0 8px 0',
  },
  boxSubtext: {
    fontSize: '14px',
    color: '#78350F', // yellow-900
    margin: '0',
  },
  link: {
    color: '#2563EB', // blue-600
    textDecoration: 'underline',
  },
  closing: {
    color: '#1F2937',
    fontSize: '16px',
    lineHeight: '26px',
    margin: '0',
    fontWeight: '600' as const,
  },
};

export default PaymentReminderEmail;
