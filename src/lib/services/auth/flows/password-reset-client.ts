import {
  INVALID_EMAIL_MESSAGE,
  type LinkTokenStatus,
  toLinkTokenStatus,
} from './auth-flow-messages';
import { callAuthAction, callAuthFunction, type FlowResult } from './auth-function-call';

// Card #587: the three public password-reset functions. The token only
// travels in a POST body; validating never uses it up.

const FORGOT_MESSAGES = { invalid_request: INVALID_EMAIL_MESSAGE } as const;

/** The same answer for every address: the backend never says if one has an account. */
export function requestPasswordReset(email: string): Promise<FlowResult> {
  return callAuthAction({
    name: 'forgot-password',
    body: { email: email.trim(), platform: 'web' },
    messages: FORGOT_MESSAGES,
  });
}

export async function validateResetToken(token: string): Promise<FlowResult<LinkTokenStatus>> {
  const answer = await callAuthFunction({ name: 'validate-reset-token', body: { token } });
  return answer.ok ? { ok: true, data: toLinkTokenStatus(answer.data.status) } : answer;
}

/** Sets the new password and uses up the token. Only ever called on submit. */
export function resetPassword(token: string, password: string): Promise<FlowResult> {
  return callAuthAction({ name: 'reset-password', body: { token, password } });
}
