import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import {
  cookieHeader,
  loginAs,
  ORG_A,
  ORG_A_ORGANIZER,
  ORG_B_ORGANIZER,
} from './helpers/cross-org';

import type { RoleCredentials } from './helpers/cross-org';
import type { APIRequestContext, Browser } from '@playwright/test';

// The server action behind "Kamerindeling starten" (card #283). The browser
// calls it as `POST <page>` with a `next-action` header and the arguments as a
// JSON array, so anyone holding the action id can do the same from a console
// or curl with another organization's ids. The action itself must refuse
// callers outside the accommodation's organization before it wipes anything.

const ACTION_EXPORT = 'runAutomaticRoomAssignment';
const FORGED_ARGS = [ORG_A.accommodationId, ORG_A.tripId];
const ASSIGNMENTS_ROUTE = `/api/accommodations/${ORG_A.accommodationId}/room-assignments`;

// Next.js writes the ids of every compiled server action here (dev and build).
const MANIFEST_CANDIDATES = [
  '.next/server/server-reference-manifest.json',
  '.next/dev/server/server-reference-manifest.json',
];

const HTTP_OK = 200;

interface ManifestEntry {
  exportedName?: string;
  workers: Record<string, unknown>;
}

interface ServerReferenceManifest {
  node: Record<string, ManifestEntry>;
}

interface ActionResponse {
  status: number;
  body: string;
}

async function readManifest(): Promise<ServerReferenceManifest> {
  for (const candidate of MANIFEST_CANDIDATES) {
    try {
      return JSON.parse(await readFile(path.resolve(process.cwd(), candidate), 'utf8'));
    } catch {
      // Try the next location.
    }
  }
  throw new Error(`No server reference manifest found at ${MANIFEST_CANDIDATES.join(' or ')}`);
}

/**
 * The ids Next.js gave the action in this build, once a page using it has
 * compiled. A dev server that recompiled the action after an edit keeps the
 * stale id listed next to the live one, so there can be more than one.
 */
async function resolveActionIds(): Promise<string[]> {
  const manifest = await readManifest();
  const ids = Object.entries(manifest.node)
    .filter(([, entry]) => entry.exportedName === ACTION_EXPORT)
    .map(([id]) => id);
  expect(ids.length, `no manifest entry for ${ACTION_EXPORT}`).toBeGreaterThan(0);
  return ids;
}

/** Next.js answers an unknown (stale) action id with an empty `{}` instead of running anything. */
function wasExecuted(result: ActionResponse): boolean {
  return result.status !== HTTP_OK || result.body.trim() !== '{}';
}

/** Replays the action with every known id and returns the answers of the ones that ran. */
async function replayAction(
  request: APIRequestContext,
  actionIds: string[],
  pagePath: string,
  cookie: string,
): Promise<ActionResponse[]> {
  const results = await Promise.all(
    actionIds.map((actionId) => callAction(request, actionId, pagePath, cookie)),
  );
  const executed = results.filter(wasExecuted);
  expect(executed.length, `none of the action ids ${actionIds.join(', ')} ran`).toBeGreaterThan(0);
  return executed;
}

/** Sends one action call the way the browser does, with the forged arguments. */
async function callAction(
  request: APIRequestContext,
  actionId: string,
  pagePath: string,
  cookie: string,
): Promise<ActionResponse> {
  const response = await request.post(pagePath, {
    headers: {
      'next-action': actionId,
      accept: 'text/x-component',
      'content-type': 'text/plain;charset=UTF-8',
      ...(cookie ? { cookie } : {}),
    },
    data: JSON.stringify(FORGED_ARGS),
    maxRedirects: 0,
  });
  return { status: response.status(), body: await response.text() };
}

async function fetchOwnAssignments(request: APIRequestContext, cookie: string): Promise<unknown> {
  const response = await request.get(ASSIGNMENTS_ROUTE, { headers: { cookie } });
  expect(response.status(), 'the owner must be able to read its own assignments').toBe(HTTP_OK);
  return response.json();
}

async function loginInNewContext(browser: Browser, credentials: RoleCredentials): Promise<string> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await loginAs(page, credentials);
  const cookie = await cookieHeader(page);
  await context.close();
  return cookie;
}

function expectDenied(result: ActionResponse, reason: 'Unauthorized' | 'Forbidden'): void {
  expect(result.status, `action call got ${result.status}: ${result.body.slice(0, 200)}`).toBe(
    HTTP_OK,
  );
  expect(result.body).toContain('"success":false');
  expect(result.body).toContain(`"message":"${reason}"`);
  expect(result.body).not.toContain('"success":true');
}

test.describe('cross-org automatic room assignment action', () => {
  test('refuses a foreign organizer and a signed-out caller without touching the assignments', async ({
    browser,
    page,
    request,
  }) => {
    await loginAs(page, ORG_A_ORGANIZER);
    const ownerCookie = await cookieHeader(page);
    const actionIds = await resolveActionIds();
    const before = await fetchOwnAssignments(request, ownerCookie);

    await test.step('organizer of org B replays the action with org A ids', async () => {
      const foreignCookie = await loginInNewContext(browser, ORG_B_ORGANIZER);
      const results = await replayAction(
        request,
        actionIds,
        '/dashboard/organisator',
        foreignCookie,
      );
      results.forEach((result) => expectDenied(result, 'Forbidden'));
    });

    await test.step('signed-out caller replays the action', async () => {
      const results = await replayAction(request, actionIds, '/login', '');
      results.forEach((result) => expectDenied(result, 'Unauthorized'));
    });

    expect(await fetchOwnAssignments(request, ownerCookie)).toEqual(before);
  });
});
