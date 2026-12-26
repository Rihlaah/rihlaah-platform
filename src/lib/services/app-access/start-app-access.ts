import { type AppStatusScope, fetchAppStatuses } from '@/lib/repositories/app-access-repository';
import { lacksAccountPages } from '@/lib/services/auth/account-activation-service';

import {
  type AppAccessRunScope,
  reportFailedAppAccessRun,
  requestAppAccessRun,
} from './app-access-run';

import type { PilgrimAppStatus } from '@/lib/types/app-access';

export interface StartedAppAccess {
  /** As they were when the run started: `mail_pending` = the start mail goes out now. */
  statuses: PilgrimAppStatus[];
  /** Pilgrims whose start mail cannot go out: their app has no account pages (card #819). */
  withoutAccountPages: ReadonlySet<string>;
}

interface StartAppAccessInput {
  organizationId: string;
  scope: AppAccessRunScope;
  /** Only report on these pilgrims; absent: on everyone in the scope. */
  pilgrimIds?: readonly string[];
}

export const getsStartMail = ({ reason }: PilgrimAppStatus): boolean => reason === 'mail_pending';

async function findPilgrimsWithoutAccountPages(
  statuses: PilgrimAppStatus[],
): Promise<ReadonlySet<string>> {
  const waiting = statuses.filter(getsStartMail);
  const userIds = [...new Set(waiting.map(({ userId }) => userId))].filter((id) => id !== null);
  const lacking = await Promise.all(
    userIds.map(async (userId) => ((await lacksAccountPages(userId)) ? userId : null)),
  );
  return new Set(
    waiting.filter(({ userId }) => lacking.includes(userId)).map(({ pilgrimId }) => pilgrimId),
  );
}

async function readStart(input: StartAppAccessInput): Promise<StartedAppAccess> {
  const all = await fetchAppStatuses(input.organizationId, input.scope);
  const statuses = input.pilgrimIds
    ? all.filter(({ pilgrimId }) => input.pilgrimIds?.includes(pilgrimId))
    : all;
  return { statuses, withoutAccountPages: await findPilgrimsWithoutAccountPages(statuses) };
}

/**
 * Applies the access rule to a trip or booking and tells who gets a start mail. The answer is read
 * first, because the run sends the mails; the run starts whether or not the read worked.
 */
export async function startAppAccess(input: StartAppAccessInput): Promise<StartedAppAccess> {
  try {
    return await readStart(input);
  } finally {
    await requestAppAccessRun(input.scope);
  }
}

/** Never throws, for work that stands whatever happens to the access; null: it failed. */
export async function startAppAccessSafely(
  input: StartAppAccessInput,
): Promise<StartedAppAccess | null> {
  try {
    return await startAppAccess(input);
  } catch (error: unknown) {
    reportFailedAppAccessRun(input.scope, error);
    return null;
  }
}

/** For a pilgrim without a known trip or booking, e.g. one who just got an own account. */
export async function startAppAccessOfPilgrim(
  organizationId: string,
  pilgrimId: string,
): Promise<StartedAppAccess> {
  const scope: AppStatusScope = { pilgrimId };
  const statuses = await fetchAppStatuses(organizationId, scope);
  const withoutAccountPages = await findPilgrimsWithoutAccountPages(statuses);
  // One run mails the account for all its trips.
  const next = statuses.find(getsStartMail);
  if (next) {
    await requestAppAccessRun({ tripId: next.tripId });
  }
  return { statuses, withoutAccountPages };
}
