import { type NextRequest, NextResponse } from 'next/server';

import {
  appLinkEnvironmentForHost,
  buildAssetLinks,
  resolveAndroidFingerprints,
} from '@/lib/app-links/app-link-associations';

// Card #618. Android's App Links verifier fetches this without a session and
// refuses redirects; it must answer 200 with Content-Type application/json.
export function GET(request: NextRequest) {
  const environment = appLinkEnvironmentForHost(request.headers.get('host'));
  const fingerprints = resolveAndroidFingerprints(
    environment,
    process.env.ANDROID_APP_LINK_SHA256_FINGERPRINTS,
  );
  return NextResponse.json(buildAssetLinks(environment, fingerprints), {
    headers: { 'Cache-Control': 'public, max-age=3600' },
  });
}
