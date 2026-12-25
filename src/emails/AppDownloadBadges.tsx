import * as React from 'react';

import { Column, Img, Link, Row, Section, Text } from '@react-email/components';

import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { richTagsFor } from './EmailBidi';

// ============================================
// Constants
// ============================================

const IOS_APP_STORE_URL = 'https://apps.apple.com/nl/app/rihlaah/id6812510459';
const ANDROID_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.rihlaah.app';

const QR_SIZE = 120;
const BADGE_HEIGHT = 40;
const APP_STORE_BADGE_WIDTH = 120;
const GOOGLE_PLAY_BADGE_WIDTH = 134;

// ============================================
// Helper Functions
// ============================================

/**
 * Resolves the public base URL for email-hosted assets (badges, QR codes),
 * served from the Supabase Storage `email-assets` bucket.
 *
 * `EMAIL_ASSETS_BASE_URL` lets production point at the custom domain
 * `https://api.rihlaah.com/storage/v1/object/public/email-assets` instead of
 * the raw Supabase project URL, so the image host aligns with the sending
 * domain (notifications@mail.rihlaah.com) and clients like Gmail stop flagging
 * mismatched hosts.
 */
export const resolveEmailAssetsBaseUrl = (): string => {
  const override = process.env.EMAIL_ASSETS_BASE_URL;
  if (override) {
    return override.replace(/\/$/, '');
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  return `${supabaseUrl}/storage/v1/object/public/email-assets`;
};

// ============================================
// Types
// ============================================

interface AppDownloadBadgesProps {
  assetBaseUrl: string;
  title?: string;
  // Card #703: the recipient's language; without one the block stays Dutch.
  language?: EmailLanguage;
}

interface StoreColumnProps {
  storeUrl: string;
  qrSrc: string;
  qrAlt: string;
  badgeSrc: string;
  badgeAlt: string;
  badgeWidth: number;
}

// ============================================
// Sub-Components
// ============================================

const StoreColumn = ({
  storeUrl,
  qrSrc,
  qrAlt,
  badgeSrc,
  badgeAlt,
  badgeWidth,
}: StoreColumnProps) => (
  <Column align="center" style={styles.storeColumn}>
    <Link href={storeUrl}>
      <Img src={qrSrc} width={QR_SIZE} height={QR_SIZE} alt={qrAlt} style={styles.qrImage} />
    </Link>
    <Link href={storeUrl}>
      <Img
        src={badgeSrc}
        width={badgeWidth}
        height={BADGE_HEIGHT}
        alt={badgeAlt}
        style={styles.badgeImage}
      />
    </Link>
  </Column>
);

const HintText = ({ language }: { language: EmailLanguage }) => (
  <Text style={styles.hint}>{language.translate('appBadges.hint')}</Text>
);

const storeLink = (href: string) => {
  const StoreLink = (chunks: React.ReactNode) => (
    <Link href={href} style={styles.fallbackLink}>
      {chunks}
    </Link>
  );
  return StoreLink;
};

const TextFallback = ({ language }: { language: EmailLanguage }) => (
  <Text style={styles.fallbackText}>
    {language.translate.rich('appBadges.fallback', {
      ...richTagsFor(language),
      appStore: storeLink(IOS_APP_STORE_URL),
      googlePlay: storeLink(ANDROID_PLAY_STORE_URL),
    })}
  </Text>
);

// ============================================
// App Download Badges Component
// ============================================

export const AppDownloadBadges = ({
  assetBaseUrl,
  title,
  language = DUTCH_EMAIL_LANGUAGE,
}: AppDownloadBadgesProps) => (
  <Section style={styles.section}>
    <Text style={styles.title}>{title ?? language.translate('appBadges.title')}</Text>
    <HintText language={language} />
    <Row>
      <StoreColumn
        storeUrl={IOS_APP_STORE_URL}
        qrSrc={`${assetBaseUrl}/badges/app-store-qr.png`}
        qrAlt={language.translate('appBadges.qrAppStore')}
        badgeSrc={`${assetBaseUrl}/badges/app-store-badge.png`}
        badgeAlt="Download on the App Store"
        badgeWidth={APP_STORE_BADGE_WIDTH}
      />
      <StoreColumn
        storeUrl={ANDROID_PLAY_STORE_URL}
        qrSrc={`${assetBaseUrl}/badges/google-play-qr.png`}
        qrAlt={language.translate('appBadges.qrGooglePlay')}
        badgeSrc={`${assetBaseUrl}/badges/google-play-badge.png`}
        badgeAlt="Get it on Google Play"
        badgeWidth={GOOGLE_PLAY_BADGE_WIDTH}
      />
    </Row>
    <TextFallback language={language} />
  </Section>
);

// ============================================
// Styles
// ============================================

const styles = {
  section: {
    marginBottom: '32px',
    textAlign: 'center' as const,
  },

  title: {
    color: '#1F2937',
    fontSize: '16px',
    fontWeight: '700' as const,
    margin: '0 0 16px 0',
  },

  hint: {
    color: '#6B7280',
    fontSize: '14px',
    lineHeight: '20px',
    margin: '0 0 16px 0',
  },

  storeColumn: {
    padding: '0 12px',
    verticalAlign: 'top' as const,
  },

  qrImage: {
    display: 'block',
    margin: '0 auto 12px',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    padding: '6px',
    backgroundColor: '#FFFFFF',
  },

  badgeImage: {
    border: '0',
    display: 'block',
    margin: '0 auto',
  },

  fallbackText: {
    color: '#9CA3AF',
    fontSize: '12px',
    lineHeight: '18px',
    margin: '16px 0 0 0',
  },

  fallbackLink: {
    color: '#6B7280',
    textDecoration: 'underline',
  },
};

// ============================================
// Exports
// ============================================

export default AppDownloadBadges;
export type { AppDownloadBadgesProps };
