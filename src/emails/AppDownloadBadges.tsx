import * as React from 'react';

import { Column, Img, Link, Row, Section, Text } from '@react-email/components';

import { RIHLAAH_APP_NAME } from '@/lib/email/app-branding';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { richTagsFor } from './EmailBidi';

import type { AppOfLogin } from '@/lib/types/app-of-login';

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
  // Card #819: only for a login of another app than Rihlaah.
  app?: AppOfLogin;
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
      appName: RIHLAAH_APP_NAME,
      appStore: storeLink(IOS_APP_STORE_URL),
      googlePlay: storeLink(ANDROID_PLAY_STORE_URL),
    })}
  </Text>
);

// ============================================
// The badges of another app (card #819): one per store it has a link for, without a QR code (our
// QR images lead to the Rihlaah app), and nothing when it has no link at all.
// ============================================

interface AppStore {
  url: string;
  storeName: string;
  badgePath: string;
  badgeAlt: string;
  badgeWidth: number;
}

function storesOf({ iosStoreUrl, androidStoreUrl }: AppOfLogin): AppStore[] {
  const stores = [
    {
      url: iosStoreUrl,
      storeName: 'App Store',
      badgePath: '/badges/app-store-badge.png',
      badgeAlt: 'Download on the App Store',
      badgeWidth: APP_STORE_BADGE_WIDTH,
    },
    {
      url: androidStoreUrl,
      storeName: 'Google Play',
      badgePath: '/badges/google-play-badge.png',
      badgeAlt: 'Get it on Google Play',
      badgeWidth: GOOGLE_PLAY_BADGE_WIDTH,
    },
  ];
  return stores.flatMap(({ url, ...store }) => (url ? [{ ...store, url }] : []));
}

export const hasStoreLinks = (app: AppOfLogin): boolean => storesOf(app).length > 0;

const AppFallback = ({
  stores,
  appName,
  language,
}: {
  stores: AppStore[];
  appName: string;
  language: EmailLanguage;
}) => {
  const [first, second] = stores;
  const tags = { ...richTagsFor(language), appName };
  const text = second
    ? language.translate.rich('appBadges.fallback', {
        ...tags,
        appStore: storeLink(first.url),
        googlePlay: storeLink(second.url),
      })
    : language.translate.rich('appBadges.fallbackOneStore', {
        ...tags,
        storeName: first.storeName,
        store: storeLink(first.url),
      });
  return <Text style={styles.fallbackText}>{text}</Text>;
};

const AppBadges = ({ app, assetBaseUrl, title, language }: Required<AppDownloadBadgesProps>) => {
  const stores = storesOf(app);
  if (stores.length === 0) {
    return null;
  }
  return (
    <Section style={styles.section}>
      <Text style={styles.title}>{title}</Text>
      <Row>
        {stores.map((store) => (
          <Column key={store.storeName} align="center" style={styles.storeColumn}>
            <Link href={store.url}>
              <Img
                src={`${assetBaseUrl}${store.badgePath}`}
                width={store.badgeWidth}
                height={BADGE_HEIGHT}
                alt={store.badgeAlt}
                style={styles.badgeImage}
              />
            </Link>
          </Column>
        ))}
      </Row>
      <AppFallback stores={stores} appName={app.appName} language={language} />
    </Section>
  );
};

// ============================================
// App Download Badges Component
// ============================================

const RihlaahBadges = ({
  assetBaseUrl,
  title,
  language,
}: Required<Omit<AppDownloadBadgesProps, 'app'>>) => (
  <Section style={styles.section}>
    <Text style={styles.title}>{title}</Text>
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

export const AppDownloadBadges = ({
  assetBaseUrl,
  title,
  language = DUTCH_EMAIL_LANGUAGE,
  app,
}: AppDownloadBadgesProps) => {
  const appName = app?.appName ?? RIHLAAH_APP_NAME;
  const heading = title ?? language.translate('appBadges.title', { appName });
  const props = { assetBaseUrl, title: heading, language };
  return app ? <AppBadges {...props} app={app} /> : <RihlaahBadges {...props} />;
};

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
