import { z } from 'zod';

import { amendmentRequestSchema } from './amendment-request.schema';

/** Apply body: the preview request plus the price the wizard showed (required here). */
export const amendmentApplyRequestSchema = amendmentRequestSchema.extend({
  expected_total: z.number().finite().min(0),
});

export type AmendmentApplyRequest = z.infer<typeof amendmentApplyRequestSchema>;
