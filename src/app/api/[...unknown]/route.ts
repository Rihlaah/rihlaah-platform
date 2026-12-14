import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';

// Card #587 removed several API routes. Without a handler for them, a
// non-GET request fell through to the rendered not-found page and answered
// 200 with HTML on Vercel. Next.js gives every real route precedence over
// this catch-all, so it only answers paths that no route handles.
const NOT_FOUND_STATUS = 404;

async function respondNotFound(): Promise<Response> {
  return apiError(await serverMessage('errors.resourceNotFound'), NOT_FOUND_STATUS);
}

export const GET = respondNotFound;
export const POST = respondNotFound;
export const PUT = respondNotFound;
export const PATCH = respondNotFound;
export const DELETE = respondNotFound;
export const HEAD = respondNotFound;
export const OPTIONS = respondNotFound;
