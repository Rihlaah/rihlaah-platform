import { z } from 'zod';

import { uuidSchema } from '@/lib/validations/common.schema';

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const requiredIsoDate = z
  .string()
  .min(1, 'pilgrim_birthdate is required')
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'pilgrim_birthdate must be ISO format YYYY-MM-DD');

const numericString = optionalString.refine(
  (value) => value === undefined || !Number.isNaN(Number(value)),
  { message: 'Amount must be a number' },
);

export const csvBookingRowSchema = z.object({
  booking_reference: z.string().min(1, 'booking_reference is required'),
  trip_id: uuidSchema,
  pilgrim_first_name: z.string().min(1, 'pilgrim_first_name is required'),
  pilgrim_last_name: z.string().min(1, 'pilgrim_last_name is required'),
  pilgrim_email: z.string().email('pilgrim_email must be a valid email'),
  pilgrim_phone: optionalString,
  pilgrim_gender: z
    .enum(['male', 'female'])
    .optional()
    .or(z.literal('').transform(() => undefined)),
  pilgrim_birthdate: requiredIsoDate,
  pilgrim_address: z.string().min(1, 'pilgrim_address is required'),
  pilgrim_postal_code: z.string().min(1, 'pilgrim_postal_code is required'),
  pilgrim_city: z.string().min(1, 'pilgrim_city is required'),
  pilgrim_country: optionalString,
  room_type_count_id: uuidSchema,
  room_type_label: z.string().min(1, 'room_type_label is required'),
  payment_method: z.enum(['full', 'deposit']),
  extra_codes: optionalString,
  total_amount: numericString,
});

export type ValidatedCsvBookingRow = z.infer<typeof csvBookingRowSchema>;
