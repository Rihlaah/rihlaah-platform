// Shared harness for the cross-org API isolation suite (card #161).
//
// These specs drive the real API routes over HTTP with a real cookie session,
// exactly as a browser IDOR client would: log in as one organization's
// organizer, then aim every request at *another* organization's resource ids.
// The card-#161 guards must answer 401/403/404 for every one of them.
//
// The fixture ids below are Umrah Travel (org A) and Regressie Travello
// (org B) rows. They come from the develop database, so they resolve both
// against a local stack seeded from develop and against the real develop
// project the CI "Cross-Org Security Tests" job runs against. Cross-org
// *denial* is robust to id staleness (a since-deleted id 404s, still a
// rejection); only the positive controls need the id to still exist.

import type { APIRequestContext, Page } from '@playwright/test';

export interface RoleCredentials {
  email: string;
  password: string;
}

export const ORG_A_ORGANIZER: RoleCredentials = {
  email: process.env.ORG_A_USER_EMAIL ?? 'musa@umrahtravell.nl',
  password: process.env.ORG_A_USER_PW ?? 'TempPassword123!',
};

export const ORG_B_ORGANIZER: RoleCredentials = {
  email: process.env.ORG_B_USER_EMAIL ?? 'khalil@regressietravell.nl',
  password: process.env.ORG_B_USER_PW ?? 'TempPassword123!',
};

/** Resources owned by org A (Umrah Travel). The cross-org "spoofed" targets. */
export const ORG_A = {
  organizationId: '5a415c4b-e327-4056-a504-7f3e55c7e19c',
  tripId: '009b47b2-6bb2-4b87-b5f8-b7b3168ffb28',
  pilgrimId: '48f86b9c-91d9-4d10-a05a-71ef1a24c23d',
  guideId: 'fdcd6b33-5f37-4dea-811c-acf62eae396b',
  guideDocumentId: 'c9b296aa-ab1b-4898-a204-aec5fcf635ca',
  pilgrimDocumentId: '9fdefaa3-6c62-4934-95db-59cf4a1a5528',
  pilgrimNoteId: 'a9643b8f-d8cc-4edb-825b-70563788901d',
  accommodationId: 'a940b57f-a148-41bf-aed8-082193693195',
  activityId: '2fdc9163-3840-4ecb-8e7d-d573f0ce1307',
  bookingId: '282ac2eb-d29f-4a16-b6ab-232e10ea5e20',
  invoiceId: '0d398dfb-8f43-45d0-ab02-c8910015fd8b',
  organizerUserId: '1204b478-f8d8-45cc-b819-1571bffea46e',
} as const;

/** Resources owned by org B (Regressie Travello). The positive-control targets. */
export const ORG_B = {
  organizationId: 'af868dad-8ced-4633-b11f-74c900369c35',
  tripId: 'ebc16dc4-840b-40f1-81bf-af29c25f3da9',
  pilgrimId: 'd02ec2c5-bb89-40a6-a7d7-0d58d3c9910e',
} as const;

/** Any of these statuses is an acceptable "you may not touch this" answer. */
export const DENIED_STATUSES = [401, 403, 404] as const;

/** Log in through the real login form; organizers land on /dashboard. */
export async function loginAs(page: Page, credentials: RoleCredentials): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(credentials.email);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(credentials.password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await page.waitForURL(/dashboard/);
}

/** Serialize the logged-in session cookies for use as a request `cookie` header. */
export async function cookieHeader(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
}

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** A multipart file field, matching Playwright's inline-file payload shape. */
export interface FormFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export interface GuardedRoute {
  method: HttpMethod;
  path: string;
  /** Minimal body/form the route parses before it reaches its guard. */
  body?: Record<string, unknown>;
  form?: Record<string, string | FormFile>;
  /** Extra headers (e.g. x-organization-id) a header-scoped route needs. */
  headers?: Record<string, string>;
}

/**
 * Issues one guarded request with the given cookie header. Bodies go as JSON;
 * `form` fields go as multipart (the upload routes read formData). Everything
 * a route needs *before* its guard runs is supplied so the guard — not a
 * missing-field 400 — is what produces the response.
 */
export async function callRoute(
  request: APIRequestContext,
  route: GuardedRoute,
  cookie: string,
): Promise<number> {
  const headers: Record<string, string> = { ...route.headers, ...(cookie ? { cookie } : {}) };
  const options: Parameters<APIRequestContext['fetch']>[1] = { method: route.method, headers };
  if (route.form) {
    options.multipart = route.form;
  } else if (route.body) {
    options.data = route.body;
  }
  const response = await request.fetch(route.path, options);
  return response.status();
}
