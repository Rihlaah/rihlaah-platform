import * as React from 'react';

import { Column, Link, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { describeTripCountdown, tripCountdownOf } from '@/lib/email/time-until-trip';

import { ltr } from './EmailBidi';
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

  // Card #703: the recipient's language. The caller passes startDate,
  // outstandingBalance and deadline already written in it. Default: Dutch.
  language?: EmailLanguage;
}

// ============================================
// Sub-components
// ============================================

const OutstandingAmountBox = ({
  outstandingBalance,
  startDate,
  language,
}: {
  outstandingBalance: string;
  startDate: string;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.financialBox}>
      <Row style={styles.boxRow}>
        <Column style={styles.boxColumn}>
          <Text style={styles.boxTitle}>
            {language.translate('paymentReminder.outstandingTitle')}
          </Text>
          <Text style={styles.outstandingAmount}>{ltr(language, outstandingBalance)}</Text>
          <Text style={styles.boxSubtext}>
            {language.translate('paymentReminder.departureDate', { startDate })}
          </Text>
        </Column>
      </Row>
    </Section>
  );
};

const PaymentTermText = ({
  deadline,
  language,
}: {
  deadline?: string;
  language: EmailLanguage;
}) => (
  <Text style={baseStyles.paragraph}>
    {deadline
      ? language.translate('paymentReminder.payWithin', { deadline })
      : language.translate('paymentReminder.payAsap')}
  </Text>
);

const PaymentInstructions = ({
  deadline,
  paymentLink,
  language,
}: {
  deadline?: string;
  paymentLink?: string;
  language: EmailLanguage;
}) => (
  <Section style={baseStyles.section}>
    <PaymentTermText deadline={deadline} language={language} />
    <Text style={baseStyles.paragraph}>
      {paymentLink
        ? language.translate('paymentReminder.clickToPay')
        : language.translate('paymentReminder.contactToPay')}
    </Text>
  </Section>
);

const ContactHelpSection = ({
  branding,
  language,
}: {
  branding: EmailBranding;
  language: EmailLanguage;
}) => (
  <Section style={baseStyles.section}>
    <Text style={baseStyles.paragraph}>
      {language.translate.rich('paymentReminder.questions', {
        companyEmail: branding.companyEmail,
        companyPhone: branding.companyPhone,
        email: (chunks) => (
          <Link href={`mailto:${branding.companyEmail}`} style={baseStyles.link}>
            {ltr(language, chunks)}
          </Link>
        ),
        phone: (chunks) => (
          <Link href={`tel:${branding.companyPhone}`} style={baseStyles.link}>
            {ltr(language, chunks)}
          </Link>
        ),
      })}
    </Text>
  </Section>
);

const IntroSection = ({
  customerName,
  bookingNumber,
  tripName,
  startDateIso,
  language,
}: {
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDateIso: string;
  language: EmailLanguage;
}) => {
  const { translate } = language;
  const countdown = tripCountdownOf(startDateIso);
  return (
    <Section style={baseStyles.section}>
      <Text style={baseStyles.greeting}>
        {translate('paymentReminder.greeting', { customerName })}
      </Text>
      <Text style={baseStyles.paragraph}>
        {translate.rich('paymentReminder.departure', {
          when: countdown.unit === 'soon' ? 'soon' : 'later',
          timeUntilTrip: describeTripCountdown(countdown, translate),
          tripName,
          strong: (chunks) => <strong>{chunks}</strong>,
        })}
      </Text>
      <Text style={baseStyles.paragraph}>
        {translate.rich('paymentReminder.unpaid', {
          bookingNumber,
          code: (chunks) => <strong>{ltr(language, chunks)}</strong>,
        })}
      </Text>
    </Section>
  );
};

/** The subject line, also used as the preview text. */
export function paymentReminderSubject(
  tripName: string,
  startDateIso: string,
  language: EmailLanguage,
): string {
  const countdown = tripCountdownOf(startDateIso);
  return language.translate('paymentReminder.subject', {
    when: countdown.unit === 'soon' ? 'soon' : 'later',
    timeUntilTrip: describeTripCountdown(countdown, language.translate),
    tripName,
  });
}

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
  language = DUTCH_EMAIL_LANGUAGE,
}: PaymentReminderEmailProps) => {
  const { translate } = language;
  const tripDate = startDateIso ?? startDate;

  return (
    <EmailLayout
      previewText={paymentReminderSubject(tripName, tripDate, language)}
      headerTitle={translate('paymentReminder.headerTitle')}
      branding={branding}
      language={language}
      cta={
        paymentLink ? { text: translate('paymentReminder.payNow'), link: paymentLink } : undefined
      }
    >
      <IntroSection
        customerName={customerName}
        bookingNumber={bookingNumber}
        tripName={tripName}
        startDateIso={tripDate}
        language={language}
      />
      <OutstandingAmountBox
        outstandingBalance={outstandingBalance}
        startDate={startDate}
        language={language}
      />
      <PaymentInstructions deadline={deadline} paymentLink={paymentLink} language={language} />
      <ContactHelpSection branding={branding} language={language} />

      <Section style={baseStyles.section}>
        <Text style={baseStyles.closing}>
          {translate('paymentReminder.closing', { startDate })}
        </Text>
      </Section>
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
