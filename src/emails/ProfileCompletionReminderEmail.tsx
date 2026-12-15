import * as React from 'react';

import { Link, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { directionAttributes, richTagsFor } from './EmailBidi';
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

  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

interface LanguageProps {
  language: EmailLanguage;
}

// ============================================
// Helper Functions
// ============================================

const URGENT_THRESHOLD_HOURS = 24;
const WARNING_THRESHOLD_HOURS = 48;

type UrgencyLevel = 'Urgent' | 'Warning' | 'Plain';

const urgencyLevelOf = (expiresInHours: number): UrgencyLevel => {
  if (expiresInHours < URGENT_THRESHOLD_HOURS) {
    return 'Urgent';
  }
  return expiresInHours < WARNING_THRESHOLD_HOURS ? 'Warning' : 'Plain';
};

/** The subject line of the reminder (the inbox subject). */
export const profileReminderSubject = (
  expiresInHours: number,
  bookingNumber: string,
  language: EmailLanguage,
): string =>
  language.translate(`profileReminder.subject${urgencyLevelOf(expiresInHours)}`, { bookingNumber });

/**
 * Determine email subject and visual title based on hours until expiration
 */
// We exporteren deze functie zodat de Edge Function hem ook kan gebruiken voor de Subject Line
export const getUrgencyInfo = (
  expiresInHours: number,
  bookingNumber: string,
  language: EmailLanguage = DUTCH_EMAIL_LANGUAGE,
): { subject: string; headerTitle: string; urgencyText: string; isUrgent: boolean } => {
  const level = urgencyLevelOf(expiresInHours);
  return {
    subject: profileReminderSubject(expiresInHours, bookingNumber, language),
    headerTitle: language.translate(`profileReminder.header${level}`),
    urgencyText: language.translate(`profileReminder.urgency${level}`),
    isUrgent: level !== 'Plain',
  };
};

// ============================================
// Sub-components
// ============================================

const UrgencyMessage = ({
  urgencyInfo,
  language,
}: { urgencyInfo: ReturnType<typeof getUrgencyInfo> } & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  if (urgencyInfo.isUrgent) {
    return (
      <Section style={styles.urgentBox} {...directionAttributes(language)}>
        <Text style={styles.urgentText}>⚠️ {urgencyInfo.urgencyText}</Text>
      </Section>
    );
  }

  return <Text style={styles.paragraph}>{urgencyInfo.urgencyText}.</Text>;
};

const CompletionChecklist = ({ language }: LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  return (
    <Section style={styles.section} {...directionAttributes(language)}>
      <Text style={styles.sectionTitle}>{translate('profileReminder.checklistTitle')}</Text>
      {[1, 2, 3].map((number) => (
        <Text key={number} style={styles.listItem}>
          {translate(`profileReminder.checklist${number}`)}
        </Text>
      ))}
    </Section>
  );
};

const ExpirationWarning = ({
  expiresInHours,
  language,
}: { expiresInHours: number } & LanguageProps) => (
  <Section
    style={directedStyles(baseStyles, language).warningSection}
    {...directionAttributes(language)}
  >
    <Text style={baseStyles.warningText}>
      {language.translate('profileReminder.expiration', { hours: Math.ceil(expiresInHours) })}
    </Text>
  </Section>
);

const ProfileContactHelpSection = ({
  companyEmail,
  companyPhone,
  language,
}: {
  companyEmail: string;
  companyPhone: string;
} & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.section} {...directionAttributes(language)}>
      <Text style={styles.paragraph}>
        {language.translate.rich('profileReminder.help', {
          companyEmail,
          companyPhone,
          emailLink: (chunks) => (
            <Link href={`mailto:${companyEmail}`} style={styles.link}>
              {chunks}
            </Link>
          ),
          phoneLink: (chunks) => (
            <Link href={`tel:${companyPhone}`} style={styles.link}>
              {chunks}
            </Link>
          ),
          ...richTagsFor(language),
        })}
      </Text>
    </Section>
  );
};

// ============================================
// Profile Completion Reminder Email Component
// ============================================

export const ProfileCompletionReminderEmail = ({
  customerName,
  bookingNumber,
  completionLink,
  expiresInHours,
  branding,
  language = DUTCH_EMAIL_LANGUAGE,
}: ProfileCompletionReminderEmailProps) => {
  const urgencyInfo = getUrgencyInfo(expiresInHours, bookingNumber, language);
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);

  const previewText = urgencyInfo.isUrgent
    ? translate('profileReminder.previewUrgent', { hours: Math.ceil(expiresInHours) })
    : translate('profileReminder.previewPlain', { bookingNumber });

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle={urgencyInfo.headerTitle}
      branding={branding}
      language={language}
      cta={{ text: translate('profileReminder.cta'), link: completionLink }}
    >
      <Section style={styles.section} {...directionAttributes(language)}>
        <Text style={styles.greeting}>{translate('common.greeting', { name: customerName })}</Text>
        <Text style={styles.paragraph}>{translate('profileReminder.intro')}</Text>
        <UrgencyMessage urgencyInfo={urgencyInfo} language={language} />
      </Section>

      <CompletionChecklist language={language} />

      <Section style={styles.section} {...directionAttributes(language)}>
        <Text style={styles.paragraph}>{translate('profileReminder.formPrompt')}</Text>
      </Section>

      {urgencyInfo.isUrgent && (
        <ExpirationWarning expiresInHours={expiresInHours} language={language} />
      )}

      <ProfileContactHelpSection
        companyEmail={branding.companyEmail}
        companyPhone={branding.companyPhone}
        language={language}
      />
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
