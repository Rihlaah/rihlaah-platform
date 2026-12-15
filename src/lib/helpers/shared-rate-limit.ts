import { createHash } from 'node:crypto';

import { dutchText } from '@/lib/i18n/dutch-text';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { apiErrorCode } from './api-error';
import { rateLimit } from './rate-limit';

import type { Translate } from '@/lib/i18n/translate';
import type { NextResponse } from 'next/server';

// Card #297 (#449, PLAT-607): the public booking routes share one counter in
// Postgres across every server instance instead of a per-instance Map.
//
// 1. Contract RPC (DECISIONS §C.2): rpc_consume_rate_limit(p_key, p_limit,
//    p_window_seconds) -> table(allowed, retry_after_seconds).
// 2. The card #252 RPC already deployed for the edge functions:
//    rpc_consume_rate_limit(p_bucket, p_key_hash, p_limit, p_window_seconds)
//    -> boolean (no retry-after; the window length is used).
// 3. When both fail, the old in-memory limiter, so an outage of the limiter
//    never blocks bookings (logged).
// Raw IPs never leave this process: the key carries the SHA-256 of the IP.

const RATE_LIMIT_RPC = 'rpc_consume_rate_limit';
const MILLISECONDS_PER_SECOND = 1000;

export interface SharedRateLimitInput {
  bucket: string;
  clientIp: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface ContractRow {
  allowed: boolean;
  retry_after_seconds: number | null;
}

export function hashClientIp(clientIp: string): string {
  return createHash('sha256').update(clientIp).digest('hex');
}

async function consumeContractRpc(input: SharedRateLimitInput): Promise<RateLimitDecision> {
  const { data, error } = await getSupabaseAdmin().rpc(RATE_LIMIT_RPC, {
    p_key: `${input.bucket}:${hashClientIp(input.clientIp)}`,
    p_limit: input.limit,
    p_window_seconds: input.windowSeconds,
  });
  if (error) {
    throw error;
  }
  const row = (Array.isArray(data) ? data[0] : data) as ContractRow | null;
  if (!row || typeof row.allowed !== 'boolean') {
    throw new Error('rpc_consume_rate_limit returned no decision');
  }
  return {
    allowed: row.allowed,
    retryAfterSeconds: row.retry_after_seconds ?? input.windowSeconds,
  };
}

async function consumeLegacyRpc(input: SharedRateLimitInput): Promise<RateLimitDecision> {
  const { data, error } = await getSupabaseAdmin().rpc(RATE_LIMIT_RPC, {
    p_bucket: input.bucket,
    p_key_hash: hashClientIp(input.clientIp),
    p_limit: input.limit,
    p_window_seconds: input.windowSeconds,
  });
  if (error) {
    throw error;
  }
  return { allowed: data !== false, retryAfterSeconds: input.windowSeconds };
}

function consumeInMemory(input: SharedRateLimitInput): RateLimitDecision {
  const windowMs = input.windowSeconds * MILLISECONDS_PER_SECOND;
  const { success } = rateLimit(`${input.bucket}:${input.clientIp}`, input.limit, windowMs);
  return { allowed: success, retryAfterSeconds: input.windowSeconds };
}

function describeFailure(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}

async function consumeSharedRpc(input: SharedRateLimitInput): Promise<RateLimitDecision> {
  try {
    return await consumeContractRpc(input);
  } catch (contractError) {
    console.warn('[rate-limit] contract RPC unavailable, trying the card #252 RPC', {
      bucket: input.bucket,
      reason: describeFailure(contractError),
    });
    return await consumeLegacyRpc(input);
  }
}

/** Records one hit and decides. Never throws: falls back to the in-memory limiter. */
export async function consumeSharedRateLimit(
  input: SharedRateLimitInput,
): Promise<RateLimitDecision> {
  try {
    return await consumeSharedRpc(input);
  } catch (error) {
    console.error('[rate-limit] shared limiter failed, using the in-memory fallback', {
      bucket: input.bucket,
      reason: describeFailure(error),
    });
    return consumeInMemory(input);
  }
}

const dutchCatalog = dutchText();

/** `translate` reads the whole catalog; without it the answer is Dutch (card #703). */
export function rateLimitedResponse(
  retryAfterSeconds: number,
  translate: Translate = dutchCatalog,
): NextResponse {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
  return apiErrorCode('RATE_LIMITED', {
    message: translate('public.apiMessages.rateLimitedRetry', { seconds }),
    extra: { retry_after_seconds: seconds },
    headers: { 'Retry-After': String(seconds) },
  });
}
