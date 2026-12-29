import 'server-only';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import {
  type HajjRefusalCode,
  isHajjRefusalCode,
} from '@/lib/services/hajj-registration-actions/refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type {
  HajjConversionPreviewRpc,
  HajjConversionRpc,
  HajjRemovalReason,
  HajjRemovalRpc,
} from '@/lib/services/hajj-conversion/conversion-types';

// Cards #772 and #773: the database functions of the Hajj conversion. They run with the service
// role and check no organiser: the caller has read the registration or the trip as the signed-in
// organiser before.

export type HajjConversionRpcResult<T> =
  { ok: true; data: T } | { ok: false; code: HajjRefusalCode; details: string | null };

async function callConversionFunction<T>(
  name: string,
  args: Record<string, unknown>,
): Promise<HajjConversionRpcResult<T>> {
  const { data, error } = await getSupabaseAdmin().rpc(name, args);
  if (!error) {
    return { ok: true, data: data as T };
  }
  if (isAppDisabled(error)) {
    return { ok: false, code: 'APP_DISABLED', details: null };
  }
  if (isHajjRefusalCode(error.message)) {
    return { ok: false, code: error.message, details: error.details ?? null };
  }
  throw new Error(`Hajj conversion: ${name} failed: ${error.message}`);
}

/** What converting would do; writes nothing. */
export function previewHajjConversionRpc(registrationId: string) {
  return callConversionFunction<HajjConversionPreviewRpc>('rpc_preview_hajj_conversion', {
    p_registration_id: registrationId,
  });
}

export function convertHajjRegistrationRpc(input: {
  registrationId: string;
  actorAuthUserId: string;
}) {
  return callConversionFunction<HajjConversionRpc>('rpc_convert_hajj_registration', {
    p_registration_id: input.registrationId,
    p_actor_auth_user_id: input.actorAuthUserId,
  });
}

export function removeHajjPilgrimRpc(input: {
  tripId: string;
  pilgrimId: string;
  reason: HajjRemovalReason | null;
}) {
  return callConversionFunction<HajjRemovalRpc>('rpc_remove_hajj_pilgrim', {
    p_trip_id: input.tripId,
    p_pilgrim_id: input.pilgrimId,
    p_reason: input.reason,
  });
}
