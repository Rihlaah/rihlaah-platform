import * as React from 'react';

import { Button, Column, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { directionAttributes, isolated, richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

export interface PassportExpiryEmailProps {
  pilgrimName: string;
  /** Set when the mail goes to the main booker about a dependent pilgrim. */
  mainBookerName?: string | null;
  tripName: string;
  passportExpiryDate: string;
  requiredExpiryDate: string;
  branding: EmailBranding;
  updateLink?: string;
  variant?: 'alert' | 'reminder';
  /** How long the link stays valid, already written in the language of the mail. */
  linkExpiresText?: string;
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

type Variant = 'alert' | 'reminder';

interface LanguageProps {
  language: EmailLanguage;
}

interface AudienceProps extends LanguageProps {
  /** The dependent pilgrim the mail is about; unset when it is about the recipient. */
  dependentName?: string;
}

const variantSuffix = (variant: Variant): string => (variant === 'reminder' ? 'Reminder' : 'Alert');

// A dependent pilgrim has its own variant of every sentence: `introDependentAlert`.
const messageKey = (base: string, dependentName?: string, variant?: Variant): string =>
  `passportExpiry.${base}${dependentName ? 'Dependent' : ''}${variant ? variantSuffix(variant) : ''}`;

/** The subject line of the mail (the inbox subject). */
export const passportExpirySubject = (params: {
  variant: Variant;
  tripName: string;
  /** Set when the mail is about a dependent pilgrim. */
  dependentName?: string;
  language: EmailLanguage;
}): string =>
  params.language.translate(messageKey('subject', params.dependentName, params.variant), {
    tripName: params.tripName,
    dependentName: params.dependentName ?? '',
  });

const RichParagraph = ({
  messageKey: key,
  values,
  language,
}: {
  messageKey: string;
  values: Record<string, string>;
} & LanguageProps) => (
  <Text style={directedStyles(baseStyles, language).paragraph}>
    {language.translate.rich(key, { ...richTagsFor(language), ...values })}
  </Text>
);

const PassportDetailsSection = ({
  passportExpiryDate,
  requiredExpiryDate,
  language,
}: {
  passportExpiryDate: string;
  requiredExpiryDate: string;
} & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.warningBox} {...directionAttributes(language)}>
      <Row>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{language.translate('passportExpiry.validUntil')}</Text>
          <Text style={styles.detailValue}>{isolated(language, passportExpiryDate)}</Text>
        </Column>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>
            {language.translate('passportExpiry.requiredUntil')}
          </Text>
          <Text style={styles.detailValue}>{isolated(language, requiredExpiryDate)}</Text>
        </Column>
      </Row>
    </Section>
  );
};

const UpdateLinkCta = ({
  updateLink,
  linkExpiresText,
  buttonColor,
  language,
}: {
  updateLink: string;
  linkExpiresText?: string;
  buttonColor: string;
} & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.ctaSection} {...directionAttributes(language)}>
      <Button href={updateLink} style={{ ...styles.ctaButton, backgroundColor: buttonColor }}>
        {language.translate('passportExpiry.button')}
      </Button>
      {linkExpiresText && (
        <Text style={styles.linkExpiresText}>
          {language.translate('passportExpiry.linkExpires', { when: linkExpiresText })}
        </Text>
      )}
    </Section>
  );
};

const ClosingSection = ({
  updateLink,
  linkExpiresText,
  buttonColor,
  dependentName,
  language,
}: {
  updateLink?: string;
  linkExpiresText?: string;
  buttonColor: string;
} & AudienceProps) => {
  const values = { dependentName: dependentName ?? '' };
  if (!updateLink) {
    return (
      <RichParagraph
        messageKey={messageKey('closingNoLink', dependentName)}
        values={values}
        language={language}
      />
    );
  }

  return (
    <>
      <RichParagraph
        messageKey={messageKey('closingLink', dependentName)}
        values={values}
        language={language}
      />
      <UpdateLinkCta
        updateLink={updateLink}
        linkExpiresText={linkExpiresText}
        buttonColor={buttonColor}
        language={language}
      />
    </>
  );
};

// A dependent pilgrim has no own e-mail address: the main booker receives the
// mail, is greeted by name and reads about the dependent's passport.
const resolveAudience = (
  params: { pilgrimName: string; mainBookerName?: string | null } & LanguageProps,
) =>
  params.mainBookerName == null
    ? { greetingName: params.pilgrimName, dependentName: undefined }
    : {
        greetingName:
          params.mainBookerName || params.language.translate('passportExpiry.fallbackMainBooker'),
        dependentName: params.pilgrimName,
      };

// The intro, the two dates and the validity rule.
const PassportFindings = ({
  variant,
  values,
  dependentName,
  dates,
  language,
}: {
  variant: Variant;
  values: Record<string, string>;
  dates: { passportExpiryDate: string; requiredExpiryDate: string };
} & AudienceProps) => (
  <>
    <RichParagraph
      messageKey={messageKey('intro', dependentName, variant)}
      values={values}
      language={language}
    />
    <PassportDetailsSection {...dates} language={language} />
    <RichParagraph
      messageKey={messageKey('rule', dependentName)}
      values={values}
      language={language}
    />
  </>
);

// ============================================
// Passport Expiry Email Component
// ============================================

export const PassportExpiryEmail = ({
  pilgrimName,
  mainBookerName,
  tripName,
  passportExpiryDate,
  requiredExpiryDate,
  branding,
  updateLink,
  variant = 'alert',
  linkExpiresText,
  language = DUTCH_EMAIL_LANGUAGE,
}: PassportExpiryEmailProps) => {
  const { greetingName, dependentName } = resolveAudience({
    pilgrimName,
    mainBookerName,
    language,
  });
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  const values = { tripName, dependentName: dependentName ?? '' };
  return (
    <EmailLayout
      previewText={translate(messageKey('preview', dependentName, variant), values)}
      headerTitle={translate(`passportExpiry.header${variantSuffix(variant)}`)}
      branding={branding}
      language={language}
    >
      <Text style={styles.greeting}>{translate('common.greeting', { name: greetingName })}</Text>
      <PassportFindings
        variant={variant}
        values={values}
        dependentName={dependentName}
        dates={{ passportExpiryDate, requiredExpiryDate }}
        language={language}
      />
      <ClosingSection
        updateLink={updateLink}
        linkExpiresText={linkExpiresText}
        buttonColor={branding.buttonColor}
        dependentName={dependentName}
        language={language}
      />
    </EmailLayout>
  );
};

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

  warningBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: '8px',
    padding: '20px',
    marginBottom: '32px',
  },

  detailColumn: {
    paddingRight: '16px',
    paddingBottom: '4px',
  },

  detailLabel: {
    color: '#92400E',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0 0 4px 0',
  },

  detailValue: {
    color: '#78350F',
    fontSize: '16px',
    fontWeight: '700' as const,
    margin: '0',
  },

  ctaSection: {
    textAlign: 'center' as const,
    marginBottom: '8px',
  },

  ctaButton: {
    borderRadius: '8px',
    color: '#FFFFFF',
    display: 'inline-block',
    fontSize: '16px',
    fontWeight: '600' as const,
    padding: '14px 32px',
    textAlign: 'center' as const,
    textDecoration: 'none',
  },

  linkExpiresText: {
    color: '#6B7280',
    fontSize: '13px',
    lineHeight: '20px',
    margin: '12px 0 0 0',
    textAlign: 'center' as const,
  },
};

export default PassportExpiryEmail;
