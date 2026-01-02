import {
  Column,
  Hr,
  Link,
  Row,
  Section,
  Text,
} from '@react-email/components';
import * as React from 'react';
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
  
  // Financial
  outstandingBalance: string; // Already formatted as currency string
  
  // CTA
  paymentLink?: string; // Link naar dashboard/betaalpagina
  
  // Deadline
  deadline?: string; // Optional deadline (default: "48 uur")
  
  // Branding
  branding: EmailBranding;
}

// ============================================
// Payment Reminder Email Component
// ============================================

export const PaymentReminderEmail = ({
  customerName,
  bookingNumber,
  tripName,
  startDate,
  outstandingBalance,
  paymentLink,
  deadline = '48 uur', // Default voor cronjob compatibiliteit
  branding,
}: PaymentReminderEmailProps) => {
  // Bereken tijd tot vertrek dynamisch
  const calculateTimeUntilTrip = (startDateString: string): string => {
    try {
      const tripDate = new Date(startDateString);
      const today = new Date();
      
      // Reset tijd naar middernacht voor accurate dag-berekening
      today.setHours(0, 0, 0, 0);
      tripDate.setHours(0, 0, 0, 0);
      
      // Bereken verschil in milliseconden en converteer naar dagen
      const diffTime = tripDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      // Als het verschil negatief is (reis is al geweest), toon "binnenkort"
      if (diffDays < 0) {
        return 'binnenkort';
      }
      
      // Als minder dan 14 dagen, toon aantal dagen
      if (diffDays < 14) {
        if (diffDays === 1) {
          return '1 dag';
        }
        return `${diffDays} dagen`;
      }
      
      // Als 14 dagen of meer, toon aantal weken (afgerond)
      const weeks = Math.round(diffDays / 7);
      if (weeks === 1) {
        return '1 week';
      }
      return `${weeks} weken`;
    } catch (error) {
      // Fallback bij parse error
      console.error('Error calculating time until trip:', error);
      return 'binnenkort';
    }
  };

  const timeUntilTrip = calculateTimeUntilTrip(startDate);
  const previewText = `Betalingsherinnering: Je ${tripName} reis over ${timeUntilTrip}`;

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Betalingsherinnering"
      branding={branding}
    >
      {/* Introduction */}
      <Section style={styles.section}>
        <Text style={styles.greeting}>
          Beste {customerName},
        </Text>
        
        <Text style={styles.paragraph}>
          Over {timeUntilTrip} vertrekt je reis <strong>{tripName}</strong> in shaa Allah. We kijken er naar uit!
        </Text>

        <Text style={styles.paragraph}>
          We zien echter dat de betaling voor boeking <strong>{bookingNumber}</strong> nog niet volledig is voldaan.
        </Text>
      </Section>

      {/* Financial Summary Box */}
      <Section style={styles.financialBox}>
        <Row style={styles.boxRow}>
          <Column style={styles.boxColumn}>
            <Text style={styles.boxTitle}>Openstaand bedrag</Text>
            <Text style={styles.outstandingAmount}>
              {outstandingBalance}
            </Text>
            <Text style={styles.boxSubtext}>
              Vertrekdatum: {startDate}
            </Text>
          </Column>
        </Row>
      </Section>

      {/* Call to Action */}
      <Section style={styles.section}>
        <Text style={styles.paragraph}>
          Gelieve dit bedrag zo spoedig mogelijk, maar uiterlijk binnen {deadline}, te voldoen.
        </Text>

        {paymentLink ? (
          <Text style={styles.paragraph}>
            Je hebt eerder een betaallink per mail ontvangen, gebruik deze link om te betalen. Mocht je de betaallink kwijt zijn of liever contant willen betalen, neem dan contact met ons op om de de betaling in orde te maken.
          </Text>
        ) : (
          <Text style={styles.paragraph}>
            Neem contact met ons op om de betaling in orde te maken.
          </Text>
        )}
      </Section>

      {/* Help Section */}
      <Section style={styles.section}>
        <Text style={styles.paragraph}>
          Heb je vragen over deze betaling? Neem dan contact met ons op via{' '}
          <Link href={`mailto:${branding.companyEmail}`} style={styles.link}>
            {branding.companyEmail}
          </Link>
          {' '}of bel{' '}
          <Link href={`tel:${branding.companyPhone}`} style={styles.link}>
            {branding.companyPhone}
          </Link>.
        </Text>
      </Section>

      {/* Closing */}
      <Section style={styles.section}>
        <Text style={styles.closing}>
          We zien je graag op {startDate}!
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

