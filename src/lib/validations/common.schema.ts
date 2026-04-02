import { z } from 'zod';

const MAX_NAME_LENGTH = 100;
const MAX_PHONE_LENGTH = 20;

export const emailSchema = z
  .string()
  .email('Ongeldig e-mailadres')
  .transform((value) => value.trim().toLowerCase());

export const uuidSchema = z.string().uuid('Ongeldig ID');

export const dutchNameSchema = z.string().min(1, 'Naam is verplicht').max(MAX_NAME_LENGTH);

export const phoneSchema = z.string().max(MAX_PHONE_LENGTH).optional();

export const dutchStatusSchema = z.enum(['actief', 'inactief', 'pending']);

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ongeldig datumformaat (YYYY-MM-DD)');
