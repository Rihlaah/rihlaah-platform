import { describe, expect, it } from 'vitest';

import * as unknownRoute from '@/app/api/[...unknown]/route';

const REMOVED_ROUTES = [
  { method: 'POST', path: '/api/auth/create-user' },
  { method: 'POST', path: '/api/auth/delete-user' },
  { method: 'DELETE', path: '/api/auth/delete-user' },
  { method: 'PATCH', path: '/api/guides/some-guide-id/email' },
  { method: 'GET', path: '/api/auth/create-user' },
] as const;

type Handler = (request: Request) => Response | Promise<Response>;

function handlerFor(method: string): Handler {
  return (unknownRoute as unknown as Record<string, Handler>)[method];
}

describe('unknown /api routes', () => {
  it.each(REMOVED_ROUTES)('$method $path answers a JSON 404', async ({ method, path }) => {
    const request = new Request(`http://localhost${path}`, { method });
    const response = await handlerFor(method)(request);

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({ error: 'Resource not found' });
  });

  it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])(
    'exports a %s handler',
    (method) => {
      expect(typeof handlerFor(method)).toBe('function');
    },
  );
});
