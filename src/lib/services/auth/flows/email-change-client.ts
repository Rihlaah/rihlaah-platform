import { withCaptchaToken } from '@/lib/captcha/captcha-request-body';

import {
  INVALID_EMAIL_MESSAGE,
  type LinkTokenStatus,
  toLinkTokenStatus,
} from './auth-flow-messages';
import {
  callAuthAction,
  callAuthActionWithSession,
  callAuthFunction,
  type FlowResult,
} from './auth-function-call';
import { proofBody, proofMessages, type ReauthProofInput } from './reauth-proof';

// Card #587: changing one's own login address. The request answers the same
// for every address (the backend sends the mail, or not, in the background);
// the two link functions never consume a token before the button is pressed.

export type EmailChangeLinkPurpose = 'email_change' | 'email_change_cancel';

const REQUEST_MESSAGES = { invalid_request: INVALID_EMAIL_MESSAGE } as const;

export function requestEmailChange(
  newEmail: string,
  proof: ReauthProofInput,
  captchaToken?: string | null,
): Promise<FlowResult> {
  return callAuthActionWithSession({
    name: 'request-email-change',
    body: withCaptchaToken({ new_email: newEmail.trim(), ...proofBody(proof) }, captchaToken),
    messages: { ...REQUEST_MESSAGES, ...proofMessages(proof) },
  });
}

export async function validateEmailChangeToken(
  token: string,
  purpose: EmailChangeLinkPurpose,
): Promise<FlowResult<LinkTokenStatus>> {
  const answer = await callAuthFunction({
    name: 'validate-email-change-token',
    body: { token, purpose },
  });
  return answer.ok ? { ok: true, data: toLinkTokenStatus(answer.data.status) } : answer;
}

/** Changes the address and ends every session. Only ever called by the button. */
export function confirmEmailChange(token: string): Promise<FlowResult> {
  return callAuthAction({ name: 'confirm-email-change', body: { token } });
}

/** Puts the old address back and ends every session. Only ever called by the button. */
export function cancelEmailChange(token: string): Promise<FlowResult> {
  return callAuthAction({ name: 'cancel-email-change', body: { token } });
}
