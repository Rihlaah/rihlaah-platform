import * as React from 'react';

import { Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface GuideAddedEmailProps {
  firstName: string;
  organizationName: string;
  branding: EmailBranding; // Wordt intern overschreven naar Rihlaah stijl
}

// ============================================
// Guide Added Email Component
// ============================================

export const GuideAddedEmail = ({
  firstName,
  organizationName,
  branding: initialBranding, // We hernoemen de prop zodat we hem kunnen overschrijven
}: GuideAddedEmailProps) => {
  // 1. Bepaal de Site URL voor het logo (fallback naar localhost in dev)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  // 2. Forceer ALTIJD Rihlaah branding (systeembericht van Rihlaah)
  const finalBranding: EmailBranding = {
    ...initialBranding,
    companyName: 'Rihlaah',
    // Forceer het Rihlaah Logo (moet absolute URL zijn voor e-mail clients)
    logoUrl: `${siteUrl}/logos/r-logo.png`,
    // Forceer Rihlaah Oranje
    buttonColor: '#F4B201',
    headerBackgroundColor: '#F4B201',
  };

  const previewText = `Je bent toegevoegd als begeleider bij ${organizationName}`;

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Je bent toegevoegd als begeleider"
      branding={finalBranding}
      cta={{
        text: 'Inloggen op Dashboard',
        link: `${siteUrl}/login`,
      }}
    >
      {/* Introduction */}
      <Text style={styles.greeting}>Beste {firstName},</Text>

      <Text style={styles.paragraph}>
        De organization <strong>{organizationName}</strong> heeft je toegevoegd als begeleider op
        het Rihlaah platform.
      </Text>

      <Text style={styles.paragraph}>
        We hebben geconstateerd dat je al een Rihlaah-account hebt. Je hoeft geen nieuw account aan
        te maken.
      </Text>

      <Text style={styles.paragraph}>
        Je kunt met je bestaande inloggegevens inloggen om toegang te krijgen tot de omgeving van{' '}
        <strong>{organizationName}</strong>.
      </Text>

      {/* Help Section */}
      <Section style={styles.helpSection}>
        <Text style={styles.helpText}>
          Ben je je wachtwoord vergeten? Klik dan op &apos;Wachtwoord vergeten&apos; op de
          inlogpagina.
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

  helpSection: {
    marginTop: '32px',
    marginBottom: '24px',
  },

  helpText: {
    color: '#6B7280',
    fontSize: '14px',
    lineHeight: '22px',
    margin: '0',
  },
};

// ============================================
// Exports
// ============================================

export default GuideAddedEmail;
export type { GuideAddedEmailProps };
