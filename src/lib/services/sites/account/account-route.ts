import 'server-only';

import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import {
  refuseWhenSiteRateLimited,
  type SiteRateLimitRule,
} from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { visitorIpOf } from '@/lib/services/sites/site-visitor';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteAccountStatusSchema } from '@/lib/validations/sites-v1-account-response.schema';

import {
  type AccountAnswerContext,
  isFunctionSuccess,
  linkRefusal,
  refusalOf,
} from './account-answers';
import { type AccountApp, findAccountApp } from './account-app';
import { callAccountFunction, type FunctionAnswer } from './account-function';
import { refuseWhenSiteTotalReached } from './account-site-limit';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextRequest, NextResponse } from 'next/server';
import type { z } from 'zod';

// Card #819: every account endpoint runs the same steps in the same order: site key, the visitor's
// address (required: without it all visitors of the site would share one limit), the limit of the
// visitor, the limits of the site as a whole, the company's own app, the body, then the edge function.

export interface AccountCall {
  app: AccountApp;
  context: SiteRequestContext;
  send: (functionName: string, payload: Record<string, unknown>) => Promise<FunctionAnswer>;
}

interface AccountRoute<Schema extends z.ZodType> {
  rateLimit: SiteRateLimitRule;
  /** The function behind it can send a mail: the site has a limit on those too. */
  sendsMail?: boolean;
  schema: Schema;
  handle: (data: z.output<Schema>, call: AccountCall) => Promise<NextResponse>;
}

async function refuseWhenLimited(
  req: NextRequest,
  context: SiteRequestContext,
  { rateLimit: rule, sendsMail = false }: Pick<AccountRoute<z.ZodType>, 'rateLimit' | 'sendsMail'>,
): Promise<NextResponse | null> {
  // The visitor first: one refused visitor must not use up the limits of the site.
  return (
    (await refuseWhenSiteRateLimited(req, context, rule)) ??
    (await refuseWhenSiteTotalReached(req, context, { rule, sendsMail }))
  );
}

export function accountRoute<Schema extends z.ZodType>(route: AccountRoute<Schema>) {
  return withSiteAuth(async (req, context) => {
    const visitorIp = visitorIpOf(req.headers);
    if (!visitorIp) {
      return siteCodeResponse('VISITOR_IP_REQUIRED');
    }
    const limited = await refuseWhenLimited(req, context, route);
    if (limited) {
      return limited;
    }
    const app = await findAccountApp(context.site.organizationId);
    if (!app) {
      return siteCodeResponse('ACCOUNT_PAGES_UNAVAILABLE');
    }
    const body = await parseSiteBody(req, route.schema, context.errors);
    if (!body.ok) {
      return body.response;
    }
    const send: AccountCall['send'] = (name, payload) =>
      callAccountFunction({ name, payload, appId: app.id, visitorIp });
    return route.handle(body.data, { app, context, send });
  });
}

export function answerContextOf(call: AccountCall, functionName: string): AccountAnswerContext {
  return { functionName, app: call.app, errors: call.context.errors };
}

/** A read-only token check: `valid`, or the refusal of the link. */
export async function checkLink(
  call: AccountCall,
  functionName: string,
  payload: Record<string, unknown>,
): Promise<NextResponse> {
  const answer = await call.send(functionName, payload);
  if (!isFunctionSuccess(answer)) {
    return refusalOf(answer, answerContextOf(call, functionName));
  }
  const { status } = answer.body;
  if (status === 'valid') {
    return siteJson(siteAccountStatusSchema, { status });
  }
  return linkRefusal(status) ?? siteCodeResponse('INVALID_LINK');
}

/** A function that does something with the link; `done` writes the answer of a success. */
export async function actOnLink(
  call: AccountCall,
  action: {
    functionName: string;
    payload: Record<string, unknown>;
    unusableCode?: AccountAnswerContext['unusableCode'];
    done: (body: Record<string, unknown>) => NextResponse;
  },
): Promise<NextResponse> {
  const { functionName, payload, unusableCode, done } = action;
  const answer = await call.send(functionName, payload);
  return isFunctionSuccess(answer)
    ? done(answer.body)
    : refusalOf(answer, { ...answerContextOf(call, functionName), unusableCode });
}
