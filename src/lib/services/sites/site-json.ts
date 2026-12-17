import { NextResponse } from 'next/server';

import type { z } from 'zod';

// Card #756: the only way a site route answers with data. The payload is
// parsed with the endpoint's response schema first (unknown keys stripped);
// a payload that does not fit throws, and the route answers 500.
export function siteJson<Schema extends z.ZodType>(
  schema: Schema,
  payload: z.input<Schema>,
  status?: number,
): NextResponse {
  return NextResponse.json(schema.parse(payload), status ? { status } : undefined);
}
