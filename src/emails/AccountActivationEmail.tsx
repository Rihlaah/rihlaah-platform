import * as React from 'react';

import { Link, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface AccountActivationEmailProps {
  firstName: string;
  tripName?: string; // Optional: for organizers, this will be undefined
  activationLink: string;
  branding: EmailBranding;
}

// ============================================
// Account Activation Email Component
// ============================================

export const AccountActivationEmail = ({
  firstName,
  tripName,
  activationLink,
  branding: initialBranding, // We hernoemen de prop zodat we hem kunnen aanpassen
}: AccountActivationEmailProps) => {
  // 1. Bepaal de Site URL voor het logo (fallback naar localhost in dev)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  // 2. Als er GEEN tripName is, is het een organisator. Forceer Rihlaah branding.
  const isOrganizer = !tripName;

  const finalBranding: EmailBranding = isOrganizer
    ? {
        ...initialBranding,
        companyName: 'Rihlaah',
        // Forceer het Rihlaah Logo (moet absolute URL zijn voor e-mail clients)
        logoUrl: `${siteUrl}/logos/r-logo.png`,
        // Forceer Rihlaah Oranje
        buttonColor: '#F4B201',
        headerBackgroundColor: '#F4B201',
      }
    : initialBranding;

  const previewText = tripName
    ? `Activeer je account voor ${tripName}`
    : 'Activeer je Rihlaah account';

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Activeer je account"
      branding={finalBranding}
      cta={{
        text: 'Activeer mijn account',
        link: activationLink,
      }}
    >
      {/* Introduction */}
      <Text style={styles.greeting}>Beste {firstName},</Text>

      <Text style={styles.paragraph}>
        {tripName ? (
          <>
            Je reisschema voor <strong>{tripName}</strong> is nu beschikbaar! We hebben een
            persoonlijk account voor je aangemaakt zodat je toegang hebt tot alle informatie over je
            reis.
          </>
        ) : (
          <>
            Je account voor <strong>Rihlaah</strong> is nu beschikbaar! We hebben een persoonlijk
            account voor je aangemaakt zodat je toegang hebt tot het platform.
          </>
        )}
      </Text>

      {/* Activation Instructions */}
      <Section style={styles.instructionSection}>
        <Text style={styles.paragraph}>
          Klik op de knop hieronder om je account te activeren en een wachtwoord in te stellen.
        </Text>

        <Text style={styles.fallbackLink}>
          Of kopieer deze link in je browser:{' '}
          <Link href={activationLink} style={{ ...styles.link, color: finalBranding.buttonColor }}>
            {activationLink}
          </Link>
        </Text>
      </Section>

      {/* What you can do after activation */}
      <Section style={styles.featuresSection}>
        <Text style={styles.sectionTitle}>Na activatie kun je:</Text>
        {tripName ? (
          <>
            <Text style={styles.listItem}>• Je reisschema bekijken</Text>
            <Text style={styles.listItem}>• Belangrijke documenten downloaden</Text>
            <Text style={styles.listItem}>• Reisinformatie en updates ontvangen</Text>
            <Text style={styles.listItem}>• Contact opnemen met je reisorganisatie</Text>
          </>
        ) : (
          <>
            <Text style={styles.listItem}>• Rihlaah platform gebruiken</Text>
            <Text style={styles.listItem}>• Reizen en boekingen beheren</Text>
            <Text style={styles.listItem}>• Pelgrims en organisatoren beheren</Text>
            <Text style={styles.listItem}>• Rapportages en statistieken bekijken</Text>
          </>
        )}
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

  instructionSection: {
    marginBottom: '32px',
  },

  fallbackLink: {
    color: '#6B7280',
    fontSize: '14px',
    lineHeight: '22px',
    margin: '16px 0 0 0',
    wordBreak: 'break-all' as const,
  },

  link: {
    color: '#2563EB',
    textDecoration: 'underline',
  },

  featuresSection: {
    marginBottom: '24px',
  },

  sectionTitle: {
    color: '#1F2937',
    fontSize: '18px',
    fontWeight: '700' as const,
    margin: '0 0 16px 0',
  },

  listItem: {
    color: '#4B5563',
    fontSize: '14px',
    lineHeight: '24px',
    margin: '0 0 8px 0',
  },
};

// ============================================
// Exports
// ============================================

export default AccountActivationEmail;
export type { AccountActivationEmailProps };
