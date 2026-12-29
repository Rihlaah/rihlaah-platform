// The address Rihlaah sends mail from. Develop and staging set MAIL_SENDER_DOMAIN to their own domain, so
// test mail cannot hurt the reputation of the production domain. Organisations with their own
// sender never use this address (send-email.ts).

const PRODUCTION_SENDER_DOMAIN = 'mail.rihlaah.com';
const SENDER_MAILBOX = 'notifications';

export function rihlaahSenderAddress(): string {
  const domain = process.env.MAIL_SENDER_DOMAIN?.trim() || PRODUCTION_SENDER_DOMAIN;
  return `${SENDER_MAILBOX}@${domain}`;
}

/** The From header of a mail that Rihlaah sends under the given display name. */
export function rihlaahFrom(displayName: string): string {
  return `${displayName} <${rihlaahSenderAddress()}>`;
}
