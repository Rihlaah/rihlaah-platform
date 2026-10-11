import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { AppDownloadBadges } from './AppDownloadBadges';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface AccountActivationReminderEmailProps {
  firstName: string;
  tripName: string;
  loginLink: string;
  daysUntilTrip: number;
  branding: EmailBranding;
}

// ============================================
// Sub-components
// ============================================

const UrgencyMessage = ({
  tripName,
  daysUntilTrip,
}: {
  tripName: string;
  daysUntilTrip: number;
}) => {
  if (daysUntilTrip <= 0) {
    return (
      <Text style={styles.paragraph}>
        Je reis <strong>{tripName}</strong> begint vandaag! Log nu in om begeleiding en realtime
        updates te ontvangen.
      </Text>
    );
  }
  if (daysUntilTrip === 1) {
    return (
      <Text style={styles.paragraph}>
        Je reis <strong>{tripName}</strong> begint morgen. Log vandaag nog in zodat je begeleiding
        en updates kunt ontvangen tijdens je reis.
      </Text>
    );
  }
  return (
    <Text style={styles.paragraph}>
      Je reis <strong>{tripName}</strong> begint over <strong>{daysUntilTrip} dagen</strong>. We
      zien dat je nog niet bent ingelogd in de app. Log in zodat je niets mist.
    </Text>
  );
};

const WhyLoginSection = () => (
  <Section style={styles.reasonsSection}>
    <Text style={styles.reasonsTitle}>Waarom inloggen belangrijk is:</Text>
    <Text style={styles.listItem}>• Ontvang realtime updates over je reis</Text>
    <Text style={styles.listItem}>• Bekijk je reisschema en belangrijke documenten</Text>
    <Text style={styles.listItem}>• Blijf in contact met je reisbegeleider</Text>
    <Text style={styles.listItem}>• Ontvang begeleiding onderweg</Text>
  </Section>
);

// ============================================
// Account Activation Reminder Email Component
// ============================================

export const AccountActivationReminderEmail = ({
  firstName,
  tripName,
  loginLink,
  daysUntilTrip,
  branding,
}: AccountActivationReminderEmailProps) => {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const previewText =
    daysUntilTrip <= 1
      ? `Log in voor je ${tripName} reis — je vertrekt ${daysUntilTrip === 0 ? 'vandaag' : 'morgen'}!`
      : `Log in voor je ${tripName} reis — nog ${daysUntilTrip} dagen`;

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Log in voor je reis"
      branding={branding}
      cta={{ text: 'Inloggen', link: loginLink }}
    >
      <Section style={styles.section}>
        <Text style={styles.greeting}>Beste {firstName},</Text>
        <UrgencyMessage tripName={tripName} daysUntilTrip={daysUntilTrip} />
      </Section>

      <AppDownloadBadges siteUrl={siteUrl} title="Heb je de Rihlaah app al gedownload?" />

      <WhyLoginSection />

      <Section style={styles.section}>
        <Text style={styles.paragraph}>
          Gebruik de knop hieronder om direct in te loggen met het e-mailadres waarop je deze mail
          hebt ontvangen.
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
  reasonsSection: {
    backgroundColor: '#F0FDF4',
    borderLeft: '4px solid #16A34A',
    borderRadius: '8px',
    padding: '20px 24px',
    margin: '0 0 24px 0',
  },
  reasonsTitle: {
    color: '#15803D',
    fontSize: '14px',
    fontWeight: '600' as const,
    margin: '0 0 12px 0',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.5px',
  },
  listItem: {
    color: '#166534',
    fontSize: '14px',
    lineHeight: '24px',
    margin: '0 0 6px 0',
  },
};

export default AccountActivationReminderEmail;
