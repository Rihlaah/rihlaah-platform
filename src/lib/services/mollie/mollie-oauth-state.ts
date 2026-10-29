import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Single-use state nonces for the Mollie connect flow (mollie_oauth_states,
// service role only). A state binds the callback to the organization and the
// user that started the flow. An OAuth state lives ten minutes; a Client
// Link state a day, because the organiser first creates the Mollie account
// (signup can take a while) before Mollie sends them to the same callback.

export type MollieConnectFlow = 'oauth' | 'client_link';

const STATE_TTL_MS: Record<MollieConnectFlow, number> = {
  oauth: 600_000,
  client_link: 86_400_000,
};

export interface NewOAuthState {
  organizationId: string;
  userId: string;
  flow: MollieConnectFlow;
}

export interface ConsumedOAuthState {
  organizationId: string;
  createdBy: string;
  flow: MollieConnectFlow;
}

interface OAuthStateRow {
  organization_id: string;
  created_by: string;
  flow: MollieConnectFlow;
}

export async function createOAuthState(
  params: NewOAuthState,
  now: () => number = Date.now,
): Promise<string> {
  const state = crypto.randomUUID();
  const { error } = await getSupabaseAdmin()
    .from('mollie_oauth_states')
    .insert({
      state,
      organization_id: params.organizationId,
      created_by: params.userId,
      flow: params.flow,
      expires_at: new Date(now() + STATE_TTL_MS[params.flow]).toISOString(),
    });
  if (error) {
    throw new Error(`mollie_oauth_states insert failed: ${error.message}`);
  }
  return state;
}

// One UPDATE marks the state consumed only when it is unused and unexpired,
// so two callbacks racing on the same state cannot both succeed.
export async function consumeOAuthState(
  state: string,
  now: () => number = Date.now,
): Promise<ConsumedOAuthState | null> {
  const nowIso = new Date(now()).toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from('mollie_oauth_states')
    .update({ consumed_at: nowIso })
    .eq('state', state)
    .is('consumed_at', null)
    .gt('expires_at', nowIso)
    .select('organization_id, created_by, flow')
    .maybeSingle<OAuthStateRow>();
  if (error) {
    throw new Error(`mollie_oauth_states consume failed: ${error.message}`);
  }
  return data
    ? { organizationId: data.organization_id, createdBy: data.created_by, flow: data.flow }
    : null;
}
