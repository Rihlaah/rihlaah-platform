import { type NextRequest, NextResponse } from 'next/server';

import {
  appLinkEnvironmentForHost,
  buildAppleAppSiteAssociation,
} from '@/lib/app-links/app-link-associations';

// Card #618. Apple fetches this without a session and refuses redirects; it
// must answer 200 with Content-Type application/json (the file has no
// extension). See src/lib/app-links/app-link-associations.ts.
export function GET(request: NextRequest) {
  const environment = appLinkEnvironmentForHost(request.headers.get('host'));
  return NextResponse.json(buildAppleAppSiteAssociation(environment), {
    headers: { 'Cache-Control': 'public, max-age=3600' },
  });
}
