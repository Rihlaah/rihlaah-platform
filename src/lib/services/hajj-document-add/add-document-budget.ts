import 'server-only';

import { consumeSharedRateLimit } from '@/lib/helpers/shared-rate-limit';

import type { RateLimitDecision } from '@/lib/helpers/shared-rate-limit';

// Card #683: abuse limit of "Document toevoegen", per signed-in user (not per IP: organisers share
// office connections), counted in Postgres like the other shared limits. An organiser adds at most
// two files per registration, so 30 per 15 minutes leaves room for a busy afternoon.

const ADD_DOCUMENT_BUCKET = 'hajj-add-document';
const ADD_DOCUMENT_LIMIT = 30;
const ADD_DOCUMENT_WINDOW_SECONDS = 900; // 15 minutes

export function consumeAddDocumentBudget(authUserId: string): Promise<RateLimitDecision> {
  return consumeSharedRateLimit({
    bucket: ADD_DOCUMENT_BUCKET,
    // The limiter hashes this key before it is stored; here it is the user, not an address.
    clientIp: authUserId,
    limit: ADD_DOCUMENT_LIMIT,
    windowSeconds: ADD_DOCUMENT_WINDOW_SECONDS,
  });
}
