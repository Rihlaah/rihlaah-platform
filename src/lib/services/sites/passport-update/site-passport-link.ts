import 'server-only';

import { PASSPORT_UPDATE_LINK } from '@/lib/private-link/private-link-pages';
import {
  classifyPassportUpdateToken,
  findPassportUpdateTokenByToken,
  type PassportUpdateTokenState,
  type PassportUpdateTokenWithPilgrim,
} from '@/lib/repositories/passport/passport-update-token-repository';
import { siteCodeResponse, type SiteOnlyCode } from '@/lib/services/sites/site-api-errors';

import type { SiteContext } from '@/lib/services/sites/site-auth';
import type { NextResponse } from 'next/server';

// The gate of both passport-update endpoints. The site key says whose traveller it may be: an
// unknown token and a token of another company take the same steps and get the same answer, before
// the state of the link is looked at.

export type PassportLink =
  { ok: true; record: PassportUpdateTokenWithPilgrim } | { ok: false; response: NextResponse };

const DEAD_LINK_CODES: Record<Exclude<PassportUpdateTokenState, 'live'>, SiteOnlyCode> = {
  revoked: 'LINK_REPLACED',
  used: 'LINK_USED',
  expired: 'LINK_EXPIRED',
};

async function findRecordOfCompany(
  site: SiteContext,
  token: string,
): Promise<PassportUpdateTokenWithPilgrim | null> {
  if (!PASSPORT_UPDATE_LINK.isToken(token)) {
    return null;
  }
  const record = await findPassportUpdateTokenByToken(token);
  return record?.pilgrim.organization_id === site.organizationId ? record : null;
}

export async function openPassportLink(site: SiteContext, token: string): Promise<PassportLink> {
  const record = await findRecordOfCompany(site, token);
  if (!record) {
    return { ok: false, response: siteCodeResponse('NOT_FOUND') };
  }
  const state = classifyPassportUpdateToken(record);
  return state === 'live'
    ? { ok: true, record }
    : { ok: false, response: siteCodeResponse(DEAD_LINK_CODES[state]) };
}
