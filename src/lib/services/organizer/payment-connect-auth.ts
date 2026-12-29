import { authenticateOrganizer } from './organizer-auth';

/**
 * Guard of the Stripe and Mollie connect routes (card #818). They change where
 * a company's money goes, so the company is never guessed: the page sends the
 * one it shows, and an organizer of several companies is refused without it.
 */
export function authenticatePaymentConnect(headers: Headers) {
  return authenticateOrganizer(headers.get('authorization'), headers.get('x-organization-id'), {
    refuseAmbiguousOrganization: true,
  });
}
