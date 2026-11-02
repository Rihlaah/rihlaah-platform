import { z } from 'zod';

export const bookingNoteSchema = z.object({
  note_text: z.string().min(1, 'Notitietekst is verplicht'),
  attachments: z.array(z.string().url()).optional(),
});

export type BookingNoteInput = z.infer<typeof bookingNoteSchema>;
