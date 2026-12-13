import { callAuthActionWithSession, type FlowResult } from './auth-function-call';
import { proofBody, proofMessages, type ReauthProofInput } from './reauth-proof';

// Card #587: the signed-in user's own password. The backend re-checks the
// current password in the same request; this module only calls and translates.

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

/** Keeps this session, ends the others. */
export function changePassword(input: ChangePasswordInput): Promise<FlowResult> {
  return callAuthActionWithSession({
    name: 'change-password',
    body: { current_password: input.currentPassword, new_password: input.newPassword },
  });
}

/** Ends every session, this one too. The caller then signs out locally. */
export function signOutEverywhere(proof: ReauthProofInput): Promise<FlowResult> {
  return callAuthActionWithSession({
    name: 'sign-out-everywhere',
    body: proofBody(proof),
    messages: proofMessages(proof),
  });
}
