import { fromHeaderOf } from './sender-name';

// Card #819: `account@` is the address organizers must be able to trust, so only Rihlaah's own
// account mails (to platform logins) carry it. A company without its own sender mails from the
// address of its other mails: a company called "Rihlaah Support" must not look like Rihlaah.

export const RIHLAAH_ACCOUNT_FROM = 'Rihlaah <account@mail.rihlaah.com>';
const COMPANY_SENDER_ADDRESS = 'bookings@mail.rihlaah.com';

export function companyAccountFromHeader(companyName: string): string {
  return fromHeaderOf(companyName, COMPANY_SENDER_ADDRESS);
}
