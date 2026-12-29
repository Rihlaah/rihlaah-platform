import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingRpcError, BookingTokenError, BookingValidationError } from './booking-errors';

import type { LocalizedMessage } from './booking-errors';

/**
 * Card #647: which persons a completion token may fill in. Backend ticket 13
 * (B30) answers it through `rpc_booking_completion_view(p_token)`. A full token
 * covers every person of the booking, a partial token (made after an amendment)
 * only the listed `booking_pilgrim_ids`.
 */
export interface CompletionTokenScope {
  isPartial: boolean;
  /** Only meaningful when `isPartial`; empty for a full token. */
  bookingPilgrimIds: string[];
}

export const ALL_PERSONS_SCOPE: CompletionTokenScope = { isPartial: false, bookingPilgrimIds: [] };

const MISSING_FUNCTION_CODES = ['PGRST202', '42883'];
const TOKEN_INVALID_MARKER = 'COMPLETION_TOKEN_INVALID';

interface RpcFailure {
  code?: string;
  message?: string;
}

/** An older backend without the RPC: PostgREST answers PGRST202 / Postgres 42883. */
export function isMissingRpcError(error: RpcFailure): boolean {
  if (error.code && MISSING_FUNCTION_CODES.includes(error.code)) {
    return true;
  }
  return /could not find the function|schema cache/i.test(error.message ?? '');
}

function parseScope(data: unknown): CompletionTokenScope {
  const view = (Array.isArray(data) ? data[0] : data) as {
    is_partial?: boolean;
    booking_pilgrim_ids?: unknown;
  } | null;
  if (!view || view.is_partial !== true) {
    return ALL_PERSONS_SCOPE;
  }
  const ids = Array.isArray(view.booking_pilgrim_ids) ? view.booking_pilgrim_ids : [];
  return { isPartial: true, bookingPilgrimIds: ids.filter((id) => typeof id === 'string') };
}

export async function fetchCompletionTokenScope(token: string): Promise<CompletionTokenScope> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_booking_completion_view', {
    p_token: token,
  });
  if (error) {
    if (isMissingRpcError(error)) {
      return ALL_PERSONS_SCOPE;
    }
    if (error.message?.includes(TOKEN_INVALID_MARKER)) {
      throw new BookingTokenError({ key: 'public.completeProfile.api.invalidLink' });
    }
    throw new BookingRpcError(`Completion view failed: ${error.message ?? 'Unknown error'}`);
  }
  return parseScope(data);
}

interface ScopeCheck {
  scope: CompletionTokenScope;
  submittedIds: string[];
  /** Completion needs exactly the token's persons; a draft may send a subset. */
  requireAll: boolean;
}

// Card #703: the sentences are catalog keys, answered in the language of the request.
const OUT_OF_SCOPE_MESSAGE: LocalizedMessage = {
  key: 'public.completeProfile.api.personsOutOfScope',
};
const COUNT_MESSAGE: LocalizedMessage = { key: 'public.completeProfile.api.personsCountMismatch' };

/** No-op for a full token. A partial token accepts only its own persons. */
export function assertPersonsWithinScope(check: ScopeCheck): void {
  if (!check.scope.isPartial) {
    return;
  }
  const allowed = new Set(check.scope.bookingPilgrimIds);
  if (check.submittedIds.some((id) => !allowed.has(id))) {
    throw new BookingValidationError(OUT_OF_SCOPE_MESSAGE);
  }
  const submitted = new Set(check.submittedIds);
  if (check.requireAll && submitted.size !== allowed.size) {
    throw new BookingValidationError(COUNT_MESSAGE);
  }
}

export function bookingPilgrimIdsOf(pilgrims: Array<Record<string, unknown>>): string[] {
  return pilgrims
    .map((pilgrim) => pilgrim.booking_pilgrim_id)
    .filter((id): id is string => typeof id === 'string');
}
