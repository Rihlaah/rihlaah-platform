import 'server-only';

import { after } from 'next/server';

import { sendAlert } from '@/lib/monitoring/alert';
import { type BookingHostRow, readBookingHosts } from '@/lib/repositories/booking-host-repository';
import { setDatabaseBookingDomains } from '@/lib/utils/booking-domain-utils';

// Card #807: loads the booking domains of the database for the synchronous helpers in
// booking-domain-utils. Every server entry point that uses them awaits this first.
// The list decides where a payment may return to and which hosts serve the booking flow:
// a failed read never adds a host, and keeps the last good list for 15 minutes only, so a
// removed host cannot stay allowed for as long as the database is unreadable.

const CACHE_MS = 60_000;
const RETRY_AFTER_FAILURE_MS = 5000;
const MAX_AGE_MS = 900_000;
const FIRST_LOAD_WAIT_MS = 1000;
const ALERT_WINDOW_MINUTES = 60;
const STALE_EVENT = 'booking-domains.stale';

/** Keeps a task alive after the response: `after` of next/server, or `waitUntil` in the proxy. */
export type KeepAlive = (task: Promise<unknown>) => void;

let domains = new Map<string, string>();
let loadedAt: number | null = null;
let freshUntil = 0;
let lastReadFailed = false;
let staleReported = false;
let pending: Promise<void> | null = null;

/** Whether this instance has a database list that is young enough to use. */
export function hasBookingDomainList(): boolean {
  return loadedAt !== null && Date.now() - loadedAt < MAX_AGE_MS;
}

function toDomains(rows: BookingHostRow[]): Map<string, string> {
  const sorted = [...rows].sort((left, right) => left.host.localeCompare(right.host));
  return new Map(sorted.map((row) => [row.host.toLowerCase(), row.organization_slug]));
}

// A function that is missing after a good read is a failed read, not an empty list.
async function readDomains(): Promise<Map<string, string>> {
  const read = await readBookingHosts();
  if (read.kind === 'rows') {
    return toDomains(read.rows);
  }
  if (domains.size > 0) {
    throw new Error('site_booking_hosts is gone after a good read');
  }
  return new Map();
}

async function refresh(): Promise<void> {
  try {
    domains = await readDomains();
    loadedAt = Date.now();
    freshUntil = loadedAt + CACHE_MS;
    lastReadFailed = false;
    staleReported = false;
  } catch (error) {
    console.error('[booking-domains] read failed:', error instanceof Error ? error.message : error);
    freshUntil = Date.now() + RETRY_AFTER_FAILURE_MS;
    lastReadFailed = true;
  }
}

// Where nothing can keep the task alive (no request scope) it is awaited instead.
async function keep(task: Promise<unknown>, keepAlive: KeepAlive): Promise<void> {
  try {
    keepAlive(task);
  } catch {
    await task;
  }
}

async function startRefreshWhenDue(keepAlive: KeepAlive): Promise<void> {
  if (Date.now() < freshUntil || pending) {
    return;
  }
  pending = refresh().finally(() => {
    pending = null;
  });
  await keep(pending, keepAlive);
}

async function waitBriefly(task: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, FIRST_LOAD_WAIT_MS);
  });
  await Promise.race([task, limit]);
  clearTimeout(timer);
}

/** Once per outage: the database hosts were switched off because the list grew too old. */
async function reportStaleList(keepAlive: KeepAlive): Promise<void> {
  if (!lastReadFailed || loadedAt === null || hasBookingDomainList() || staleReported) {
    return;
  }
  staleReported = true;
  console.error('[booking-domains] list older than 15 minutes, database hosts are off');
  const alert = sendAlert({
    severity: 'P2',
    eventKey: STALE_EVENT,
    title: 'Booking domains unreadable for 15 minutes, database domains are off',
    dedupKey: STALE_EVENT,
    dedupWindowMinutes: ALERT_WINDOW_MINUTES,
  });
  await keep(alert, keepAlive);
}

/**
 * Never throws: without the database the environment entries remain. Answers from the list it
 * has and refreshes behind the answer. Only without a usable list, and while the reads are not
 * failing (first load, or a quiet instance), it waits for the read, at most 1 second.
 */
export async function ensureBookingDomainsLoaded(keepAlive: KeepAlive = after): Promise<void> {
  const mustWait = !lastReadFailed && !hasBookingDomainList();
  await startRefreshWhenDue(keepAlive);
  if (mustWait && pending) {
    await waitBriefly(pending);
  }
  await reportStaleList(keepAlive);
  setDatabaseBookingDomains(hasBookingDomainList() ? domains : new Map());
}
