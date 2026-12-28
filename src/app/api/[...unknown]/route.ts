import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';

// Card #587 removed several API routes. Without a handler for them, a
// non-GET request fell through to the rendered not-found page and answered
// 200 with HTML on Vercel. Next.js gives every real route precedence over
// this catch-all, so it only answers paths that no route handles.
const NOT_FOUND_STATUS = 404;

async function respondNotFound(): Promise<Response> {
  return apiError(await serverMessage('errors.resourceNotFound'), NOT_FOUND_STATUS);
}

export const GET = withFailedRequestLog('/api/[...unknown]', respondNotFound);
export const POST = withFailedRequestLog('/api/[...unknown]', respondNotFound);
export const PUT = withFailedRequestLog('/api/[...unknown]', respondNotFound);
export const PATCH = withFailedRequestLog('/api/[...unknown]', respondNotFound);
export const DELETE = withFailedRequestLog('/api/[...unknown]', respondNotFound);
export const HEAD = withFailedRequestLog('/api/[...unknown]', respondNotFound);
export const OPTIONS = withFailedRequestLog('/api/[...unknown]', respondNotFound);
