import * as React from 'react';

import { Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #683 (D9): to organizations.email for every new Hajj registration. Deliberately without the
// passport number or attachments: the documents stay behind the login.

export interface HajjRegistrationNotificationEmailProps {
  branding: EmailBranding;
  registrationNumber: string;
  seasonLabel: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  companionsLabel: string;
  /** Omitted while the organiser's registration page does not exist: no button, no login sentence. */
  dashboardUrl?: string | null;
}

export const HajjRegistrationNotificationEmail = (
  props: HajjRegistrationNotificationEmailProps,
) => (
  <EmailLayout
    previewText={`Nieuwe hadj-registratie ${props.registrationNumber} (${props.contactName})`}
    headerTitle="Nieuwe hadj-registratie"
    branding={props.branding}
    cta={
      props.dashboardUrl ? { text: 'Bekijk de registratie', link: props.dashboardUrl } : undefined
    }
  >
    <Text style={styles.paragraph}>
      Er is een nieuwe vooraanmelding binnengekomen voor {props.seasonLabel}.
    </Text>
    <Section style={styles.box}>
      <Text style={styles.label}>Aanmeldnummer</Text>
      <Text style={styles.value}>{props.registrationNumber}</Text>
      <Text style={styles.label}>Seizoen</Text>
      <Text style={styles.value}>{props.seasonLabel}</Text>
      <Text style={styles.label}>Hoofdboeker</Text>
      <Text style={styles.value}>{props.contactName}</Text>
      <Text style={styles.label}>E-mailadres</Text>
      <Text style={styles.value}>{props.contactEmail}</Text>
      <Text style={styles.label}>Telefoonnummer</Text>
      <Text style={styles.value}>{props.contactPhone}</Text>
      <Text style={styles.label}>Medereizigers</Text>
      <Text style={styles.value}>{props.companionsLabel}</Text>
    </Section>
    {props.dashboardUrl && (
      <Text style={styles.paragraph}>
        Log in op Rihlaah om de gegevens en documenten te bekijken.
      </Text>
    )}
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
  value: { color: '#111827', fontSize: '16px', fontWeight: '600' as const, margin: '0 0 12px 0' },
};

export default HajjRegistrationNotificationEmail;
