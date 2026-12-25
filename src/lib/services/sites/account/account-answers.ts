import 'server-only';

import { siteCodeResponse, type SiteOnlyCode } from '@/lib/services/sites/site-api-errors';

import { type AccountApp, appLinksOf } from './account-app';

import type { FunctionAnswer } from './account-function';
import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextResponse } from 'next/server';

// Card #819: the answers of the account functions, as the stable error table of the site API.
// Only the code of a function answer is read; nothing else of it reaches the website.

const OK = 200;
const TOO_MANY_REQUESTS = 429;
// The functions name no retry time; this is the window of their limits.
const FUNCTION_WINDOW_SECONDS = 900;

const PASSWORD_PROBLEMS: readonly unknown[] = [
  'too_short',
  'too_long',
  'missing_uppercase',
  'missing_lowercase',
  'missing_digit',
  'missing_symbol',
  'leaked',
];

export const CAPTCHA_CODES: Readonly<Record<string, SiteOnlyCode>> = {
  captcha_required: 'CAPTCHA_REQUIRED',
  captcha_failed: 'CAPTCHA_FAILED',
};

const PLAIN_CODES: Readonly<Record<string, SiteOnlyCode>> = {
  ...CAPTCHA_CODES,
  same_password: 'SAME_PASSWORD',
  invalid_token: 'INVALID_LINK',
  token_still_valid: 'TOKEN_STILL_VALID',
};

export interface AccountAnswerContext {
  functionName: string;
  app: AccountApp;
  errors: SiteRequestContext['errors'];
  /** The answer to a refused token without a usable status. */
  unusableCode?: SiteOnlyCode;
}

export function isFunctionSuccess(answer: FunctionAnswer): boolean {
  return answer.status === OK && answer.body.success !== false;
}

/** The refusal of a token status, or null when the status names none. */
export function linkRefusal(status: unknown): NextResponse | null {
  if (status === 'invalid') {
    return siteCodeResponse('INVALID_LINK');
  }
  if (status === 'used') {
    return siteCodeResponse('LINK_USED', { message: 'The link was used.' });
  }
  return status === 'expired' || status === 'revoked' ? siteCodeResponse('LINK_EXPIRED') : null;
}

function weakPassword(problems: unknown): NextResponse {
  const named = Array.isArray(problems) ? problems : [];
  return siteCodeResponse('WEAK_PASSWORD', {
    extra: { problems: named.filter((problem) => PASSWORD_PROBLEMS.includes(problem)) },
  });
}

function unavailable(answer: FunctionAnswer, functionName: string): NextResponse {
  console.error('[sites/account] function refused', {
    functionName,
    status: answer.status,
    errorCode: String(answer.body.error_code ?? ''),
  });
  return siteCodeResponse('SERVICE_UNAVAILABLE');
}

function codedRefusal(answer: FunctionAnswer, context: AccountAnswerContext): NextResponse | null {
  const errorCode = String(answer.body.error_code ?? '');
  if (errorCode === 'weak_password') {
    return weakPassword(answer.body.problems);
  }
  if (errorCode === 'token_not_usable') {
    const fallback = siteCodeResponse(context.unusableCode ?? 'INVALID_LINK');
    return linkRefusal(answer.body.status) ?? fallback;
  }
  if (errorCode === 'already_activated') {
    return siteCodeResponse('ALREADY_ACTIVATED', { extra: { app: appLinksOf(context.app) } });
  }
  return Object.hasOwn(PLAIN_CODES, errorCode) ? siteCodeResponse(PLAIN_CODES[errorCode]) : null;
}

export function refusalOf(answer: FunctionAnswer, context: AccountAnswerContext): NextResponse {
  if (answer.status === TOO_MANY_REQUESTS) {
    return context.errors.rateLimited(FUNCTION_WINDOW_SECONDS);
  }
  return codedRefusal(answer, context) ?? unavailable(answer, context.functionName);
}
