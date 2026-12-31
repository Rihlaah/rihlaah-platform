import { z } from 'zod';

import { HAJJ_POTENTIAL_STATUSES } from '@/lib/services/hajj-potentials/potential-types';

import { MAX_COMMENT_LENGTH } from './hajj-potential-limits';

// Card #860: what the organiser may save on a potential. Saving is partial, so only the types and
// lengths are checked here; the registration rules run when it is moved to the registrations.

const MAX_TEXT = 300;
const MAX_ANSWER = 500;
const MAX_COMPANIONS = 49;

const text = z.string().max(MAX_TEXT).nullable().optional();
const tick = z.boolean().nullable().optional();

const correctionsSchema = z.strictObject({
  first_name: text,
  last_name: text,
  gender: text,
  email: text,
  phone: text,
  passport_number: text,
  companion_count: z.number().int().min(0).max(MAX_COMPANIONS).nullable().optional(),
  registered_for: text,
  contact_relation: text,
  contact_first_name: text,
  contact_last_name: text,
  nusuk_status: text,
  wheelchair: text,
  nationality: text,
  passport_expiry_date: text,
  call_me: tick,
  news_mail: tick,
  news_wa: tick,
  custom_answers: z
    .record(
      z.string().regex(/^[a-z0-9_]{1,40}$/),
      z.union([z.string().max(MAX_ANSWER), z.boolean()]),
    )
    .nullable()
    .optional(),
});

export const potentialChangeSchema = z
  .strictObject({
    status: z.enum(HAJJ_POTENTIAL_STATUSES).optional(),
    corrections: correctionsSchema.optional(),
  })
  .refine((change) => change.status !== undefined || change.corrections !== undefined);

export const potentialCommentSchema = z.strictObject({
  body: z.string().trim().min(1).max(MAX_COMMENT_LENGTH),
});
