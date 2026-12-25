/** Card #819: Rihlaah's address for account mails (activation, added to an organisation). */
export const ACCOUNT_SENDER_ADDRESS = 'account@mail.rihlaah.com';

export function accountFromHeader(name: string): string {
  return `${name} <${ACCOUNT_SENDER_ADDRESS}>`;
}
