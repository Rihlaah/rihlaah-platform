import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { type HajjPhotoField, missingPhotosKey } from '@/lib/hajj-photo/unsent-photos';

import { directionAttributes, isolated, ltr } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #683 (round 2): to the main booker after the short Hajj pre-registration, in the
// organization's branding. No passport data; the remaining data is asked later by e-mail.

export interface HajjRegistrationConfirmationEmailProps {
  branding: EmailBranding;
  contactName: string;
  registrationNumber: string;
  /** The season as the organisation names it (typed text, not translated). */
  seasonLabel: string;
  hijriYear: number;
  /** The Dutch text for the number of co-travellers; used when no count is given. */
  companionsLabel: string;
  // Card #703: the number behind `companionsLabel`, written in the recipient's language.
  companionCount?: number;
  nextStepUrl: string;
  /** The organiser's own questions with the answers of this registration. */
  answers?: Array<{ question: string; answer: string | boolean }>;
  // The photos that could not be uploaded with this registration.
  missingPhotos?: HajjPhotoField[];
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

type RegistrationProps = HajjRegistrationConfirmationEmailProps & { language: EmailLanguage };

/** The subject line of the mail (the inbox subject). */
export const hajjRegistrationSubject = (params: {
  seasonLabel: string;
  registrationNumber: string;
  language: EmailLanguage;
}): string =>
  params.language.translate('hajjRegistration.subject', {
    seasonLabel: params.seasonLabel,
    registrationNumber: params.registrationNumber,
  });

const companionsText = (props: RegistrationProps): string =>
  props.companionCount === undefined
    ? props.companionsLabel
    : props.language.translate('hajjRegistration.companions', { count: props.companionCount });

const RegistrationBlock = (props: RegistrationProps) => {
  const { language } = props;
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.box} {...directionAttributes(language)}>
      <Text style={styles.label}>{translate('hajjRegistration.numberLabel')}</Text>
      <Text style={styles.number}>{ltr(language, props.registrationNumber)}</Text>
      <Text style={styles.label}>{translate('hajjRegistration.seasonLabel')}</Text>
      <Text style={styles.value}>
        {isolated(
          language,
          translate('hajjRegistration.seasonValue', {
            seasonLabel: props.seasonLabel,
            year: String(props.hijriYear),
          }),
        )}
      </Text>
      <Text style={styles.label}>{translate('hajjRegistration.nameLabel')}</Text>
      <Text style={styles.value}>{isolated(language, props.contactName)}</Text>
      <Text style={styles.label}>{translate('hajjRegistration.companionsLabel')}</Text>
      <Text style={styles.lastValue}>{companionsText(props)}</Text>
    </Section>
  );
};

const AnswersBlock = (props: RegistrationProps) => {
  const { language, answers = [] } = props;
  if (answers.length === 0) {
    return null;
  }
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  const yesNo = (answer: boolean) =>
    answer ? translate('hajjRegistration.yes') : translate('hajjRegistration.no');
  const answerText = (answer: string | boolean) =>
    typeof answer === 'boolean' ? yesNo(answer) : answer;
  return (
    <Section style={styles.box} {...directionAttributes(language)}>
      <Text style={styles.label}>{translate('hajjRegistration.answersTitle')}</Text>
      {answers.map((line, index) => (
        <Text key={index} style={index === answers.length - 1 ? styles.lastValue : styles.value}>
          {isolated(language, `${line.question}: ${answerText(line.answer)}`)}
        </Text>
      ))}
    </Section>
  );
};

const MissingPhotosText = ({ language, missingPhotos }: RegistrationProps) => {
  const key = missingPhotosKey(missingPhotos);
  return key ? (
    <Text style={directedStyles(baseStyles, language).paragraph}>
      {language.translate(`hajjRegistration.missingPhotos.${key}`)}
    </Text>
  ) : null;
};

export const HajjRegistrationConfirmationEmail = ({
  language = DUTCH_EMAIL_LANGUAGE,
  ...props
}: HajjRegistrationConfirmationEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  return (
    <EmailLayout
      previewText={translate('hajjRegistration.preview', {
        seasonLabel: props.seasonLabel,
        registrationNumber: props.registrationNumber,
      })}
      headerTitle={translate('hajjRegistration.headerTitle')}
      branding={props.branding}
      language={language}
      cta={{ text: translate('hajjRegistration.cta'), link: props.nextStepUrl }}
    >
      <Text style={styles.paragraph}>
        {translate('common.greeting', { name: props.contactName })}
      </Text>
      <Text style={styles.paragraph}>{translate('hajjRegistration.thanks')}</Text>
      <RegistrationBlock {...props} language={language} />
      <AnswersBlock {...props} language={language} />
      <MissingPhotosText {...props} language={language} />
      <Text style={styles.paragraph}>{translate('hajjRegistration.later')}</Text>
      <Text style={styles.paragraph}>{translate('hajjRegistration.steps')}</Text>
      <Text style={styles.paragraph}>{translate('hajjRegistration.question')}</Text>
    </EmailLayout>
  );
};

const baseStyles = {
  paragraph: { color: '#374151', fontSize: '16px', lineHeight: '24px', margin: '0 0 16px 0' },
  box: {
    backgroundColor: '#F9FAFB',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    margin: '0 0 24px 0',
    padding: '16px 20px',
  },
  label: { color: '#6B7280', fontSize: '13px', margin: '0' },
  number: { color: '#111827', fontSize: '22px', fontWeight: '700' as const, margin: '0 0 12px 0' },
  value: { color: '#111827', fontSize: '16px', margin: '0 0 12px 0' },
  lastValue: { color: '#111827', fontSize: '16px', margin: '0' },
};

export default HajjRegistrationConfirmationEmail;
