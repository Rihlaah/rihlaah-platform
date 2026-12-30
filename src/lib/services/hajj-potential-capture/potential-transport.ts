import type { PotentialAnswer, PotentialRequest, PotentialTransport } from './potential-sender';

// Card #860: the browser requests of the potential sender, to a potentials route on the page's own
// host. The body goes as text/plain, like the analytics events: a beacon then needs no preflight.

const TEXT_PLAIN = 'text/plain;charset=UTF-8';
const TIMEOUT_MS = 20_000;

function timeoutSignal(): AbortSignal | undefined {
  return typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
}

function answerOf(response: Response): PotentialAnswer {
  const seconds = Number(response.headers.get('Retry-After'));
  return { status: response.status, ...(seconds > 0 ? { retryAfterSeconds: seconds } : {}) };
}

function isTakenAsBeacon(url: string, body: string): boolean {
  try {
    return navigator.sendBeacon(url, new Blob([body], { type: TEXT_PLAIN }));
  } catch {
    return false;
  }
}

export function createPotentialTransport(url: string): Required<PotentialTransport> {
  const post = (body: string) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': TEXT_PLAIN },
      body,
      // The request goes on when the visitor leaves the page.
      keepalive: true,
      credentials: 'same-origin',
      signal: timeoutSignal(),
    });
  return {
    save: async (request: PotentialRequest) => answerOf(await post(JSON.stringify(request))),
    beacon: (request: PotentialRequest) => {
      const body = JSON.stringify(request);
      if (!isTakenAsBeacon(url, body)) {
        void post(body).catch(() => undefined);
      }
    },
  };
}
