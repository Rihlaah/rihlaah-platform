// iOS universal links and Android App Links for the activation link (card
// #618): /.well-known/apple-app-site-association and /.well-known/assetlinks.json
// tell the phone that https://<app host>/activeren may open the Rihlaah app.
//
// Each host answers for its own app build: app.rihlaah.com for the store app,
// staging.app.rihlaah.com for the staging flavor, every other host (develop's
// test.app.rihlaah.com, previews, localhost) for the dev flavor. The ids come
// from rihlaah-mobile: ios/Runner.xcodeproj (DEVELOPMENT_TEAM,
// PRODUCT_BUNDLE_IDENTIFIER) and android/app/build.gradle.kts (applicationId
// com.rihlaah.app + flavor suffixes .dev / .staging).

export type AppLinkEnvironment = 'production' | 'staging' | 'development';

const APPLE_TEAM_ID = '2VNK3JBK25';

const PRODUCTION_HOST = 'app.rihlaah.com';
const STAGING_HOST = 'staging.app.rihlaah.com';

/** The paths the app opens. Android lists its paths in the app's manifest instead. */
export const APP_LINK_PATHS = ['/activeren', '/activeren/*'] as const;

interface AppIdentifiers {
  iosBundleId: string;
  androidPackage: string;
}

const APP_IDENTIFIERS: Record<AppLinkEnvironment, AppIdentifiers> = {
  production: { iosBundleId: 'com.rihlaah.app', androidPackage: 'com.rihlaah.app' },
  staging: { iosBundleId: 'com.rihlaah.app.staging', androidPackage: 'com.rihlaah.app.staging' },
  development: { iosBundleId: 'com.rihlaah.app', androidPackage: 'com.rihlaah.app.dev' },
};

// SHA-256 fingerprints of the certificates the Android app is SIGNED with, as
// installed on the phone. A store install is signed by Google's Play App
// Signing key (Play Console → Test and release → App integrity → App signing
// key certificate), which is NOT in any repository: add it here, or set
// ANDROID_APP_LINK_SHA256_FINGERPRINTS (comma-separated) per Vercel
// environment, no code change needed. The production entry below is the
// upload key (~/keystores/rihlaah-prod), which signs the CI-built APKs.
const ANDROID_CERT_FINGERPRINTS: Record<AppLinkEnvironment, readonly string[]> = {
  production: [
    '4D:BE:99:15:9E:0B:7C:08:FC:85:ED:54:B7:62:84:2E:81:05:1B:86:C5:60:97:22:3C:2D:AC:1F:B2:DF:FC:F4',
  ],
  staging: [],
  development: [],
};

const FINGERPRINT_PATTERN = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

function hostnameOf(host: string | null): string {
  return (host ?? '').split(':')[0].toLowerCase();
}

export function appLinkEnvironmentForHost(host: string | null): AppLinkEnvironment {
  const hostname = hostnameOf(host);
  if (hostname === PRODUCTION_HOST) {
    return 'production';
  }
  if (hostname === STAGING_HOST) {
    return 'staging';
  }
  return 'development';
}

/** apple-app-site-association: the modern `components` form plus legacy `paths` (iOS 12). */
export function buildAppleAppSiteAssociation(environment: AppLinkEnvironment) {
  const appId = `${APPLE_TEAM_ID}.${APP_IDENTIFIERS[environment].iosBundleId}`;
  return {
    applinks: {
      apps: [],
      details: [
        {
          appIDs: [appId],
          components: APP_LINK_PATHS.map((path) => ({ '/': path })),
          appID: appId,
          paths: [...APP_LINK_PATHS],
        },
      ],
    },
  };
}

/** Configured fingerprints plus ANDROID_APP_LINK_SHA256_FINGERPRINTS, upper-cased and deduplicated. */
export function resolveAndroidFingerprints(
  environment: AppLinkEnvironment,
  configured: string | undefined,
): string[] {
  const extra = (configured ?? '').split(',').map((value) => value.trim().toUpperCase());
  const all = [...ANDROID_CERT_FINGERPRINTS[environment], ...extra];
  return [...new Set(all.filter((value) => FINGERPRINT_PATTERN.test(value)))];
}

/** assetlinks.json: one handle_all_urls statement for this environment's package. */
export function buildAssetLinks(environment: AppLinkEnvironment, fingerprints: string[]) {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: APP_IDENTIFIERS[environment].androidPackage,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}
