import * as React from 'react';

import { Column, Img, Link, Row, Section, Text } from '@react-email/components';

// ============================================
// Constants
// ============================================

const IOS_APP_STORE_URL = 'https://apps.apple.com/nl/app/rihlaah/id6812510459';
const ANDROID_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.rihlaah.app';

const BADGE_HEIGHT = 48;
const APP_STORE_BADGE_WIDTH = 144;
const GOOGLE_PLAY_BADGE_WIDTH = 124;

// ============================================
// Types
// ============================================

interface AppDownloadBadgesProps {
  siteUrl: string;
  title?: string;
}

// ============================================
// Sub-Components
// ============================================

const AppStoreBadge = ({ siteUrl }: { siteUrl: string }) => (
  <Column style={styles.badgeColumn} align="center">
    <Link href={IOS_APP_STORE_URL}>
      <Img
        src={`${siteUrl}/badges/app-store-badge.png`}
        alt="Download on the App Store"
        width={APP_STORE_BADGE_WIDTH}
        height={BADGE_HEIGHT}
        style={styles.badgeImage}
      />
    </Link>
  </Column>
);

const GooglePlayBadge = ({ siteUrl }: { siteUrl: string }) => (
  <Column style={styles.badgeColumn} align="center">
    <Link href={ANDROID_PLAY_STORE_URL}>
      <Img
        src={`${siteUrl}/badges/google-play-badge.png`}
        alt="Get it on Google Play"
        width={GOOGLE_PLAY_BADGE_WIDTH}
        height={BADGE_HEIGHT}
        style={styles.badgeImage}
      />
    </Link>
  </Column>
);

const TextFallback = () => (
  <Text style={styles.fallbackText}>
    Zie je geen knoppen? Zoek naar <strong>Rihlaah</strong> in de{' '}
    <Link href={IOS_APP_STORE_URL} style={styles.fallbackLink}>
      App Store
    </Link>{' '}
    of{' '}
    <Link href={ANDROID_PLAY_STORE_URL} style={styles.fallbackLink}>
      Google Play
    </Link>
    .
  </Text>
);

// ============================================
// App Download Badges Component
// ============================================

export const AppDownloadBadges = ({
  siteUrl,
  title = 'Download de Rihlaah app',
}: AppDownloadBadgesProps) => (
  <Section style={styles.section}>
    <Text style={styles.title}>{title}</Text>
    <Row>
      <AppStoreBadge siteUrl={siteUrl} />
      <GooglePlayBadge siteUrl={siteUrl} />
    </Row>
    <TextFallback />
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

  badgeColumn: {
    padding: '0 8px',
    textAlign: 'center' as const,
  },

  badgeImage: {
    border: '0',
    display: 'inline-block',
    maxWidth: '100%',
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
