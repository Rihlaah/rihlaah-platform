export const INVALID_EMAIL_MESSAGE = 'Voer een geldig e-mailadres in';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface OrganizationEmailFields {
  email?: string;
  contact_email?: string;
  billing_email?: string;
}

export type OrganizationEmailErrors = Partial<Record<keyof OrganizationEmailFields, string>>;

function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

function isFilled(value: string | undefined): value is string {
  return !!value && value.trim() !== '';
}

export function validateOrganizationEmails(
  fields: OrganizationEmailFields,
): OrganizationEmailErrors {
  const errors: OrganizationEmailErrors = {};
  if (!isValidEmail(fields.email ?? '')) {
    errors.email = INVALID_EMAIL_MESSAGE;
  }
  if (isFilled(fields.contact_email) && !isValidEmail(fields.contact_email)) {
    errors.contact_email = INVALID_EMAIL_MESSAGE;
  }
  if (isFilled(fields.billing_email) && !isValidEmail(fields.billing_email)) {
    errors.billing_email = INVALID_EMAIL_MESSAGE;
  }
  return errors;
}
