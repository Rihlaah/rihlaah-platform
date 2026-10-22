import { z } from 'zod';

const MAX_NAME_LENGTH = 100;
const ISO_DATE_LENGTH = 10;

export const pilgrimFirstNameSchema = z
  .string()
  .max(MAX_NAME_LENGTH, `Voornaam mag maximaal ${MAX_NAME_LENGTH} tekens bevatten`);

export const pilgrimLastNameSchema = z
  .string()
  .max(MAX_NAME_LENGTH, `Achternaam mag maximaal ${MAX_NAME_LENGTH} tekens bevatten`);

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, ISO_DATE_LENGTH);
}

/** A birth date is optional on the form; when present it cannot lie in the future. */
export const pilgrimBirthDateSchema = z
  .string()
  .refine((value) => value === '' || value <= todayIsoDate(), {
    message: 'Geboortedatum kan niet in de toekomst liggen',
  });

const pilgrimIdentitySchema = z.object({
  first_name: pilgrimFirstNameSchema,
  last_name: pilgrimLastNameSchema,
  date_of_birth: pilgrimBirthDateSchema,
});

/** Returns the first Dutch validation message for the identity fields, or null when valid. */
export function validatePilgrimIdentity(input: {
  first_name: string;
  last_name: string;
  date_of_birth: string;
}): string | null {
  const result = pilgrimIdentitySchema.safeParse(input);
  return result.success ? null : (result.error.issues[0]?.message ?? null);
}
