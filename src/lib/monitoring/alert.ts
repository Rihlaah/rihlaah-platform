import 'server-only';

import { withFunctionRegion } from '@/lib/supabase/function-region';

/**
 * Server-only client for the backend `alert-ingest` Edge Function
 * (card #156 — monitoring, logging & alerting).
 *
 * `sendAlert` never throws, so awaiting it cannot break the caller's business
 * path. Serverless callers must await it: the function is frozen once the
 * response is returned, and an un-awaited alert never leaves. It is a silent no-op when `NEXT_PUBLIC_SUPABASE_URL` or
 * `ALERT_INGEST_SECRET` are absent (local dev, CI, or before the manual
 * secret setup documented in the monitoring report).
 */

const ALERT_INGEST_PATH = '/functions/v1/alert-ingest';
// Covers a cold start of alert-ingest (2.7 s measured on develop, card #319).
const ALERT_TIMEOUT_MS = 10_000;

export type AlertSeverity = 'P1' | 'P2' | 'P3' | 'P4';

export interface SendAlertOptions {
  severity: AlertSeverity;
  eventKey: string;
  title: string;
  message?: string;
  context?: Record<string, unknown>;
  bookingId?: string;
  organizationId?: string;
  tripId?: string;
  dedupKey?: string;
  dedupWindowMinutes?: number;
}

/**
 * Matches the backend `alert-ingest` parser's contract exactly (camelCase).
 * `source` is intentionally omitted — the backend ignores it and always
 * forces `source: 'platform'` for this endpoint server-side.
 */
interface AlertIngestPayload {
  severity: AlertSeverity;
  eventKey: string;
  title: string;
  message?: string;
  context: Record<string, unknown>;
  bookingId?: string;
  organizationId?: string;
  tripId?: string;
  dedupKey?: string;
  dedupWindowMinutes?: number;
}

function getAlertIngestUrl(): string | null {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return baseUrl ? withFunctionRegion(`${baseUrl}${ALERT_INGEST_PATH}`) : null;
}

function buildAlertPayload(options: SendAlertOptions): AlertIngestPayload {
  return {
    severity: options.severity,
    eventKey: options.eventKey,
    title: options.title,
    message: options.message,
    context: options.context ?? {},
    bookingId: options.bookingId,
    organizationId: options.organizationId,
    tripId: options.tripId,
    dedupKey: options.dedupKey,
    dedupWindowMinutes: options.dedupWindowMinutes,
  };
}

async function postAlert(url: string, secret: string, payload: AlertIngestPayload): Promise<void> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ALERT_TIMEOUT_MS);
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-alert-secret': secret },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Reports an event to the shared `monitoring_events` table via the backend
 * `alert-ingest` Edge Function, which fans out to email/WhatsApp per the
 * severity tier. Intended to be called without `await` at error/catch sites
 * ("fire-and-forget") so alerting can never add latency to — or break — the
 * response the caller already owes its own client.
 */
export async function sendAlert(options: SendAlertOptions): Promise<void> {
  const url = getAlertIngestUrl();
  const secret = process.env.ALERT_INGEST_SECRET;
  if (!url || !secret) {
    return;
  }

  try {
    await postAlert(url, secret, buildAlertPayload(options));
  } catch (error) {
    console.error('[monitoring/alert] failed to send alert:', error);
  }
}
