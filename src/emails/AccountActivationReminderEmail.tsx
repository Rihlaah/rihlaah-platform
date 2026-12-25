import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { brandingForApp, RIHLAAH_APP_NAME } from '@/lib/email/app-branding';
import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { withApiHost } from '@/lib/email/image-host';

import { AppDownloadBadges, resolveEmailAssetsBaseUrl } from './AppDownloadBadges';
import { directionAttributes, richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

import type { AppOfLogin } from '@/lib/types/app-of-login';

// ============================================
// Types
// ============================================

interface AccountActivationReminderEmailProps {
  firstName: string;
  tripName: string;
  loginLink: string;
  daysUntilTrip: number;
  branding: EmailBranding;
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
  // Card #819: only for a login of another app than Rihlaah.
  app?: AppOfLogin;
}

interface LanguageProps {
  language: EmailLanguage;
}

/** The subject line, also used as the preview text. */
export function activationReminderSubject(params: {
  tripName: string;
  daysUntilTrip: number;
  language: EmailLanguage;
}): string {
  const { tripName, daysUntilTrip, language } = params;
  if (daysUntilTrip <= 0) {
    return language.translate('activationReminder.subjectToday', { tripName });
  }
  if (daysUntilTrip === 1) {
    return language.translate('activationReminder.subjectTomorrow', { tripName });
  }
  return language.translate('activationReminder.subjectDays', { tripName, count: daysUntilTrip });
}

// ============================================
// Sub-components
// ============================================

const urgencyKey = (daysUntilTrip: number): string => {
  if (daysUntilTrip <= 0) {
    return 'today';
  }
  return daysUntilTrip === 1 ? 'tomorrow' : 'days';
};

const UrgencyMessage = ({
  tripName,
  daysUntilTrip,
  language,
}: {
  tripName: string;
  daysUntilTrip: number;
} & LanguageProps) => (
  <Text style={directedStyles(baseStyles, language).paragraph}>
    {language.translate.rich(`activationReminder.${urgencyKey(daysUntilTrip)}`, {
      tripName,
      count: daysUntilTrip,
      ...richTagsFor(language),
    })}
  </Text>
);

const WhyLoginSection = ({ language }: LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  return (
    <Section style={styles.reasonsSection} {...directionAttributes(language)}>
      <Text style={styles.reasonsTitle}>{translate('activationReminder.whyTitle')}</Text>
      {[1, 2, 3, 4].map((number) => (
        <Text key={number} style={styles.listItem}>
          {translate(`activationReminder.why${number}`)}
        </Text>
      ))}
    </Section>
  );
};

// ============================================
// Account Activation Reminder Email Component
// ============================================

export const AccountActivationReminderEmail = ({
  firstName,
  tripName,
  loginLink,
  daysUntilTrip,
  branding,
  language = DUTCH_EMAIL_LANGUAGE,
  app,
}: AccountActivationReminderEmailProps) => {
  const { translate } = language;
  const appName = app?.appName ?? RIHLAAH_APP_NAME;
  return (
    <EmailLayout
      previewText={activationReminderSubject({ tripName, daysUntilTrip, language })}
      headerTitle={translate('activationReminder.headerTitle')}
      branding={brandingForApp(branding, app)}
      language={language}
      cta={loginLink ? { text: translate('activationReminder.cta'), link: loginLink } : undefined}
    >
      <Section style={baseStyles.section}>
        <Text style={baseStyles.greeting}>{translate('common.greeting', { name: firstName })}</Text>
        <UrgencyMessage tripName={tripName} daysUntilTrip={daysUntilTrip} language={language} />
      </Section>

      <AppDownloadBadges
        assetBaseUrl={withApiHost(resolveEmailAssetsBaseUrl(), app?.apiHost ?? null)}
        title={translate('activationReminder.badgesTitle', { appName })}
        language={language}
        app={app}
      />

      <WhyLoginSection language={language} />

      <Section style={baseStyles.section}>
        <Text style={directedStyles(baseStyles, language).paragraph}>
          {translate('activationReminder.closing')}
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
