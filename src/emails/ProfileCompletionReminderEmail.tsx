import * as React from 'react';

import { Link, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface ProfileCompletionReminderEmailProps {
  // Customer Info
  customerName: string;
  bookingNumber: string;

  // Completion Link
  completionLink: string;

  // Urgency Info
  expiresInHours: number; // Hours until token expires

  // Branding
  branding: EmailBranding;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Determine email subject and visual title based on hours until expiration
 */
// We exporteren deze functie zodat de Edge Function hem ook kan gebruiken voor de Subject Line
export const getUrgencyInfo = (
  expiresInHours: number,
  bookingNumber: string,
): { subject: string; headerTitle: string; urgencyText: string; isUrgent: boolean } => {
  if (expiresInHours < 24) {
    return {
      subject: 'Urgent: We hebben je gegevens nodig voor je boeking!', // Inbox onderwerp
      headerTitle: 'Urgent: Nog minder dan 24 uur', // Mail titel (beige blok)
      urgencyText: 'Nog minder dan 24 uur',
      isUrgent: true,
    };
  } else if (expiresInHours < 48) {
    return {
      subject: 'Actie vereist: Link verloopt binnen 2 dagen', // Inbox onderwerp
      headerTitle: 'Actie vereist', // Mail titel (beige blok)
      urgencyText: 'Link verloopt binnen 2 dagen',
      isUrgent: true,
    };
  } else {
    return {
      // Dit is het onderwerp voor in de inbox (Gmail/Outlook lijst):
      subject: `Herinnering: We hebben je gegevens nodig voor boeking ${bookingNumber}`,

      // Dit is de titel IN de mail zelf (het beige blok):
      headerTitle: 'Herinnering',

      urgencyText:
        'Om alles goed en op tijd voor je te kunnen voorbereiden, zouden we het fijn vinden als je dit zo snel mogelijk kunt aanvullen',
      isUrgent: false,
    };
  }
};

// ============================================
// Profile Completion Reminder Email Component
// ============================================

// ============================================
// Sub-components
// ============================================

const UrgencyMessage = ({ urgencyInfo }: { urgencyInfo: ReturnType<typeof getUrgencyInfo> }) => {
  if (urgencyInfo.isUrgent) {
    return (
      <Section style={styles.urgentBox}>
        <Text style={styles.urgentText}>⚠️ {urgencyInfo.urgencyText}</Text>
      </Section>
    );
  }

  return <Text style={styles.paragraph}>{urgencyInfo.urgencyText}.</Text>;
};

const CompletionChecklist = () => (
  <Section style={styles.section}>
    <Text style={styles.sectionTitle}>Wat moet je nog invullen?</Text>
    <Text style={styles.listItem}>• Persoonsgegevens aanvullen</Text>
    <Text style={styles.listItem}>• Paspoorten uploaden</Text>
    <Text style={styles.listItem}>• Kamertype voor iedere pelgrim selecteren</Text>
  </Section>
);

const ExpirationWarning = ({ expiresInHours }: { expiresInHours: number }) => (
  <Section style={styles.warningSection}>
    <Text style={styles.warningText}>
      Let op: Deze link verloopt binnen {Math.ceil(expiresInHours)} uur. Vul je gegevens zo snel
      mogelijk in, zodat wij tijdig je reis kunnen voorbereiden.
    </Text>
  </Section>
);

const ProfileContactHelpSection = ({
  companyEmail,
  companyPhone,
}: {
  companyEmail: string;
  companyPhone: string;
}) => (
  <Section style={styles.section}>
    <Text style={styles.paragraph}>
      Heb je vragen of loop je tegen problemen aan? Neem dan contact met ons op via{' '}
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
// Profile Completion Reminder Email Component
// ============================================

export const ProfileCompletionReminderEmail = ({
  customerName,
  bookingNumber,
  completionLink,
  expiresInHours,
  branding,
}: ProfileCompletionReminderEmailProps) => {
  const urgencyInfo = getUrgencyInfo(expiresInHours, bookingNumber);

  const previewText = urgencyInfo.isUrgent
    ? `URGENT: Je link verloopt binnen ${Math.ceil(expiresInHours)} uur`
    : `Herinnering: Vul je gegevens in voor je boeking ${bookingNumber}`;

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle={urgencyInfo.headerTitle}
      branding={branding}
      cta={{ text: 'Gegevens invullen', link: completionLink }}
    >
      <Section style={styles.section}>
        <Text style={styles.greeting}>Beste {customerName},</Text>
        <Text style={styles.paragraph}>Wil je je profielgegevens nog even aanvullen?</Text>
        <UrgencyMessage urgencyInfo={urgencyInfo} />
      </Section>

      <CompletionChecklist />

      <Section style={styles.section}>
        <Text style={styles.paragraph}>
          Klik op de knop hieronder om direct naar het invulformulier te gaan.
        </Text>
      </Section>

      {urgencyInfo.isUrgent && <ExpirationWarning expiresInHours={expiresInHours} />}

      <ProfileContactHelpSection
        companyEmail={branding.companyEmail}
        companyPhone={branding.companyPhone}
      />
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
  urgentBox: {
    backgroundColor: '#FEF3C7', // yellow-100
    borderLeft: '4px solid #F59E0B', // yellow-500
    borderRadius: '4px',
    padding: '16px',
    margin: '20px 0',
  },
  urgentText: {
    color: '#92400E', // yellow-800
    fontSize: '16px',
    fontWeight: '600' as const,
    margin: '0',
  },
  sectionTitle: {
    color: '#1F2937',
    fontSize: '18px',
    fontWeight: '700' as const,
    margin: '0 0 16px 0',
  },
  listItem: {
    color: '#4B5563',
    fontSize: '16px',
    lineHeight: '24px',
    margin: '0 0 8px 0',
    paddingLeft: '8px',
  },
  warningSection: {
    backgroundColor: '#FEE2E2', // red-100
    borderLeft: '4px solid #EF4444', // red-500
    borderRadius: '4px',
    padding: '16px',
    margin: '20px 0',
  },
  warningText: {
    color: '#991B1B', // red-800
    fontSize: '14px',
    lineHeight: '20px',
    margin: '0',
    fontWeight: '600' as const,
  },
  link: {
    color: '#2563EB', // blue-600
    textDecoration: 'underline',
  },
};

export default ProfileCompletionReminderEmail;
