import { isChaosEnabled } from './chaos-config';
import { type ChaosFault, matchFault } from './chaos-faults';
import { recordChaosHit } from './chaos-hits';
import { sleep } from './chaos-timing';

import type { Resend } from 'resend';

type ResendEmails = Resend['emails'];
type SendResult = Awaited<ReturnType<ResendEmails['send']>>;

const TARGET = 'resend';
const DEFAULT_ERROR_STATUS = 503;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_LATENCY_MS = 2_000;
const TOO_MANY_REQUESTS = 429;
const HTTP_OK = 200;

function errorResult(statusCode: number, name: string, message: string): SendResult {
  return { data: null, error: { statusCode, name, message }, headers: null } as SendResult;
}

async function faultedResult(fault: ChaosFault): Promise<SendResult> {
  switch (fault.kind) {
    case 'rate_limit':
      return errorResult(TOO_MANY_REQUESTS, 'rate_limit_exceeded', 'chaos rate limit');
    case 'malformed':
      return errorResult(HTTP_OK, 'application_error', 'chaos malformed response');
    case 'timeout':
      await sleep(fault.latency_ms ?? DEFAULT_TIMEOUT_MS);
      throw new DOMException('chaos timeout (resend)', 'TimeoutError');
    default:
      return errorResult(fault.status ?? DEFAULT_ERROR_STATUS, 'application_error', 'chaos error');
  }
}

async function sendWithFault<Args extends unknown[]>(
  send: (...args: Args) => Promise<SendResult>,
  args: Args,
): Promise<SendResult> {
  const fault = await matchFault(TARGET);
  if (!fault) {
    return send(...args);
  }
  await recordChaosHit(fault.id);
  if (fault.kind === 'latency') {
    await sleep(fault.latency_ms ?? DEFAULT_LATENCY_MS);
    return send(...args);
  }
  return faultedResult(fault);
}

// Same Proxy pattern as withLoadTestSuppression; disabled returns `emails` untouched.
export function withChaosFaults(emails: ResendEmails): ResendEmails {
  if (!isChaosEnabled()) {
    return emails;
  }
  return new Proxy(emails, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property !== 'send') {
        return typeof value === 'function' ? value.bind(target) : value;
      }
      const send = value as (...args: unknown[]) => Promise<SendResult>;
      return (...args: unknown[]) => sendWithFault((...rest) => send.apply(target, rest), args);
    },
  });
}
