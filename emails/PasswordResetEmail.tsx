import {
  Link,
  Section,
  Text,
} from '@react-email/components';
import * as React from 'react';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface PasswordResetEmailProps {
  userName?: string;
  resetLink: string;
  branding: EmailBranding;
}

// ============================================
// Password Reset Email Component
// ============================================

export const PasswordResetEmail = ({
  userName = 'Beste gebruiker',
  resetLink,
  branding,
}: PasswordResetEmailProps) => {
  const previewText = 'Stel een nieuw wachtwoord in voor je account';

  return (
    <EmailLayout
      previewText={previewText}
      headerTitle="Wachtwoord herstellen"
      branding={branding}
      cta={{
        text: 'Nieuw wachtwoord instellen',
        link: resetLink,
      }}
    >
      {/* Introduction */}
      <Text style={styles.greeting}>
        Beste {userName},
      </Text>
      
      <Text style={styles.paragraph}>
        We hebben een verzoek ontvangen om het wachtwoord van uw account te wijzigen.
      </Text>

      {/* Instructions */}
      <Section style={styles.instructionSection}>
        <Text style={styles.paragraph}>
          Klik op de knop hierboven om een nieuw wachtwoord in te stellen.
        </Text>
        
        <Text style={styles.fallbackLink}>
          Of kopieer deze link in uw browser:{' '}
          <Link href={resetLink} style={styles.link}>
            {resetLink}
          </Link>
        </Text>
      </Section>

      {/* Security Warning */}
      <Section style={styles.warningSection}>
        <Text style={styles.warningText}>
          <strong>Let op:</strong> Deze link is 24 uur geldig. Na het instellen van uw wachtwoord kunt u inloggen op uw persoonlijke portaal.
        </Text>
      </Section>

      {/* Security Notice */}
      <Section style={styles.noticeSection}>
        <Text style={styles.paragraph}>
          Als u dit verzoek niet heeft gedaan, kunt u deze e-mail negeren. 
          Uw account blijft veilig en er wordt niets gewijzigd.
        </Text>
      </Section>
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

  warningSection: {
    marginBottom: '24px',
  },

  warningText: {
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    fontSize: '14px',
    lineHeight: '22px',
    margin: '0',
    padding: '12px 16px',
    borderRadius: '8px',
  },

  noticeSection: {
    marginBottom: '24px',
  },
};

// ============================================
// Exports
// ============================================

export default PasswordResetEmail;
export type { PasswordResetEmailProps };
