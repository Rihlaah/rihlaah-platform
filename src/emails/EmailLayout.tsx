import * as React from 'react';

import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import {
  DUTCH_EMAIL_LANGUAGE,
  type EmailLanguage,
  isRightToLeft,
} from '@/lib/email/email-language';

import { directionAttributes, ltr } from './EmailBidi';

// ============================================
// Types
// ============================================

interface EmailBranding {
  logoUrl: string; // branding_logo_url
  headerBackgroundColor: string; // branding_header_background_color
  buttonColor: string; // branding_button_color
  companyName: string; // Naam van organization
  companyEmail: string; // Email organization
  companyPhone: string; // Phone organization
}

interface EmailLayoutProps {
  previewText: string;
  headerTitle: string;
  children: React.ReactNode;
  // Optionele CTA (als deze niet null is, toon de knop)
  cta?: {
    text: string;
    link: string;
  };
  // De dynamische settings uit de DB (organization_booking_settings + organization info)
  branding: EmailBranding;
  // Optioneel: overschrijf buttonColor (bijv. om headerBackgroundColor te gebruiken)
  ctaButtonColor?: string;
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

// ============================================
// Fallback Colors
// ============================================

const FALLBACK_HEADER_COLOR = '#D4A574'; // Warm beige/gold
const _FALLBACK_BUTTON_COLOR = '#2563EB'; // Blue

// ============================================
// Helper Functions
// ============================================

/**
 * Returns the provided color or a fallback if empty/undefined
 */
const getColor = (color: string | undefined, fallback: string): string => {
  return color && color.trim() !== '' ? color : fallback;
};

/**
 * Determines if text should be white or dark based on background color
 * Simple luminance calculation
 */
const getContrastColor = (hexColor: string): string => {
  // Remove # if present
  const hex = hexColor.replace('#', '');

  // Parse RGB values
  const HEX_RADIX = 16;
  const red = parseInt(hex.substr(0, 2), HEX_RADIX);
  const green = parseInt(hex.substr(2, 2), HEX_RADIX);
  const blue = parseInt(hex.substr(4, 2), HEX_RADIX);

  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;

  // Return white for dark backgrounds, dark for light backgrounds
  return luminance > 0.5 ? '#1F2937' : '#FFFFFF';
};

// ============================================
// Sub-Components
// ============================================

const TopBarSection = ({
  branding,
  accentColor,
  language,
}: {
  branding: EmailBranding;
  accentColor: string;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(layoutStyles, language);
  return (
    <Section style={styles.topBar} {...directionAttributes(language)}>
      <Row {...directionAttributes(language)}>
        <Column style={styles.logoColumn}>
          {branding.logoUrl ? (
            <Img
              src={branding.logoUrl}
              alt={branding.companyName}
              height="50"
              style={styles.logo}
            />
          ) : (
            <Text style={styles.logoFallbackText}>{branding.companyName.charAt(0)}</Text>
          )}
        </Column>
        <Column style={styles.companyNameColumn}>
          <Text style={{ ...styles.companyName, color: accentColor }}>{branding.companyName}</Text>
        </Column>
      </Row>
    </Section>
  );
};

const ColoredHeaderSection = ({
  title,
  backgroundColor,
  textColor,
  language,
}: {
  title: string;
  backgroundColor: string;
  textColor: string;
  language: EmailLanguage;
}) => (
  <Section style={{ ...layoutStyles.header, backgroundColor }} {...directionAttributes(language)}>
    <Text style={{ ...layoutStyles.headerTitle, color: textColor }}>{title}</Text>
  </Section>
);

const CtaSection = ({
  cta,
  backgroundColor,
  textColor,
  language,
}: {
  cta: { text: string; link: string };
  backgroundColor: string;
  textColor: string;
  language: EmailLanguage;
}) => (
  <Section style={layoutStyles.ctaSection} {...directionAttributes(language)}>
    <Button
      href={cta.link}
      style={{ ...layoutStyles.ctaButton, backgroundColor, color: textColor }}
    >
      {cta.text}
    </Button>
  </Section>
);

const FooterSection = ({
  branding,
  backgroundColor,
  textColor,
  language,
}: {
  branding: EmailBranding;
  backgroundColor: string;
  textColor: string;
  language: EmailLanguage;
}) => (
  <Section style={{ ...layoutStyles.footer, backgroundColor }} {...directionAttributes(language)}>
    <Text style={{ ...layoutStyles.footerTitle, color: textColor }}>
      {language.translate('layout.help')}
    </Text>
    <Text style={{ ...layoutStyles.footerContact, color: textColor }}>
      <Link
        href={`mailto:${branding.companyEmail}`}
        style={{ color: textColor, textDecoration: 'underline' }}
      >
        {ltr(language, branding.companyEmail)}
      </Link>
    </Text>
    {branding.companyPhone && (
      <Text style={{ ...layoutStyles.footerContact, color: textColor }}>
        {language.translate.rich('layout.phone', {
          phone: branding.companyPhone,
          ltr: (chunks) => ltr(language, chunks),
        })}
      </Text>
    )}
    <Text style={{ ...layoutStyles.footerNotSpam, color: textColor }}>
      {language.translate('layout.notSpam')}
    </Text>
  </Section>
);

const ColorSchemeHead = () => (
  <Head>
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
  </Head>
);

// ============================================
// Email Layout Component
// ============================================

export const EmailLayout = ({
  previewText,
  headerTitle,
  children,
  cta,
  branding,
  ctaButtonColor: _ctaButtonColor,
  language = DUTCH_EMAIL_LANGUAGE,
}: EmailLayoutProps) => {
  const headerBgColor = getColor(branding.headerBackgroundColor, FALLBACK_HEADER_COLOR);
  const headerTextColor = getContrastColor(headerBgColor);
  const rightToLeft = isRightToLeft(language);
  const styles = directedStyles(layoutStyles, language);
  const direction = directionAttributes(language);

  return (
    <Html lang={language.locale} dir={rightToLeft ? 'rtl' : 'ltr'}>
      <ColorSchemeHead />
      <Preview>{previewText}</Preview>
      <Body style={rightToLeft ? styles.bodyRtl : styles.body} {...direction}>
        <Container style={styles.container} {...direction}>
          <TopBarSection branding={branding} accentColor={headerBgColor} language={language} />
          <ColoredHeaderSection
            title={headerTitle}
            backgroundColor={headerBgColor}
            textColor={headerTextColor}
            language={language}
          />
          <Section style={rightToLeft ? styles.contentRtl : styles.content} {...direction}>
            {children}
          </Section>
          {cta && (
            <CtaSection
              cta={cta}
              backgroundColor={headerBgColor}
              textColor={headerTextColor}
              language={language}
            />
          )}
          <FooterSection
            branding={branding}
            backgroundColor={headerBgColor}
            textColor={headerTextColor}
            language={language}
          />
        </Container>
      </Body>
    </Html>
  );
};

// ============================================
// Styles (Inline for email compatibility)
// ============================================

const bodyStyle = {
  backgroundColor: '#F3F4F6',
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif',
  margin: '0',
  padding: '0',
};

// Card #703: system fonts that carry Arabic script; nothing is downloaded.
const ARABIC_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, "Geeza Pro", "Noto Sans Arabic", Arial, sans-serif';

const contentStyle = {
  backgroundColor: '#FFFFFF',
  padding: '32px 24px',
};

const layoutStyles = {
  body: bodyStyle,

  // Card #703: Arabic reads right-to-left in an Arabic-script font.
  bodyRtl: {
    ...bodyStyle,
    direction: 'rtl' as const,
    fontFamily: ARABIC_FONT_STACK,
  },

  container: {
    backgroundColor: '#FFFFFF',
    margin: '0 auto',
    maxWidth: '600px',
    width: '100%',
  },

  // Top Bar
  topBar: {
    backgroundColor: '#FFFFFF',
    padding: '20px 24px',
    borderBottom: '1px solid #E5E7EB',
  },

  logoColumn: {
    width: '60px',
    verticalAlign: 'middle' as const,
  },

  logo: {
    display: 'block',
    maxHeight: '50px',
    width: 'auto',
  },

  logoFallbackText: {
    backgroundColor: '#E5E7EB',
    borderRadius: '8px',
    color: '#6B7280',
    fontSize: '24px',
    fontWeight: 'bold' as const,
    height: '50px',
    lineHeight: '50px',
    margin: '0',
    textAlign: 'center' as const,
    width: '50px',
  },

  companyNameColumn: {
    verticalAlign: 'middle' as const,
    paddingLeft: '16px',
    textAlign: 'center' as const,
  },

  companyName: {
    fontSize: '28px',
    fontWeight: '700' as const,
    margin: '0',
    textAlign: 'center' as const,
    // color wordt inline gezet met headerBackgroundColor
  },

  // Colored Header
  header: {
    padding: '32px 24px',
    textAlign: 'center' as const,
  },

  headerTitle: {
    fontSize: '28px',
    fontWeight: 'bold' as const,
    margin: '0',
    letterSpacing: '-0.025em',
  },

  // Body Content
  content: contentStyle,

  contentRtl: {
    ...contentStyle,
    direction: 'rtl' as const,
  },

  // CTA Section
  ctaSection: {
    backgroundColor: '#FFFFFF',
    padding: '16px 24px 32px',
    textAlign: 'center' as const,
  },

  ctaButton: {
    borderRadius: '8px',
    display: 'inline-block',
    fontSize: '16px',
    fontWeight: '600' as const,
    padding: '14px 32px',
    textDecoration: 'none',
    textAlign: 'center' as const,
  },

  // Footer
  footer: {
    padding: '32px 24px',
    textAlign: 'center' as const,
  },

  footerTitle: {
    fontSize: '16px',
    fontWeight: '600' as const,
    margin: '0 0 16px 0',
  },

  footerContact: {
    fontSize: '14px',
    margin: '0 0 8px 0',
    opacity: 0.9,
  },

  footerNotSpam: {
    fontSize: '12px',
    lineHeight: '18px',
    margin: '16px 0 0 0',
    opacity: 0.9,
  },
};

// ============================================
// Export
// ============================================

export default EmailLayout;

// Re-export types for consumers
export type { EmailBranding, EmailLayoutProps };
