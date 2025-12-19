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
import * as React from 'react';

// ============================================
// Types
// ============================================

interface EmailBranding {
  logoUrl: string;                  // branding_logo_url
  headerBackgroundColor: string;    // branding_header_background_color
  buttonColor: string;              // branding_button_color
  companyName: string;              // Naam van organisatie
  companyEmail: string;             // Email organisatie
  companyPhone: string;             // Telefoon organisatie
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
}

// ============================================
// Fallback Colors
// ============================================

const FALLBACK_HEADER_COLOR = '#D4A574'; // Warm beige/gold
const FALLBACK_BUTTON_COLOR = '#2563EB'; // Blue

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
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  
  // Calculate luminance (simple formula)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  
  // Return white for dark backgrounds, dark for light backgrounds
  return luminance > 0.5 ? '#1F2937' : '#FFFFFF';
};

// ============================================
// Email Layout Component
// ============================================

export const EmailLayout = ({
  previewText,
  headerTitle,
  children,
  cta,
  branding,
  ctaButtonColor,
}: EmailLayoutProps) => {
  // Get colors with fallbacks
  const headerBgColor = getColor(branding.headerBackgroundColor, FALLBACK_HEADER_COLOR);
  // CTA button now always uses headerBackgroundColor (design change)
  // ctaButtonColor prop is kept for backward compatibility but ignored
  const buttonBgColor = headerBgColor; // Always use header color for CTA buttons
  
  // Calculate contrast colors
  const headerTextColor = getContrastColor(headerBgColor);
  const buttonTextColor = getContrastColor(headerBgColor); // Calculate based on header color for consistency

  return (
    <Html>
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{previewText}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          
          {/* ============================================ */}
          {/* 1. TOP BAR - Logo & Company Name (White) */}
          {/* ============================================ */}
          <Section style={styles.topBar}>
            <Row>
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
                <Text 
                  style={{
                    ...styles.companyName,
                    color: buttonBgColor,
                  }}
                >
                  {branding.companyName}
                </Text>
              </Column>
            </Row>
          </Section>

          {/* ============================================ */}
          {/* 2. COLORED HEADER - Title */}
          {/* ============================================ */}
          <Section 
            style={{
              ...styles.header,
              backgroundColor: headerBgColor,
            }}
          >
            <Text 
              style={{
                ...styles.headerTitle,
                color: headerTextColor,
              }}
            >
              {headerTitle}
            </Text>
          </Section>

          {/* ============================================ */}
          {/* 3. BODY - Children Content (White) */}
          {/* ============================================ */}
          <Section style={styles.content}>
            {children}
          </Section>

          {/* ============================================ */}
          {/* 4. CTA SECTION - Optional Button (White) */}
          {/* ============================================ */}
          {cta && (
            <Section style={styles.ctaSection}>
              <Button
                href={cta.link}
                style={{
                  ...styles.ctaButton,
                  backgroundColor: buttonBgColor,
                  color: buttonTextColor,
                }}
              >
                {cta.text}
              </Button>
            </Section>
          )}

          {/* ============================================ */}
          {/* 5. COLORED FOOTER - Contact Info */}
          {/* ============================================ */}
          <Section 
            style={{
              ...styles.footer,
              backgroundColor: headerBgColor,
            }}
          >
            <Text 
              style={{
                ...styles.footerTitle,
                color: headerTextColor,
              }}
            >
              Hulp nodig? We staan altijd voor u klaar!
            </Text>
            
            <Text 
              style={{
                ...styles.footerContact,
                color: headerTextColor,
              }}
            >
              <Link 
                href={`mailto:${branding.companyEmail}`}
                style={{ 
                  color: headerTextColor,
                  textDecoration: 'underline',
                }}
              >
                {branding.companyEmail}
              </Link>
            </Text>
            
            {branding.companyPhone && (
              <Text 
                style={{
                  ...styles.footerContact,
                  color: headerTextColor,
                }}
              >
                Tel: {branding.companyPhone}
              </Text>
            )}
          </Section>

        </Container>
      </Body>
    </Html>
  );
};

// ============================================
// Styles (Inline for email compatibility)
// ============================================

const styles = {
  body: {
    backgroundColor: '#F3F4F6',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif',
    margin: '0',
    padding: '0',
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
  content: {
    backgroundColor: '#FFFFFF',
    padding: '32px 24px',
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
};

// ============================================
// Export
// ============================================

export default EmailLayout;

// Re-export types for consumers
export type { EmailBranding, EmailLayoutProps };

