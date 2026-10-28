// Plain client-side module (no 'use client') -- fetch wrappers for the
// /api/admin-org-session endpoints. Never imported from a route handler.
import type { AdminOrgGrant, AdminPickerOrganization } from './types';

const ADMIN_ORG_SESSION_URL = '/api/admin-org-session';
const ADMIN_ORG_SESSION_ORGANIZATIONS_URL = '/api/admin-org-session/organizations';
const DEFAULT_ERROR_MESSAGE = 'Request failed';

export class AdminOrgSessionRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AdminOrgSessionRequestError';
    this.status = status;
  }
}

async function parseJsonResponse(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body
        ? String((body as { error: unknown }).error)
        : DEFAULT_ERROR_MESSAGE;
    throw new AdminOrgSessionRequestError(response.status, message);
  }
  return body;
}

export async function fetchAdminGrant(): Promise<AdminOrgGrant | null> {
  const response = await fetch(ADMIN_ORG_SESSION_URL);
  const body = (await parseJsonResponse(response)) as { grant: AdminOrgGrant | null };
  return body.grant;
}

export async function fetchAdminPickerOrganizations(): Promise<AdminPickerOrganization[]> {
  const response = await fetch(ADMIN_ORG_SESSION_ORGANIZATIONS_URL);
  const body = (await parseJsonResponse(response)) as { organizations: AdminPickerOrganization[] };
  return body.organizations;
}

export async function startAdminGrant(organizationId: string): Promise<AdminOrgGrant> {
  const response = await fetch(ADMIN_ORG_SESSION_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ organizationId }),
  });
  const body = (await parseJsonResponse(response)) as { grant: AdminOrgGrant };
  return body.grant;
}

export async function endAdminGrant(): Promise<number> {
  const response = await fetch(ADMIN_ORG_SESSION_URL, { method: 'DELETE' });
  const body = (await parseJsonResponse(response)) as { ended: number };
  return body.ended;
}
