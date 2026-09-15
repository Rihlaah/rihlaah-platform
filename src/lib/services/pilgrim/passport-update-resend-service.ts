import {
  fetchPilgrim,
  resendPassportUpdateLink,
} from '@/lib/services/pilgrim/passport-update-link-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type {
  SendPassportUpdateLinkOutcome,
  SendPassportUpdateLinkSkipReason,
} from '@/lib/services/pilgrim/passport-update-link-service';

// --- Types ---

export interface ResendPassportLinkResult {
  success: boolean;
  message: string;
}

// --- Messages ---

const NOT_FOUND_RESULT: ResendPassportLinkResult = {
  success: false,
  message: 'Pelgrim niet gevonden.',
};

const GENERIC_ERROR_RESULT: ResendPassportLinkResult = {
  success: false,
  message: 'Versturen is mislukt. Probeer het later opnieuw.',
};

const REASON_MESSAGES: Record<SendPassportUpdateLinkSkipReason, string> = {
  // Cannot occur via this path (resend always revokes before issuing), kept
  // for exhaustiveness so a future reuse-enabled caller still gets a message.
  active_token_exists: 'Er is al een actieve link; wacht tot deze is gebruikt of verlopen.',
  no_recipient_email: 'Geen e-mailadres bekend voor deze pelgrim of de hoofdboeker.',
  no_insufficient_trips:
    'Het paspoort voldoet voor alle toekomstige reizen; er is geen link nodig.',
  pilgrim_not_found: 'Pelgrim niet gevonden.',
};

// --- Mapping ---

function mapOutcomeToResult(outcome: SendPassportUpdateLinkOutcome): ResendPassportLinkResult {
  if (outcome.sent) {
    return { success: true, message: `Er is een nieuwe link verstuurd naar ${outcome.recipient}.` };
  }
  return { success: false, message: REASON_MESSAGES[outcome.reason] };
}

function handleUnexpectedError(error: unknown): ResendPassportLinkResult {
  if (error instanceof OrgAccessError) {
    throw error;
  }
  console.error('[passport-update-resend] failed:', error);
  return GENERIC_ERROR_RESULT;
}

// --- Orchestration ---

/**
 * Organizer-facing resend: revokes the pilgrim's existing passport-update
 * tokens and issues a fresh one, after confirming the caller belongs to the
 * pilgrim's organization. Throws `OrgAccessError` on an org-membership
 * failure so the caller (a Server Action) lets it propagate; every other
 * failure mode is mapped to a Dutch, client-safe message.
 */
export async function resendPassportUpdateLinkForOrganizer(
  pilgrimId: string,
): Promise<ResendPassportLinkResult> {
  try {
    const pilgrim = await fetchPilgrim(pilgrimId);
    if (!pilgrim) {
      return NOT_FOUND_RESULT;
    }
    await assertOrgMembership(pilgrim.organization_id);
    const outcome = await resendPassportUpdateLink(pilgrimId);
    return mapOutcomeToResult(outcome);
  } catch (error) {
    return handleUnexpectedError(error);
  }
}
