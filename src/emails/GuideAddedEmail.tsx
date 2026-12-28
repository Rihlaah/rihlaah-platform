import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { brandingForApp, RIHLAAH_APP_NAME } from '@/lib/email/app-branding';
import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { directionAttributes, richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

import type { AppOfLogin } from '@/lib/types/app-of-login';

// ============================================
// Types
// ============================================

interface GuideAddedEmailProps {
  firstName: string;
  organizationName: string;
  branding: EmailBranding; // Wordt intern overschreven naar Rihlaah stijl
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
  // Card #819: only for a login of another app than Rihlaah: the company's style, and the app
  // instead of the platform, which such a login cannot sign in to.
  app?: AppOfLogin;
}

/** The subject line, also used as the preview text. */
export function guideAddedSubject(organizationName: string, language: EmailLanguage): string {
  return language.translate('guideAdded.subject', { organizationName });
}

// ============================================
// Guide Added Email Component
// ============================================

export const GuideAddedEmail = ({
  firstName,
  organizationName,
  branding: initialBranding, // We hernoemen de prop zodat we hem kunnen overschrijven
  language = DUTCH_EMAIL_LANGUAGE,
  app,
}: GuideAddedEmailProps) => {
  // 1. Bepaal de Site URL voor het logo (fallback naar localhost in dev)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  // 2. Forceer ALTIJD Rihlaah branding (systeembericht van Rihlaah), behalve bij een eigen app
  const rihlaahBranding: EmailBranding = {
    ...initialBranding,
    companyName: 'Rihlaah',
    // Forceer het Rihlaah Logo (moet absolute URL zijn voor e-mail clients)
    logoUrl: `${siteUrl}/logos/r-logo.png`,
    // Forceer Rihlaah Oranje
    buttonColor: '#F4B201',
    headerBackgroundColor: '#F4B201',
  };

  const finalBranding = app ? brandingForApp(initialBranding, app) : rihlaahBranding;

  const { translate } = language;
  const appName = app?.appName ?? RIHLAAH_APP_NAME;
  const platformCta = { text: translate('guideAdded.cta'), link: `${siteUrl}/login` };
  const appCta = app?.linkScheme
    ? { text: translate('guideAdded.ctaApp'), link: `${app.linkScheme}://reset-callback/` }
    : undefined;
  const styles = directedStyles(baseStyles, language);
  const tags = richTagsFor(language);

  return (
    <EmailLayout
      previewText={guideAddedSubject(organizationName, language)}
      headerTitle={translate('guideAdded.headerTitle')}
      branding={finalBranding}
      language={language}
      cta={app ? appCta : platformCta}
    >
      {/* Introduction */}
      <Text style={styles.greeting}>{translate('common.greeting', { name: firstName })}</Text>

      <Text style={styles.paragraph}>
        {translate.rich('guideAdded.added', { organizationName, appName, ...tags })}
      </Text>

      <Text style={styles.paragraph}>{translate('guideAdded.existingAccount', { appName })}</Text>

      <Text style={styles.paragraph}>
        {translate.rich('guideAdded.login', { organizationName, ...tags })}
      </Text>

      {/* Help Section */}
      <Section style={styles.helpSection} {...directionAttributes(language)}>
        <Text style={styles.helpText}>{translate('guideAdded.help')}</Text>
      </Section>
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
