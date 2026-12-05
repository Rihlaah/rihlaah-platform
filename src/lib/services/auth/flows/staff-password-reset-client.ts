import { callAuthActionWithSession, type FlowResult } from './auth-function-call';

// Card #587: an organizer (or admin) sends a reset mail to a person of their
// organization. The backend resolves the login address and sends the mail;
// the browser never sees or chooses the address.

export type StaffResetTable = 'users' | 'guides' | 'pilgrims';

export interface StaffResetTarget {
  table: StaffResetTable;
  id: string;
}

export function sendPasswordReset(target: StaffResetTarget): Promise<FlowResult> {
  return callAuthActionWithSession({ name: 'send-password-reset', body: { target } });
}
