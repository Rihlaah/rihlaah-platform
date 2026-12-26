import 'server-only';

import { NextResponse } from 'next/server';

import { withApiHost } from '@/lib/email/image-host';
import { findClientAppOfOrganization } from '@/lib/repositories/sites/site-account-app-repository';

// Card #831: the photos in a site answer are stored with the address of our storage. A company with
// an active app of its own has an API hostname that leads to the same files (the API gateway), so its
// website shows that name and not our supplier's.

const ACTIVE = 'active';
const STORAGE_PATH = '/storage/v1/';
/** One link inside JSON text: it ends at a quote, a space or an escape. */
const STORAGE_LINK = /https?:\/\/[^\s"'\\/]+\/storage\/v1\/[^\s"'\\]*/g;

/** Null also when the app cannot be read: the stored link works too. */
async function findApiHost(organizationId: string): Promise<string | null> {
  const app = await findClientAppOfOrganization(organizationId);
  return app.status === 'found' && app.row.status === ACTIVE ? app.row.api_host : null;
}

function isJson(response: NextResponse): boolean {
  return response.headers.get('content-type')?.includes('application/json') ?? false;
}

export async function withAppLinks(
  response: NextResponse,
  organizationId: string,
): Promise<NextResponse> {
  if (!isJson(response)) {
    return response;
  }
  const text = await response.clone().text();
  const apiHost = text.includes(STORAGE_PATH) ? await findApiHost(organizationId) : null;
  if (!apiHost) {
    return response;
  }
  const { status, headers } = response;
  const body = text.replace(STORAGE_LINK, (link) => withApiHost(link, apiHost));
  return new NextResponse(body, { status, headers });
}
