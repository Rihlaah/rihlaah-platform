import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const APP_DIR = path.join(process.cwd(), 'src/app');
const METHODS = 'GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS';
const EXPORTED_HANDLER = new RegExp(
  `^export\\s+(?:(?:async\\s+)?function|const|let|var)\\s+(${METHODS})\\b`,
  'gm',
);
const RE_EXPORT = new RegExp(`^export\\s+(\\*|\\{[^}]*\\b(${METHODS})\\b)`, 'm');

const routeFiles = readdirSync(path.join(APP_DIR, 'api'), { recursive: true, encoding: 'utf8' })
  .filter((file) => path.basename(file) === 'route.ts')
  .map((file) => path.join('api', file));

/** Every exported handler that is not `withFailedRequestLog('<its own route>', …)`. */
function unwrappedHandlers(file: string, source: string): string[] {
  const route = `/${path.dirname(file)}`;
  return [...source.matchAll(EXPORTED_HANDLER)]
    .map((match) => ({ method: match[1], rest: source.slice(match.index + match[0].length) }))
    .filter(({ rest }) => {
      const wrapper = /^\s*=\s*withFailedRequestLog\(\s*'([^']*)'/.exec(rest);
      return wrapper?.[1] !== route;
    })
    .map(({ method }) => `${method} ${route}`);
}

describe('API routes report their failures', () => {
  it('finds the routes', () => {
    expect(routeFiles.length).toBeGreaterThan(0);
  });

  it('wraps every exported handler in withFailedRequestLog with its own route pattern', () => {
    const missing = routeFiles.flatMap((file) => {
      const source = readFileSync(path.join(APP_DIR, file), 'utf8');
      return RE_EXPORT.test(source) ? [`re-export in ${file}`] : unwrappedHandlers(file, source);
    });

    expect(
      missing,
      "Export each handler as `export const POST = withFailedRequestLog('/api/…', handler)` " +
        'with the route pattern of its file (src/lib/observability/failed-requests).',
    ).toEqual([]);
  });

  it('catches a plain export and a wrong route pattern', () => {
    const source = [
      'export async function POST() {}',
      "export const GET = withFailedRequestLog('/api/other', handler);",
      "export const PUT = withFailedRequestLog(\n  '/api/x',\n  handler,\n);",
    ].join('\n');

    expect(unwrappedHandlers('api/x/route.ts', source)).toEqual(['POST /api/x', 'GET /api/x']);
  });
});
