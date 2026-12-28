import { sendAlert } from '@/lib/monitoring/alert';
import { withFunctionRegion } from '@/lib/supabase/function-region';

// Card #826: the one way the platform gives pilgrims access. The edge function
// update-pilgrim-status applies the access rule to a trip or a booking, sends the start mails and
// then switches the accounts on. It answers 202 as soon as the run has started.

const EDGE_FUNCTION_PATH = '/functions/v1/update-pilgrim-status';

export type AppAccessRunScope = { tripId: string } | { bookingId: string };

function requiredEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing ${name} environment variable`);
  }
  return value;
}

function toBody(scope: AppAccessRunScope) {
  return 'tripId' in scope ? { trip_id: scope.tripId } : { booking_id: scope.bookingId };
}

/** Throws when the run was not accepted; the nightly job then picks it up. */
export async function requestAppAccessRun(scope: AppAccessRunScope): Promise<void> {
  const baseUrl = requiredEnv('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = requiredEnv('SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY);
  const response = await fetch(withFunctionRegion(`${baseUrl}${EDGE_FUNCTION_PATH}`), {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(toBody(scope)),
  });
  if (!response.ok) {
    throw new Error(`Edge Function returned HTTP ${response.status}`);
  }
}

/** For a run that failed after work that stands: reported, and left to the nightly job. */
export function reportFailedAppAccessRun(scope: AppAccessRunScope, error: unknown): void {
  console.error('[app-access] run failed:', error);
  void sendAlert({
    severity: 'P3',
    eventKey: 'app-access.run-failed',
    title: 'Start mails wait for the nightly job: the app access run was not started',
    context: { ...scope },
  });
}

export async function requestAppAccessRunSafely(scope: AppAccessRunScope): Promise<void> {
  try {
    await requestAppAccessRun(scope);
  } catch (error: unknown) {
    reportFailedAppAccessRun(scope, error);
  }
}
