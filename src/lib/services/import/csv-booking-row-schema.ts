import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

function requiredText(column: string) {
  const message = `${column} is verplicht`;
  return z.string({ error: message }).min(1, { error: message, abort: true });
}

function uuidColumn(column: string) {
  return z.string({ error: `${column} is verplicht` }).uuid(`${column} is geen geldige UUID`);
}

function oneOf<const Values extends readonly [string, ...string[]]>(
  column: string,
  values: Values,
) {
  return z.enum(values, {
    error: `${column} moet een van deze waarden zijn: ${values.join(', ')}`,
  });
}

const requiredIsoDate = requiredText('pilgrim_birthdate').regex(
  /^\d{4}-\d{2}-\d{2}$/,
  'pilgrim_birthdate moet het formaat JJJJ-MM-DD hebben',
);

const numericString = optionalString.refine(
  (value) => value === undefined || !Number.isNaN(Number(value)),
  { message: 'total_amount moet een getal zijn' },
);

export const csvBookingRowSchema = z.object({
  booking_reference: requiredText('booking_reference'),
  trip_id: uuidColumn('trip_id'),
  pilgrim_first_name: requiredText('pilgrim_first_name'),
  pilgrim_last_name: requiredText('pilgrim_last_name'),
  pilgrim_email: z
    .string({ error: 'pilgrim_email is verplicht' })
    .min(1, { error: 'pilgrim_email is verplicht', abort: true })
    .email('pilgrim_email is geen geldig e-mailadres'),
  pilgrim_phone: optionalString,
  pilgrim_gender: z.preprocess(
    (value) => (value === '' ? undefined : value),
    oneOf('pilgrim_gender', ['male', 'female']).optional(),
  ),
  pilgrim_birthdate: requiredIsoDate,
  pilgrim_address: requiredText('pilgrim_address'),
  pilgrim_postal_code: requiredText('pilgrim_postal_code'),
  pilgrim_city: requiredText('pilgrim_city'),
  pilgrim_country: optionalString,
  room_type_count_id: uuidColumn('room_type_count_id'),
  room_type_label: requiredText('room_type_label'),
  payment_method: oneOf('payment_method', ['full', 'deposit']),
  extra_codes: optionalString,
  total_amount: numericString,
});

export type ValidatedCsvBookingRow = z.infer<typeof csvBookingRowSchema>;
