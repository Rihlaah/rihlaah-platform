import { z } from 'zod';

import { dateStringSchema, uuidSchema } from '@/lib/validations/common.schema';

/**
 * Body of the "Boeking wijzigen" wizard (card #645), shared by
 * `POST …/amendments/preview` and `POST …/amendments` (ticket 14). The client
 * never sends a price: everything is priced server-side from the booking and
 * the trip configuration. `expected_total`, `credit_choice` and
 * `send_payment_link` are read by the apply route only.
 */

const MAX_TEXT_LENGTH = 200;
const MAX_ITEMS = 50;

const textSchema = z.string().trim().min(1).max(MAX_TEXT_LENGTH);
const optionalEmailSchema = z.string().trim().email().max(MAX_TEXT_LENGTH).nullable().optional();
const moneySchema = z.number().finite().min(0);

export const amendmentGenderSchema = z.enum(['male', 'female']);

const personDataShape = {
  first_name: textSchema,
  last_name: textSchema,
  gender: amendmentGenderSchema,
  date_of_birth: dateStringSchema,
  email: optionalEmailSchema,
};

export const amendmentAddSchema = z.object({
  client_ref: textSchema,
  ...personDataShape,
  person_type_label: textSchema,
});

export const amendmentRemoveSchema = z.object({
  booking_pilgrim_id: uuidSchema,
  extras: z.enum(['drop', 'reassign']).default('drop'),
  // booking_pilgrim_id of a remaining person or client_ref of an added one.
  reassign_to: textSchema.nullable().optional(),
});

export const amendmentReplaceSchema = z.object({
  booking_pilgrim_id: uuidSchema,
  ...personDataShape,
});

// A person is addressed by booking_pilgrim_id (existing) or client_ref (added).
const personRefShape = {
  booking_pilgrim_id: uuidSchema.nullable().optional(),
  client_ref: textSchema.nullable().optional(),
};

export const amendmentRoomChangeSchema = z
  .object({ ...personRefShape, room_type_count_id: uuidSchema })
  .refine((change) => Boolean(change.booking_pilgrim_id) !== Boolean(change.client_ref), {
    message: 'room_changes needs exactly one of booking_pilgrim_id or client_ref',
  });

// No person at all = a booking-level (not yet assigned) quantity.
export const amendmentExtrasChangeSchema = z
  .object({
    ...personRefShape,
    extra_code: textSchema,
    quantity: z.number().int().min(0).max(MAX_ITEMS),
  })
  .refine((change) => !(change.booking_pilgrim_id && change.client_ref), {
    message: 'extras_changes takes booking_pilgrim_id or client_ref, not both',
  });

export const amendmentDiscountSchema = z
  .object({
    action: z.enum(['keep', 'apply', 'replace', 'remove']),
    code: textSchema.nullable().optional(),
  })
  .refine((discount) => !['apply', 'replace'].includes(discount.action) || !!discount.code, {
    message: 'apply and replace need a code',
  });

// Shape decided in DECISIONS B19 (euros).
export const amendmentCreditChoiceSchema = z.object({
  type: z.enum(['full', 'partial', 'none', 'keep']),
  online_amount: moneySchema.default(0),
  cash_amount: moneySchema.default(0),
  retained_amount: moneySchema.default(0),
});

export const amendmentRequestSchema = z.object({
  expected_version: z.number().int().min(0),
  trip_change: z.object({ to_trip_id: uuidSchema }).nullable().optional(),
  add: z.array(amendmentAddSchema).max(MAX_ITEMS).default([]),
  remove: z.array(amendmentRemoveSchema).max(MAX_ITEMS).default([]),
  replace: z.array(amendmentReplaceSchema).max(MAX_ITEMS).default([]),
  // booking_pilgrim_id or client_ref of the new main booker; null = unchanged.
  main_booker: textSchema.nullable().optional(),
  room_changes: z.array(amendmentRoomChangeSchema).max(MAX_ITEMS).default([]),
  extras_changes: z.array(amendmentExtrasChangeSchema).max(MAX_ITEMS).default([]),
  discount: amendmentDiscountSchema.default({ action: 'keep' }),
  expected_total: moneySchema.optional(),
  credit_choice: amendmentCreditChoiceSchema.optional(),
  send_payment_link: z.boolean().optional(),
});

export type AmendmentRequest = z.infer<typeof amendmentRequestSchema>;
export type AmendmentAdd = z.infer<typeof amendmentAddSchema>;
export type AmendmentRemove = z.infer<typeof amendmentRemoveSchema>;
export type AmendmentReplace = z.infer<typeof amendmentReplaceSchema>;
export type AmendmentRoomChange = z.infer<typeof amendmentRoomChangeSchema>;
export type AmendmentExtrasChange = z.infer<typeof amendmentExtrasChangeSchema>;
export type AmendmentDiscountAction = AmendmentRequest['discount']['action'];
export type AmendmentCreditChoice = z.infer<typeof amendmentCreditChoiceSchema>;
