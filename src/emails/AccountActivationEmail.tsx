import * as React from 'react';

import { Link, Section, Text } from '@react-email/components';

import { AppDownloadBadges, resolveEmailAssetsBaseUrl } from './AppDownloadBadges';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface AccountActivationEmailProps {
  firstName: string;
  tripName?: string; // Optional: may be unknown for organizers or when no trip is linked yet
  tripStartDate?: string; // Pre-formatted (nl-NL) display date, e.g. "12 maart 2026"
  tripEndDate?: string; // Pre-formatted (nl-NL) display date
  activationLink: string;
  branding: EmailBranding;
  // Explicit audience switch. When omitted, the audience is inferred from
  // `tripName` for backwards compatibility with the organizer and guide
  // senders, which never pass a tripName. Pilgrim senders should always
  // pass `isOrganizer: false` explicitly so a pilgrim without trip data yet
  // still gets their own organization's branding instead of the generic
  // Rihlaah fallback.
  isOrganizer?: boolean;
}

// ============================================
// Helper Functions
// ============================================

const resolveIsOrganizer = (explicit: boolean | undefined, tripName: string | undefined) =>
  explicit ?? !tripName;

const buildTripPeriodText = (tripStartDate?: string, tripEndDate?: string): string => {
  if (!tripStartDate || !tripEndDate) {
    return '';
  }
  return ` (van ${tripStartDate} t/m ${tripEndDate})`;
};

// ============================================
// Sub-Components
// ============================================

const PilgrimIntroductionText = ({
  tripName,
  tripStartDate,
  tripEndDate,
}: {
  tripName?: string;
  tripStartDate?: string;
  tripEndDate?: string;
}) => {
  if (!tripName) {
    return (
      <Text style={styles.paragraph}>
        Je account voor <strong>Rihlaah</strong> is nu beschikbaar! Om je goed te kunnen begeleiden
        tijdens je reis, gebruiken wij een mobiele app. Download de app via de knoppen hieronder en
        activeer daarna je account met de knop onderaan deze e-mail.
      </Text>
    );
  }

  const period = buildTripPeriodText(tripStartDate, tripEndDate);

  return (
    <Text style={styles.paragraph}>
      Binnenkort vindt jouw reis <strong>{tripName}</strong> plaats{period}. Om je goed te kunnen
      begeleiden tijdens de reis, gebruiken wij een mobiele app. Download de app via de knoppen
      hieronder en activeer daarna je account met de knop onderaan deze e-mail.
    </Text>
  );
};

const OrganizerIntroductionText = () => (
  <Text style={styles.paragraph}>
    Je account voor <strong>Rihlaah</strong> is nu beschikbaar! We hebben een persoonlijk account
    voor je aangemaakt zodat je toegang hebt tot het platform.
  </Text>
);

const ActivationInstructionsSection = ({
  activationLink,
  buttonColor,
}: {
  activationLink: string;
  buttonColor: string;
}) => (
  <Section style={styles.instructionSection}>
    <Text style={styles.paragraph}>
      Klik op de knop hieronder om je account te activeren en een wachtwoord in te stellen.
    </Text>
    <Text style={styles.fallbackLink}>
      Of kopieer deze link in je browser:{' '}
      <Link href={activationLink} style={{ ...styles.link, color: buttonColor }}>
        {activationLink}
      </Link>
    </Text>
  </Section>
);

const FeaturesSection = ({ isOrganizer }: { isOrganizer: boolean }) => (
  <Section style={styles.featuresSection}>
    <Text style={styles.sectionTitle}>Na activatie kun je:</Text>
    {isOrganizer ? (
      <>
        <Text style={styles.listItem}>• Rihlaah platform gebruiken</Text>
        <Text style={styles.listItem}>• Reizen en boekingen beheren</Text>
        <Text style={styles.listItem}>• Pelgrims en organizers beheren</Text>
        <Text style={styles.listItem}>• Rapportages en statistieken bekijken</Text>
      </>
    ) : (
      <>
        <Text style={styles.listItem}>• Je reisschema bekijken</Text>
        <Text style={styles.listItem}>• Belangrijke documenten downloaden</Text>
        <Text style={styles.listItem}>• Reisinformatie en updates ontvangen</Text>
        <Text style={styles.listItem}>• Contact opnemen met je reisorganisatie</Text>
      </>
    )}
  </Section>
);

// ============================================
// Helper Functions
// ============================================

const resolveOrganizerBranding = (
  initialBranding: EmailBranding,
  siteUrl: string,
): EmailBranding => ({
  ...initialBranding,
  companyName: 'Rihlaah',
  logoUrl: `${siteUrl}/logos/r-logo.png`,
  buttonColor: '#F4B201',
  headerBackgroundColor: '#F4B201',
});

// ============================================
// Account Activation Email Component
// ============================================

export const AccountActivationEmail = ({
  firstName,
  tripName,
  tripStartDate,
  tripEndDate,
  activationLink,
  branding: initialBranding,
  isOrganizer: isOrganizerProp,
}: AccountActivationEmailProps) => {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const isOrganizer = resolveIsOrganizer(isOrganizerProp, tripName);

  const finalBranding = isOrganizer
    ? resolveOrganizerBranding(initialBranding, siteUrl)
    : initialBranding;

  const previewText = tripName
    ? `Activeer je account voor ${tripName}`
    : 'Activeer je Rihlaah account';

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Activeer je account"
      branding={finalBranding}
      cta={{ text: 'Activeer mijn account', link: activationLink }}
    >
      <Text style={styles.greeting}>Beste {firstName},</Text>
      {isOrganizer ? (
        <OrganizerIntroductionText />
      ) : (
        <PilgrimIntroductionText
          tripName={tripName}
          tripStartDate={tripStartDate}
          tripEndDate={tripEndDate}
        />
      )}
      {!isOrganizer && <AppDownloadBadges assetBaseUrl={resolveEmailAssetsBaseUrl()} />}
      <ActivationInstructionsSection
        activationLink={activationLink}
        buttonColor={finalBranding.buttonColor}
      />
      <FeaturesSection isOrganizer={isOrganizer} />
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
