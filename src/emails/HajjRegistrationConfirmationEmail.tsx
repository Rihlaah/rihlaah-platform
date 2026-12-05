import * as React from 'react';

import { Link, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #683: to the main applicant after a Hajj pre-registration, in the organization's branding.

export interface HajjConfirmationPerson {
  name: string;
  typeLabel: string;
}

export interface HajjRegistrationConfirmationEmailProps {
  branding: EmailBranding;
  contactName: string;
  registrationNumber: string;
  seasonLabel: string;
  hijriYear: number;
  datesLabel: string;
  persons: HajjConfirmationPerson[];
  warnings: string[];
  nextStepUrl: string;
  photoToolUrl: string;
}

const SeasonBlock = (props: HajjRegistrationConfirmationEmailProps) => (
  <Section style={styles.box}>
    <Text style={styles.label}>Aanmeldnummer</Text>
    <Text style={styles.number}>{props.registrationNumber}</Text>
    <Text style={styles.label}>Seizoen</Text>
    <Text style={styles.value}>
      {props.seasonLabel} · {props.hijriYear} AH · {props.datesLabel}
    </Text>
  </Section>
);

const PersonsBlock = ({ persons }: { persons: HajjConfirmationPerson[] }) => (
  <Section>
    <Text style={styles.heading}>Aangemeld ({persons.length})</Text>
    {persons.map((person, index) => (
      <Text key={`${person.name}-${index}`} style={styles.listItem}>
        {person.name} · {person.typeLabel}
      </Text>
    ))}
  </Section>
);

const WarningsBlock = ({ warnings }: { warnings: string[] }) =>
  warnings.length ? (
    <Section style={styles.warningBox}>
      <Text style={styles.heading}>Let op</Text>
      {warnings.map((warning) => (
        <Text key={warning} style={styles.listItem}>
          {warning}
        </Text>
      ))}
    </Section>
  ) : null;

export const HajjRegistrationConfirmationEmail = (
  props: HajjRegistrationConfirmationEmailProps,
) => (
  <EmailLayout
    previewText={`Uw vooraanmelding voor ${props.seasonLabel} is ontvangen (${props.registrationNumber})`}
    headerTitle="Vooraanmelding ontvangen"
    branding={props.branding}
    cta={{ text: 'Ga verder met stap 3 · Account aanmaken op Nusuk', link: props.nextStepUrl }}
  >
    <Text style={styles.paragraph}>Beste {props.contactName},</Text>
    <Text style={styles.paragraph}>
      Bedankt voor uw vooraanmelding bij {props.branding.companyName}. Wij hebben uw gegevens goed
      ontvangen.
    </Text>
    <SeasonBlock {...props} />
    <PersonsBlock persons={props.persons} />
    <WarningsBlock warnings={props.warnings} />
    <Text style={styles.paragraph}>
      De volgende stap is een eigen account op Nusuk voor iedere volwassene. In onze uitleg ziet u
      stap voor stap hoe dat gaat.
    </Text>
    <Text style={styles.paragraph}>
      Foto’s voor Nusuk klaarmaken? Gebruik onze{' '}
      <Link href={props.photoToolUrl} style={styles.link}>
        fototool
      </Link>
      .
    </Text>
    <Text style={styles.paragraph}>Heeft u een vraag? Beantwoord dan deze e-mail.</Text>
  </EmailLayout>
);

const styles = {
  paragraph: { color: '#374151', fontSize: '16px', lineHeight: '24px', margin: '0 0 16px 0' },
  box: {
    backgroundColor: '#F9FAFB',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    margin: '0 0 24px 0',
    padding: '16px 20px',
  },
  warningBox: {
    backgroundColor: '#FFFBEB',
    border: '1px solid #FCD34D',
    borderRadius: '8px',
    margin: '0 0 24px 0',
    padding: '16px 20px',
  },
  label: { color: '#6B7280', fontSize: '13px', margin: '0' },
  number: { color: '#111827', fontSize: '22px', fontWeight: '700' as const, margin: '0 0 12px 0' },
  value: { color: '#111827', fontSize: '16px', margin: '0' },
  heading: { color: '#111827', fontSize: '16px', fontWeight: '700' as const, margin: '0 0 8px 0' },
  listItem: { color: '#374151', fontSize: '15px', lineHeight: '22px', margin: '0 0 6px 0' },
  link: { color: '#1D4ED8', textDecoration: 'underline' },
};

export default HajjRegistrationConfirmationEmail;
