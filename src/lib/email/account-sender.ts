import { rihlaahFrom, rihlaahSenderAddress } from './rihlaah-sender';
import { fromHeaderOf } from './sender-name';

// Card #819: account mails leave from the one Rihlaah sender address of the environment. Rihlaah's
// own (to platform logins) are named Rihlaah; a company without its own sender is named as itself.

export function rihlaahAccountFrom(): string {
  return rihlaahFrom('Rihlaah');
}

export function companyAccountFromHeader(companyName: string): string {
  return fromHeaderOf(companyName, rihlaahSenderAddress());
}
