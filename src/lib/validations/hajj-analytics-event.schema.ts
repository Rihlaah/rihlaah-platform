import { z } from 'zod';

import {
  HAJJ_DEVICE_TYPES,
  HAJJ_EVENT_TYPES,
  HAJJ_VISITOR_SOURCES,
} from '@/lib/services/hajj-analytics/hajj-event-types';

// Card #687: the body of the public Hajj analytics ingest (CONTRACT §1 and §3). Strict objects:
// an unknown key refuses the whole batch. Never any personal data: only ids, keys and enums.

export const HAJJ_MAX_EVENTS_PER_BATCH = 20;

const STEP_KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TARGET_PATTERN = /^[a-zA-Z0-9_.-]{1,64}$/;
const KEY_MAX_LENGTH = 64;

const hajjAnalyticsEventSchema = z
  .object({
    type: z.enum(HAJJ_EVENT_TYPES),
    stepKey: z.string().max(KEY_MAX_LENGTH).regex(STEP_KEY_PATTERN).optional(),
    target: z.string().regex(TARGET_PATTERN).optional(),
  })
  .strict();

export const hajjAnalyticsBatchSchema = z
  .object({
    visitorId: z.string().uuid(),
    sessionId: z.string().uuid(),
    deviceType: z.enum(HAJJ_DEVICE_TYPES),
    source: z.enum(HAJJ_VISITOR_SOURCES),
    events: z.array(hajjAnalyticsEventSchema).min(1).max(HAJJ_MAX_EVENTS_PER_BATCH),
  })
  .strict();

export type HajjAnalyticsEvent = z.infer<typeof hajjAnalyticsEventSchema>;
export type HajjAnalyticsBatch = z.infer<typeof hajjAnalyticsBatchSchema>;
