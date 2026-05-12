import { z } from 'zod';

import { dutchNameSchema, dutchStatusSchema, emailSchema } from './common.schema';

export const updateUserSchema = z.object({
  first_name: dutchNameSchema.optional(),
  last_name: dutchNameSchema.optional(),
  status: dutchStatusSchema.optional(),
  email: emailSchema.optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const bookingNoteSchema = z.object({
  note_text: z.string().min(1, 'Notitietekst is verplicht'),
  attachments: z.array(z.string().url()).optional(),
});

export type BookingNoteInput = z.infer<typeof bookingNoteSchema>;
