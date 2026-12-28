import { z } from 'zod';

import { InternalValidationError } from '@/lib/services/internal/internal-service-errors';

const amountSchema = z.number().finite().min(0);

const amendmentMailSchema = z.object({
  bookingId: z.string().min(1),
  amendmentId: z.string().min(1),
  paymentLink: z.object({ url: z.string().min(1), amount: amountSchema }).optional(),
  completionToken: z.string().min(1).optional(),
  refund: z
    .object({
      online: amountSchema,
      cash: amountSchema,
      retained: amountSchema,
      kept: amountSchema,
    })
    .optional(),
});

const refundNoticeSchema = z.object({
  bookingId: z.string().min(1),
  onlineAmount: amountSchema,
  cashAmount: amountSchema,
});

export type AmendmentMailInput = z.infer<typeof amendmentMailSchema>;
export type RefundNoticeInput = z.infer<typeof refundNoticeSchema>;

function parseWith<Output>(schema: z.ZodType<Output>, body: unknown): Output {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.') || 'body');
    throw new InternalValidationError(
      `Invalid or missing fields: ${[...new Set(fields)].join(', ')}`,
    );
  }
  return parsed.data;
}

export function parseAmendmentMailInput(body: unknown): AmendmentMailInput {
  return parseWith(amendmentMailSchema, body);
}

export function parseRefundNoticeInput(body: unknown): RefundNoticeInput {
  return parseWith(refundNoticeSchema, body);
}
