import 'server-only';

import { type BookingHostRow, readBookingHosts } from '@/lib/repositories/booking-host-repository';
import { setDatabaseBookingDomains } from '@/lib/utils/booking-domain-utils';

// Card #807: loads the booking domains of the database for the synchronous helpers in
// booking-domain-utils. Every server entry point that uses them awaits this first.
// The list decides where a payment may return to and which hosts serve the booking flow:
// a failed read never adds a host and never drops one of the last good list.

const CACHE_MS = 60_000;
const RETRY_AFTER_FAILURE_MS = 5000;

let lastGood = new Map<string, string>();
let freshUntil = 0;
let pending: Promise<void> | null = null;

function toDomains(rows: BookingHostRow[]): Map<string, string> {
  const sorted = [...rows].sort((left, right) => left.host.localeCompare(right.host));
  return new Map(sorted.map((row) => [row.host.toLowerCase(), row.organization_slug]));
}

// A function that is missing after a good read is a failed read, not an empty list.
async function readDomains(): Promise<Map<string, string>> {
  const read = await readBookingHosts();
  return read.kind === 'rows' ? toDomains(read.rows) : lastGood;
}

async function refresh(): Promise<void> {
  try {
    lastGood = await readDomains();
    freshUntil = Date.now() + CACHE_MS;
  } catch (error) {
    console.error('[booking-domains] read failed:', error instanceof Error ? error.message : error);
    freshUntil = Date.now() + RETRY_AFTER_FAILURE_MS;
  }
}

/** Never throws: without the database the environment entries and the last good list remain. */
export async function ensureBookingDomainsLoaded(): Promise<void> {
  if (Date.now() >= freshUntil) {
    pending ??= refresh().finally(() => {
      pending = null;
    });
    await pending;
  }
  setDatabaseBookingDomains(lastGood);
}
