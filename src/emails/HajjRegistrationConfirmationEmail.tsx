import * as React from 'react';

import { Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #683 (round 2): to the main booker after the short Hajj pre-registration, in the
// organization's branding. No passport data; the remaining data is asked later by e-mail.

export interface HajjRegistrationConfirmationEmailProps {
  branding: EmailBranding;
  contactName: string;
  registrationNumber: string;
  seasonLabel: string;
  hijriYear: number;
  datesLabel: string;
  companionsLabel: string;
  nextStepUrl: string;
}

const RegistrationBlock = (props: HajjRegistrationConfirmationEmailProps) => (
  <Section style={styles.box}>
    <Text style={styles.label}>Aanmeldnummer</Text>
    <Text style={styles.number}>{props.registrationNumber}</Text>
    <Text style={styles.label}>Seizoen</Text>
    <Text style={styles.value}>
      {props.seasonLabel} · {props.hijriYear} AH · {props.datesLabel}
    </Text>
    <Text style={styles.label}>Naam</Text>
    <Text style={styles.value}>{props.contactName}</Text>
    <Text style={styles.label}>Medereizigers</Text>
    <Text style={styles.lastValue}>{props.companionsLabel}</Text>
  </Section>
);

export const HajjRegistrationConfirmationEmail = (
  props: HajjRegistrationConfirmationEmailProps,
) => (
  <EmailLayout
    previewText={`Uw vooraanmelding voor ${props.seasonLabel} is ontvangen (${props.registrationNumber})`}
    headerTitle="Vooraanmelding ontvangen"
    branding={props.branding}
    cta={{ text: 'Ga verder met stap 2 · Documenten klaarzetten', link: props.nextStepUrl }}
  >
    <Text style={styles.paragraph}>Beste {props.contactName},</Text>
    <Text style={styles.paragraph}>
      Bedankt voor uw vooraanmelding bij {props.branding.companyName}. Wij hebben uw aanmelding goed
      ontvangen.
    </Text>
    <RegistrationBlock {...props} />
    <Text style={styles.paragraph}>
      {props.branding.companyName} vraagt u later per e-mail om de overige gegevens aan te vullen.
    </Text>
    <Text style={styles.paragraph}>
      Op onze pagina ziet u stap voor stap hoe de inschrijving op Nusuk verder gaat.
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
  label: { color: '#6B7280', fontSize: '13px', margin: '0' },
  number: { color: '#111827', fontSize: '22px', fontWeight: '700' as const, margin: '0 0 12px 0' },
  value: { color: '#111827', fontSize: '16px', margin: '0 0 12px 0' },
  lastValue: { color: '#111827', fontSize: '16px', margin: '0' },
};

export default HajjRegistrationConfirmationEmail;
