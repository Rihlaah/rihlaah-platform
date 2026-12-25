import * as React from 'react';

import { Link, Section, Text } from '@react-email/components';

import { brandingForApp, RIHLAAH_APP_NAME } from '@/lib/email/app-branding';
import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { withApiHost } from '@/lib/email/image-host';

import { AppDownloadBadges, hasStoreLinks, resolveEmailAssetsBaseUrl } from './AppDownloadBadges';
import { directionAttributes, ltr, richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

import type { AppOfLogin } from '@/lib/types/app-of-login';

// ============================================
// Types
// ============================================

interface AccountActivationEmailProps {
  // `null` = unknown: the stand-in is written in the language of the mail.
  firstName: string | null;
  tripName?: string; // Optional: may be unknown for organizers or when no trip is linked yet
  tripStartDate?: string; // Display date, written in the language of the recipient by the sender
  tripEndDate?: string; // Display date
  activationLink: string;
  branding: EmailBranding;
  // Explicit audience switch. When omitted, the audience is inferred from
  // `tripName` for backwards compatibility with the organizer and guide
  // senders, which never pass a tripName. Pilgrim senders should always
  // pass `isOrganizer: false` explicitly so a pilgrim without trip data yet
  // still gets their own organization's branding instead of the generic
  // Rihlaah fallback.
  isOrganizer?: boolean;
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
  // Card #819: only for a login of another app than Rihlaah. Such a login is never a platform
  // organizer, so `isOrganizer` does not count.
  app?: AppOfLogin;
}

interface LanguageProps {
  language: EmailLanguage;
}

// ============================================
// Helper Functions
// ============================================

const standInKey = (isOrganizer: boolean) =>
  isOrganizer ? 'common.fallbackUserName' : 'common.fallbackBookerName';

const resolveIsOrganizer = (explicit: boolean | undefined, tripName: string | undefined) =>
  explicit ?? !tripName;

/** The subject line, also used as the preview text. */
export function accountActivationSubject(
  tripName: string | undefined,
  language: EmailLanguage,
  appName: string = RIHLAAH_APP_NAME,
): string {
  return tripName
    ? language.translate('accountActivation.subjectTrip', { tripName })
    : language.translate('accountActivation.subjectNoTrip', { appName });
}

// ============================================
// Sub-Components
// ============================================

const PilgrimIntroductionText = ({
  tripName,
  tripStartDate,
  tripEndDate,
  language,
  app,
}: {
  tripName?: string;
  tripStartDate?: string;
  tripEndDate?: string;
  app?: AppOfLogin;
} & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  const appName = app?.appName ?? RIHLAAH_APP_NAME;
  // An app without store links has no buttons to point at.
  const suffix = app && !hasStoreLinks(app) ? 'NoStore' : '';
  if (!tripName) {
    return (
      <Text style={styles.paragraph}>
        {translate.rich(`accountActivation.introNoTrip${suffix}`, {
          appName,
          ...richTagsFor(language),
        })}
      </Text>
    );
  }

  return (
    <Text style={styles.paragraph}>
      {translate.rich(`accountActivation.introTrip${suffix}`, {
        appName,
        tripName,
        withPeriod: tripStartDate && tripEndDate ? 'yes' : 'no',
        start: tripStartDate ?? '',
        end: tripEndDate ?? '',
        ...richTagsFor(language),
      })}
    </Text>
  );
};

const OrganizerIntroductionText = ({ language }: LanguageProps) => (
  <Text style={directedStyles(baseStyles, language).paragraph}>
    {language.translate.rich('accountActivation.introOrganizer', richTagsFor(language))}
  </Text>
);

const ActivationInstructionsSection = ({
  activationLink,
  buttonColor,
  language,
}: {
  activationLink: string;
  buttonColor: string;
} & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  return (
    <Section style={styles.instructionSection} {...directionAttributes(language)}>
      <Text style={styles.paragraph}>{translate('accountActivation.instructions')}</Text>
      <Text style={styles.fallbackLink}>
        {translate('accountActivation.copyLink')}{' '}
        <Link href={activationLink} style={{ ...styles.link, color: buttonColor }}>
          {ltr(language, activationLink)}
        </Link>
      </Text>
    </Section>
  );
};

const FeaturesSection = ({ isOrganizer, language }: { isOrganizer: boolean } & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  const audience = isOrganizer ? 'organizer' : 'pilgrim';
  return (
    <Section style={styles.featuresSection} {...directionAttributes(language)}>
      <Text style={styles.sectionTitle}>{translate('accountActivation.featuresTitle')}</Text>
      {[1, 2, 3, 4].map((number) => (
        <Text key={number} style={styles.listItem}>
          {translate(`accountActivation.${audience}Feature${number}`)}
        </Text>
      ))}
    </Section>
  );
};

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

const assetBaseUrlFor = (app?: AppOfLogin): string =>
  withApiHost(resolveEmailAssetsBaseUrl(), app?.apiHost ?? null);

// An organizer of the platform gets the Rihlaah style; everyone else the company's.
function brandingOfMail(
  isOrganizer: boolean,
  branding: EmailBranding,
  app?: AppOfLogin,
): EmailBranding {
  if (!isOrganizer) {
    return brandingForApp(branding, app);
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return resolveOrganizerBranding(branding, siteUrl);
}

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
  language = DUTCH_EMAIL_LANGUAGE,
  app,
}: AccountActivationEmailProps) => {
  const isOrganizer = !app && resolveIsOrganizer(isOrganizerProp, tripName);
  const { translate } = language;
  const finalBranding = brandingOfMail(isOrganizer, initialBranding, app);

  return (
    <EmailLayout
      previewText={accountActivationSubject(tripName, language, app?.appName)}
      headerTitle={translate('accountActivation.headerTitle')}
      branding={finalBranding}
      language={language}
      cta={{ text: translate('accountActivation.cta'), link: activationLink }}
    >
      <Text style={baseStyles.greeting}>
        {translate('common.greeting', { name: firstName || translate(standInKey(isOrganizer)) })}
      </Text>
      {isOrganizer ? (
        <OrganizerIntroductionText language={language} />
      ) : (
        <PilgrimIntroductionText
          tripName={tripName}
          tripStartDate={tripStartDate}
          tripEndDate={tripEndDate}
          language={language}
          app={app}
        />
      )}
      {!isOrganizer && (
        <AppDownloadBadges assetBaseUrl={assetBaseUrlFor(app)} language={language} app={app} />
      )}
      <ActivationInstructionsSection
        activationLink={activationLink}
        buttonColor={finalBranding.buttonColor}
        language={language}
      />
      <FeaturesSection isOrganizer={isOrganizer} language={language} />
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const baseStyles = {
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
