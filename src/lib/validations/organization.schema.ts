import { z } from 'zod';

import type { ServerTranslator } from '@/lib/i18n/server/translator';

// Card #703: the reference translated schema. Build it per request with the
// request translator for namespace `bookingNotes.validation`.
export function createBookingNoteSchema(translate: ServerTranslator) {
  return z.object({
    note_text: z.string().min(1, translate('noteTextRequired')),
    attachments: z.array(z.string().url()).optional(),
  });
}

export type BookingNoteInput = z.infer<ReturnType<typeof createBookingNoteSchema>>;
